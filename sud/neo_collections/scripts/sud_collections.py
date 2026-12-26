"""Вкладка «Мои коллекции»: личные коллекции civitai → скачать LoRA/чекпоинт по одной, вставить в промпт, удалить.

Ключ: переменная CIVITAI_TOKEN или настройка custom_api_key (та же, что у CivitAI Browser Neo). В браузер он не уходит.
Состав коллекций каждый раз берётся с civitai; на диске только скачанное, в подпапке civitai/.
Рядом с файлом лежит <имя>.json: его читает и родная вкладка Lora (activation text), а метка "sud" отмечает НАШИ файлы:
удаляются только они. Список коллекций отдаёт внутренний API сайта (tRPC), он может поменяться без предупреждения.
"""
import hashlib
import json
import os
import re
import shutil
import sys
import threading
import time
import types
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

import gradio as gr
import requests
from fastapi import Body, FastAPI, Header
from fastapi.responses import JSONResponse

from modules import script_callbacks, sd_models, shared

SITE = "https://civitai.red"          # civitai.com с тем же ключом прячет часть моделей
HOSTS = ("civitai.red", "civitai.com")
UA = {"User-Agent": "Mozilla/5.0 (sudden-collections)"}
KINDS = {"LORA": "lora", "LoCon": "lora", "DoRA": "lora", "Checkpoint": "ckpt"}
EXT = {"lora": (".safetensors",), "ckpt": (".safetensors", ".gguf")}
MAX_MB = int(os.environ.get("SUDCOL_MAX_MB") or 0)      # 0 = без предела; в тренажёре стоит предел
DEMO = os.environ.get("SUD_DEMO") == "1"
KEEP_FREE = int(os.environ.get("SUDCOL_KEEP_FREE_GB") or 3) * 1024 ** 3
FRESH = 600

lock = threading.RLock()
cache: dict[int, tuple[float, list]] = {}     # коллекция → (когда, модели)
known: dict[int, dict] = {}                   # версия → {model, version, files}
jobs: dict[str, dict] = {}
workers = {k: ThreadPoolExecutor(1) for k in ("lora", "ckpt")}      # качаем по одной, но лоры не ждут чекпоинт на 12 ГБ


class Oops(Exception):
    pass


def token() -> str:
    return (os.environ.get("CIVITAI_TOKEN") or getattr(shared.opts, "custom_api_key", "") or "").strip()


def headers() -> dict:
    t = token()
    if not t:
        raise Oops("Нет ключа civitai: впиши его в Settings → CivitAI Browser Neo")
    return {**UA, "Authorization": f"Bearer {t}"}


def api(path: str, params: dict) -> dict:
    for n in range(4):
        try:
            r = requests.get(f"{SITE}/api/{path}", params=params, headers=headers(), timeout=25)
        except requests.RequestException:
            if n == 3:
                raise Oops("civitai не отвечает, попробуй ещё раз")
            time.sleep(1 + n)
            continue
        if r.status_code == 429 or r.status_code >= 500:
            time.sleep(2 * (n + 1))
            continue
        if r.status_code in (401, 403):
            raise Oops("civitai не принял ключ")
        if r.status_code != 200:
            raise Oops(f"civitai ответил {r.status_code}")
        try:
            return r.json()
        except ValueError:
            raise Oops("civitai прислал непонятный ответ")
    raise Oops("civitai просит подождать: слишком много запросов. Попробуй через минуту")


def trpc(name: str, inp: dict):
    d = api(f"trpc/{name}", {"input": json.dumps({"json": inp})})
    try:
        return d["result"]["data"]["json"]
    except (KeyError, TypeError):
        raise Oops("civitai поменял формат коллекций, нужна починка расширения")


def mutate(name: str, inp: dict) -> dict:
    """Запись на civitai. Без повторов вслепую: после обрыва связи неизвестно, применилось ли."""
    try:
        r = requests.post(f"{SITE}/api/trpc/{name}", json={"json": inp}, headers=headers(), timeout=25)
    except requests.RequestException:
        raise Oops("связь оборвалась: нажми «Обновить» и посмотри, сохранилось ли")
    if r.status_code == 429:
        raise Oops("civitai просит подождать минуту")
    if r.status_code in (401, 403):
        raise Oops("civitai не разрешил: у ключа нет прав менять коллекции")
    try:
        if r.status_code != 200:
            raise Oops(f"civitai не сохранил ({r.status_code})")
        return r.json()["result"]["data"].get("json") or {}
    except (ValueError, KeyError, TypeError, AttributeError):
        raise Oops("civitai ответил непонятно: нажми «Обновить» и проверь")


def title(name: str) -> str:
    name = " ".join(name.split())
    if not 1 <= len(name) <= 30:
        raise Oops("название: от 1 до 30 знаков")
    return name


def info(mid: int) -> dict:
    """Подробности модели. Описание отдаём как HTML от чужих людей: чистит его вкладка (белый список тегов)."""
    m = api(f"v1/models/{mid}", {})
    st = m.get("stats") or {}
    return {"id": m["id"], "name": m.get("name") or "", "about": m.get("description") or "", "author": (m.get("creator") or {}).get("username") or "",
            "tags": [t for t in m.get("tags") or [] if isinstance(t, str)][:30], "downloads": st.get("downloadCount") or 0, "likes": st.get("thumbsUpCount") or 0,
            "versions": {str(v["id"]): {"about": v.get("description") or "", "date": (v.get("publishedAt") or "")[:10], "downloads": (v.get("stats") or {}).get("downloadCount") or 0,
                                   "likes": (v.get("stats") or {}).get("thumbsUpCount") or 0} for v in m.get("modelVersions") or []}}


def meta(x: dict) -> dict | None:
    d = x.get("meta") or {}
    d = d.get("meta") if isinstance(d.get("meta"), dict) else d
    if not isinstance(d, dict) or not d:
        return None
    res = [r for r in (d.get("resources") or []) if isinstance(r, dict) and str(r.get("type")).lower() in ("lora", "locon", "lycoris")]
    res = res or [r for r in (d.get("civitaiResources") or []) if isinstance(r, dict) and str(r.get("type")).lower() in ("lora", "locon", "lycoris")]
    loras = [{"name": str(r.get("name") or "")[:80], "id": r["modelVersionId"] if isinstance(r.get("modelVersionId"), int) else 0,
              "weight": str(r["weight"])[:6] if r.get("weight") is not None else ""} for r in res][:12]
    pick = {"Семплер": d.get("sampler"), "Шаги": d.get("steps"), "CFG": d.get("cfgScale"), "Seed": d.get("seed"), "Модель": d.get("Model")}
    out = {"prompt": str(d.get("prompt") or "")[:6000], "negative": str(d.get("negativePrompt") or "")[:3000], "loras": loras,
           "params": {k: str(v)[:80] for k, v in pick.items() if v not in (None, "")}}
    return out if out["prompt"] or out["params"] or loras else None


gens: dict[int, dict] = {}


def gen(image: int) -> dict:
    """Как сделана картинка: промпт, настройки, модель и лоры с силой. Заодно узнаём файлы, чтобы качать прямо отсюда."""
    if image in gens:
        return gens[image]
    d = trpc("image.getGenerationData", {"id": image}) or {}
    m = meta({"meta": d.get("meta") or {}}) or {"prompt": "", "negative": "", "loras": [], "params": {}}
    res = [r for r in d.get("resources") or [] if isinstance(r, dict) and r.get("modelId")][:20]
    ids = sorted({str(r["modelId"]) for r in res if r.get("modelType") in KINDS})
    if ids:
        try:
            for x in api("v1/models", {"ids": ",".join(ids), "nsfw": "true", "limit": 100}).get("items") or []:
                slim(x)
        except Oops:                          # без файлов покажем хотя бы названия
            pass
    out = []
    for r in res:
        k = known.get(r.get("versionId"))
        f = k["version"]["files"][0] if k and k["version"]["files"] else None
        out.append({"model": r["modelId"], "version": r.get("versionId") or 0, "name": r.get("modelName") or "", "vname": r.get("versionName") or "", "type": r.get("modelType") or "",
                    "kind": KINDS.get(r.get("modelType")), "base": r.get("baseModel") or "", "strength": r.get("strength"),
                    "file": {"id": f["id"], "mb": f["mb"]} if f else None, "words": k["version"]["words"] if k else [], "img": k["version"]["img"] if k else None, "paid": k["version"]["paid"] if k else ""})
    out.sort(key=lambda r: {"ckpt": 0, "lora": 1}.get(r["kind"], 2))
    if any(r["kind"] == "ckpt" for r in out):
        m["params"].pop("Модель", None)
    g = {"prompt": m["prompt"], "negative": m["negative"], "params": m["params"], "resources": out, "loras": [] if out else m["loras"]}
    if len(gens) > 500:
        gens.clear()
    gens[image] = g
    return g


CDN = "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA"


def images(cid: int, cursor: str) -> dict:
    """Страница коллекции с картинками."""
    j = trpc("collection.getAllCollectionItems", {"collectionId": cid, "limit": 50, **({"cursor": cursor} if cursor else {})})
    out = []
    for i in j.get("collectionItems") or []:
        x = i.get("data")
        if not isinstance(x, dict) or not re.fullmatch(r"[\w-]+", str(x.get("url") or "")):
            continue
        video, s = x.get("type") == "video", x.get("stats") or {}
        url = f"{CDN}/{x['url']}/original=true/{x['id']}.{'mp4' if video else 'jpeg'}"
        th = preview({"url": url, "type": x.get("type"), "nsfwLevel": x.get("nsfwLevel")})
        out.append({"id": x["id"], "thumb": th["url"], "big": url.replace("/original=true/", "/transcode=true,width=720/" if video else "/width=1200/"), "video": video,
                    "adult": th["adult"], "user": (x.get("user") or {}).get("username") or "", "w": x.get("width") or 1, "h": x.get("height") or 1,
                    "likes": sum(s.get(k + "CountAllTime") or 0 for k in ("like", "heart", "laugh", "cry")), "has": bool(x.get("hasPositivePrompt")), "meta": None})
    return {"items": out, "next": str(j.get("nextCursor") or "")}


ITEM = {"Model": "modelId", "Image": "imageId"}


def item_key(type_: str) -> str:
    if type_ not in ITEM:
        raise Oops("такие коллекции не поддерживаются")
    return ITEM[type_]


def gallery(model: int, version: int, sort: str, author: str, prompts: bool, cursor: str) -> dict:
    q = {"modelVersionId": version} if version else {"modelId": model}
    # withMeta=true отдаёт промпты; у картинок без промпта поле просто пустое
    q |= {"limit": 24, "nsfw": "X", "withMeta": "true", "period": "AllTime", "sort": "Newest" if sort == "new" else "Most Reactions"}
    if author:
        q["username"] = author
    if cursor:
        q["cursor"] = cursor
    d, out = api("v1/images", q), []
    for x in d.get("items") or []:
        url, video = x.get("url") or "", x.get("type") == "video"
        if urlparse(url).hostname != "image.civitai.com":
            continue
        m, lvl, s = meta(x), x.get("browsingLevel") or 0, x.get("stats") or {}
        if prompts and not (m and m["prompt"]):
            continue
        th = preview({"url": url, "type": x.get("type"), "nsfwLevel": lvl})
        big = re.sub(r"/original=true[^/]*/", "/transcode=true,width=720/" if video else "/width=1200/", url)
        out.append({"id": x["id"], "thumb": th["url"], "big": big, "video": video, "adult": th["adult"], "user": x.get("username") or "",
                    "w": x.get("width") or 1, "h": x.get("height") or 1, "likes": sum(s.get(k) or 0 for k in ("likeCount", "heartCount", "laughCount", "cryCount")), "meta": m})
    return {"items": out, "next": str((d.get("metadata") or {}).get("nextCursor") or "")}


def preview(img: dict | None) -> dict | None:
    """Лёгкая картинка вместо оригинала; из видео берём неподвижный кадр."""
    url = (img or {}).get("url") or ""
    if urlparse(url).hostname != "image.civitai.com":
        return None
    video = img.get("type") == "video"
    url = re.sub(r"/(?:original=true|width=\d+)[^/]*/", "/anim=false,transcode=true,width=450/" if video else "/width=450/", url)
    if video:
        url = re.sub(r"\.\w+$", ".jpeg", url)
    return {"url": url, "adult": (img.get("nsfwLevel") or 0) > 2}


def rank(kind: str, f: dict) -> tuple:
    n = f["name"].lower()
    if kind == "lora":
        return (not f["primary"],)
    order = (5 if n.endswith(".gguf") else 4 if "nvfp4" in n or "int4" in n else 0 if "int8" in n and "convrot" in n
             else 1 if "int8" in n else 2 if re.search(r"(?<!nv)fp8", n) else 3)
    return ("raw" in n, order, not f["primary"])


def paid(v: dict) -> str:
    """Пусто = свободно; иначе подпись для карточки."""
    p = v.get("paidAccess")
    if p:
        end = re.match(r"\d{4}-(\d\d)-(\d\d)", str(p.get("endsAt") or "")) if isinstance(p, dict) else None
        return f"платная до {end[2]}.{end[1]}" if end else "платная"
    return "" if v.get("availability") in (None, "Public") else "ранний доступ"


def exact(f: dict) -> str:
    """Адрес с номером файла. В списке моделей civitai даёт его по меткам (fp=int8), и у похожих файлов приезжает не тот."""
    url = (f.get("downloadUrl") or "").split("?")[0]
    return f"{url}?fileId={int(f['id'])}" if url else ""


def slim(m: dict) -> dict:
    kind = KINDS.get(m.get("type"))
    out = []
    for v in m.get("modelVersions") or []:
        files = []
        for f in v.get("files") or []:
            name = f.get("name") or ""
            big = (f.get("sizeKB") or 0) > 1.5 * 1024 ** 2
            # int8/bf16 чекпоинта авторы часто кладут как «Other»: узнаём по размеру; мелочь рядом с чекпоинтом — это лоры и VAE
            ok = f.get("type") in ("Model", "Pruned Model", "Diffusion Model") or (
                kind == "ckpt" and f.get("type") == "Other" and big and not re.search(r"vae|encoder|clip|lora|qwen.?3|t5", name.lower()))
            if not ok or not name.lower().endswith(EXT.get(kind, ())) or (kind == "ckpt" and re.search(r"(?<![a-z])lora(?![a-z])", name.lower()) and not big):
                continue
            files.append({"id": f["id"], "name": name, "mb": round((f.get("sizeKB") or 0) / 1024, 1), "primary": bool(f.get("primary")),
                          "url": exact(f), "sha": ((f.get("hashes") or {}).get("SHA256") or "").lower()})
        files.sort(key=lambda f: rank(kind, f))
        words = [w.strip(" ,\n") for w in v.get("trainedWords") or [] if w and w.strip(" ,\n")]
        one = {"id": v["id"], "name": v.get("name") or "", "base": v.get("baseModel") or "", "words": words[:12], "files": files,
               "paid": paid(v), "img": preview(next(iter(v.get("images") or []), None))}
        out.append(one)
        with lock:
            known[v["id"]] = {"model": m["id"], "title": m.get("name") or "", "kind": kind, "version": one}
    # свежая версия под Krea; nvfp4/int4/GGUF нашей карте не нужны, их берём, только если другого нет
    good = [v for v in out if v["files"]]
    good = [v for v in good if "krea" in v["base"].lower()] or good
    good = [v for v in good if not v["paid"]] or good
    best = next((v["id"] for v in good if kind == "lora" or rank(kind, v["files"][0])[1] < 4), good[0]["id"] if good else None)
    pub = [{**v, "files": [{k: f[k] for k in ("id", "name", "mb")} for f in v["files"]]} for v in out]
    return {"id": m["id"], "name": m.get("name") or "", "type": m.get("type"), "kind": kind, "best": best, "versions": pub}


def collection(cid: int, fresh: bool) -> list:
    with lock:
        hit = cache.get(cid)
    if hit and not fresh and time.time() - hit[0] < FRESH:
        return hit[1]
    raw, cur = [], None
    for _ in range(40):
        j = trpc("collection.getAllCollectionItems", {"collectionId": cid, "limit": 50, **({"cursor": cur} if cur else {})})
        raw += [i["data"] for i in j.get("collectionItems") or [] if isinstance(i.get("data"), dict) and i["data"].get("id")]
        cur = j.get("nextCursor")
        if not cur:
            break
    raw = list({d["id"]: d for d in raw}.values())
    ids = [str(d["id"]) for d in raw]
    parts = [ids[i:i + 25] for i in range(0, len(ids), 25)]
    with ThreadPoolExecutor(2) as pool:
        got = pool.map(lambda p: api("v1/models", {"ids": ",".join(p), "nsfw": "true", "limit": 100}).get("items") or [], parts)
        full = {m["id"]: m for part in got for m in part}
    out = [slim(full[d["id"]]) if d["id"] in full else
           {"id": d["id"], "name": d.get("name") or "", "type": d.get("type"), "kind": None, "best": None, "versions": []} for d in raw]
    with lock:
        cache[cid] = (time.time(), out)
    return out


# ───────── диск ─────────
def folder(kind: str) -> str:
    o = shared.cmd_opts
    base = ((getattr(o, "lora_dirs", None) or [o.lora_dir])[0] if kind == "lora"
            else (getattr(o, "ckpt_dirs", None) or [sd_models.model_path])[0])
    return os.path.join(os.path.abspath(str(base)), "civitai")


def local() -> list:
    out = []
    for kind in ("lora", "ckpt"):
        d = folder(kind)
        for n in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if not n.endswith(".json"):
                continue
            try:
                with open(os.path.join(d, n), encoding="utf-8") as f:
                    s = json.load(f)["sud"]
                size = os.path.getsize(os.path.join(d, s["file"]))
            except (OSError, ValueError, KeyError, TypeError):
                continue
            out.append({**s, "kind": kind, "stem": os.path.splitext(s["file"])[0], "mb": round(size / 1048576, 1)})
    return out


def rescan(kind: str) -> None:
    try:
        if kind == "lora":
            nets = sys.modules.get("networks")
            if nets:
                nets.list_available_networks()
        else:
            shared.refresh_checkpoints()
    except Exception as e:                    # файл уже на месте, Neo увидит его и по своей кнопке
        print(f"[Мои коллекции] список моделей не обновился: {type(e).__name__}")


def clean(name: str) -> str:
    """Имя файла без сюрпризов: скобки, запятые и двоеточия ломают <lora:…>."""
    stem, ext = os.path.splitext(os.path.basename(name.replace("\\", "/")))
    stem = re.sub(r"[^\w.\- ]+", "_", stem).strip(" ._")[:120]
    return (stem or "model") + ext.lower()


def fetch(j: dict) -> None:
    info, f, v = j["_info"], j["_file"], j["_info"]["version"]
    kind, tmp = info["kind"], None
    try:
        if j["stop"]:
            raise Oops("отменено")
        d = folder(kind)
        os.makedirs(d, exist_ok=True)
        name = clean(f["name"])
        if os.path.exists(os.path.join(d, name)):
            stem, ext = os.path.splitext(name)
            name = f"{stem}_{f['id']}{ext}"
        if os.path.exists(os.path.join(d, name)):
            raise Oops("такой файл уже есть")
        tmp = os.path.join(d, f".{j['id']}.part")
        u = urlparse(f["url"] or "")
        if u.scheme != "https" or u.hostname not in HOSTS:
            raise Oops("странный адрес файла")
        j["state"], sha = "run", hashlib.sha256()
        if DEMO and kind == "ckpt":           # тренажёр: 12 ГБ качаем понарошку, на диск ляжет пустышка
            j["total"] = int(f["mb"] * 1048576)
            for n in range(1, 41):
                if j["stop"]:
                    raise Oops("отменено")
                time.sleep(0.3)
                j["done"] = j["total"] * n // 40
            with open(os.path.join(d, name), "wb") as w:
                w.write(b"demo")
            with open(os.path.join(d, os.path.splitext(name)[0] + ".json"), "w", encoding="utf-8") as w:
                json.dump({"sud": {"file": name, "model": info["model"], "version": v["id"], "file_id": f["id"], "title": info["title"], "words": v["words"], "vname": v["name"], "img": v["img"]}}, w, ensure_ascii=False)
            j["state"] = "ok"
            return
        # requests сам убирает ключ из заголовков, когда civitai перекидывает на чужое хранилище
        with requests.get(f["url"], headers=headers(), stream=True, timeout=(20, 60)) as r:
            if r.status_code in (401, 403):
                raise Oops("civitai не отдаёт файл: платный или закрыт автором")
            if r.status_code != 200 or "text/html" in r.headers.get("content-type", ""):
                raise Oops(f"civitai не отдал файл ({r.status_code})")
            total = int(r.headers.get("content-length") or f["mb"] * 1048576)
            j["total"] = total
            if MAX_MB and total > MAX_MB * 1048576:
                raise Oops(f"в тренажёре нельзя больше {MAX_MB} МБ")
            if shutil.disk_usage(d).free - total < KEEP_FREE:
                raise Oops("не хватает места на диске, удали что-нибудь")
            with open(tmp, "wb") as w:
                for chunk in r.iter_content(1 << 20):
                    if j["stop"]:
                        raise Oops("отменено")
                    w.write(chunk)
                    sha.update(chunk)
                    j["done"] += len(chunk)
        if f["sha"] and sha.hexdigest() != f["sha"]:
            raise Oops("файл скачался с ошибкой, попробуй ещё раз")
        stem = os.path.splitext(name)[0]
        if v["img"]:
            try:
                p = requests.get(v["img"]["url"], headers=UA, timeout=20)
                if p.ok and p.headers.get("content-type", "").startswith("image/"):
                    with open(os.path.join(d, stem + ".preview.jpg"), "wb") as w:
                        w.write(p.content)
            except requests.RequestException:
                pass
        os.replace(tmp, os.path.join(d, name))
        with open(os.path.join(d, stem + ".json"), "w", encoding="utf-8") as w:
            json.dump({"activation text": ", ".join(v["words"][:1]), "description": info["title"],
                       "sud": {"file": name, "model": info["model"], "version": v["id"], "file_id": f["id"], "title": info["title"],
                               "words": v["words"], "vname": v["name"], "img": v["img"]}}, w, ensure_ascii=False)
        rescan(kind)
        j["state"] = "ok"
    except Oops as e:
        j["state"], j["error"] = "err", str(e)
    except requests.RequestException:
        j["state"], j["error"] = "err", "связь оборвалась, попробуй ещё раз"
    except OSError as e:
        j["state"], j["error"] = "err", f"не записал на диск: {e.strerror}"
    except Exception as e:
        j["state"], j["error"] = "err", f"сбой: {type(e).__name__}"
    finally:
        j["end"] = time.time()
        if tmp and os.path.exists(tmp):
            os.remove(tmp)


def state() -> dict:
    with lock:
        for k in [k for k, j in jobs.items() if j.get("end") and time.time() - j["end"] > 60]:
            del jobs[k]
        js = [{k: v for k, v in j.items() if not k.startswith("_")} for j in jobs.values()]
    d = folder("lora")
    while not os.path.isdir(d):
        d = os.path.dirname(d)
    return {"local": local(), "jobs": js, "free_gb": round(max(0, shutil.disk_usage(d).free - KEEP_FREE) / 1024 ** 3, 1)}


def enqueue(version: int, file: int) -> None:
    with lock:
        info = known.get(version)
        f = next((f for f in info["version"]["files"] if f["id"] == file), None) if info else None
        if not f:
            raise Oops("обнови коллекцию и попробуй ещё раз")
        if any(j["file"] == file and not j.get("end") for j in jobs.values()) or any(x["file_id"] == file for x in local()):
            raise Oops("уже скачано или качается")
        j = {"id": uuid.uuid4().hex, "file": file, "version": version, "model": info["model"], "title": info["title"], "state": "wait",
             "done": 0, "total": 0, "stop": False, "_info": info, "_file": f}
        jobs[j["id"]] = j
    workers[info["kind"]].submit(fetch, j)


def find(version: int) -> dict | None:
    return next((x for x in local() if x["version"] == version), None)


def job(version: int) -> dict | None:
    """Последняя загрузка этой версии."""
    with lock:
        return next((j for j in reversed(list(jobs.values())) if j["version"] == version), None)


def want(model: int, version: int, file: int = 0) -> None:
    """Нужна эта версия: нет на диске и не качается → в очередь. После нового пода страница помнит лоры, а мы о них ещё не знаем: спросим civitai."""
    if file:                                  # чекпоинт: важна не только версия, но и сжатие
        with lock:
            if any(j["file"] == file and not j.get("end") for j in jobs.values()):
                return
        if any(x["file_id"] == file for x in local()):
            return
    else:
        j = job(version)
        if find(version) or (j and not j.get("end")):
            return
    if version not in known:
        for m in api("v1/models", {"ids": str(model), "nsfw": "true", "limit": 1}).get("items") or []:
            slim(m)
    k = known.get(version)
    if not k or not k["version"]["files"]:
        raise Oops("на civitai её больше нет")
    enqueue(version, file or k["version"]["files"][0]["id"])


shared.sudcol = types.SimpleNamespace(find=find, job=job, want=want, Oops=Oops, home=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))      # для /sud (sudden-studio)


# ───────── адреса для вкладки ─────────
def guard(fn):
    try:
        return fn()
    except Oops as e:
        return JSONResponse({"error": str(e)}, status_code=400)


def on_app(_, app: FastAPI):
    @app.get("/sudcol/collections")
    def _collections():
        return guard(lambda: sorted(({"id": c["id"], "name": c["name"], "type": c["type"]} for c in trpc("collection.getAllUser", {}) if c.get("type") in ITEM),
                                    key=lambda c: (c["type"] != "Model", c["name"].lower())))

    @app.get("/sudcol/items")
    def _items(id: int, fresh: bool = False):
        return guard(lambda: collection(id, fresh))

    @app.get("/sudcol/info")
    def _info(model: int):
        return guard(lambda: info(model))

    @app.get("/sudcol/gallery")
    def _gallery(model: int, version: int = 0, sort: str = "", author: str = "", prompts: bool = False, cursor: str = ""):
        return guard(lambda: gallery(model, version, sort, author, prompts, cursor))

    @app.get("/sudcol/images")
    def _images(id: int, cursor: str = ""):
        return guard(lambda: images(id, cursor))

    @app.get("/sudcol/gen")
    def _gen(image: int):
        return guard(lambda: gen(image))

    # ─── правка коллекций на civitai ───
    @app.get("/sudcol/where")
    def _where(item: int, type: str = "Model"):
        return guard(lambda: [x["collectionId"] for x in trpc("collection.getUserCollectionItemsByItem", {item_key(type): item, "type": type})])

    @app.post("/sudcol/save")
    def _save(item: int = Body(...), type: str = Body("Model"), add: list[int] = Body([]), remove: list[int] = Body([]), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            if add or remove:
                try:
                    mutate("collection.saveItem", {"type": type, item_key(type): item, "collections": [{"collectionId": c} for c in add],
                                                   "removeFromCollectionIds": remove})
                finally:
                    with lock:
                        for c in (*add, *remove):
                            cache.pop(c, None)
            return {"ok": True}
        return guard(go)

    @app.post("/sudcol/create")
    def _create(name: str = Body(...), type: str = Body("Model"), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            item_key(type)
            c = mutate("collection.upsert", {"name": title(name), "type": type, "read": "Private", "write": "Private"})
            return {"id": c["id"], "name": c["name"], "type": type}
        return guard(go)

    @app.post("/sudcol/rename")
    def _rename(id: int = Body(...), name: str = Body(...), type: str = Body("Model"), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            item_key(type)
            c = mutate("collection.upsert", {"id": id, "name": title(name), "type": type})   # остальное civitai не трогает
            return {"id": c["id"], "name": c["name"], "type": type}
        return guard(go)

    @app.get("/sudcol/state")
    def _state():
        return guard(state)

    # заголовок X-Sudcol чужая страница прислать не может, так что кнопки жмёт только сама вкладка
    @app.post("/sudcol/download")
    def _download(version: int = Body(...), file: int = Body(...), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            enqueue(version, file)
            return {"ok": True}
        return guard(go)

    @app.post("/sudcol/want")
    def _want(model: int = Body(...), version: int = Body(...), file: int = Body(0), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            want(model, version, file)
            return {"ok": True}
        return guard(go)

    @app.post("/sudcol/cancel")
    def _cancel(id: str = Body(..., embed=True), x_sudcol: str = Header("")):
        if x_sudcol and id in jobs:
            jobs[id]["stop"] = True
        return {"ok": True}

    @app.post("/sudcol/delete")
    def _delete(file_id: int = Body(..., embed=True), x_sudcol: str = Header("")):
        def go():
            x = next((x for x in local() if x["file_id"] == file_id), None) if x_sudcol else None
            if not x:
                raise Oops("такого файла уже нет")
            d = folder(x["kind"])
            for n in (x["file"], x["stem"] + ".preview.jpg", x["stem"] + ".json"):
                p = os.path.join(d, os.path.basename(n))
                if os.path.exists(p):
                    os.remove(p)
            rescan(x["kind"])
            return {"ok": True}
        return guard(go)


def on_tabs():
    with gr.Blocks(analytics_enabled=False) as tab:
        gr.HTML('<div id="sudcol"></div>')
    return [(tab, "Мои коллекции", "sudcol_tab")]


script_callbacks.on_app_started(on_app)
script_callbacks.on_ui_tabs(on_tabs)
