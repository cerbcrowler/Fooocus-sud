"""Вкладка «Мои коллекции»: личные коллекции civitai → скачать LoRA/чекпоинт по одной, вставить в промпт, удалить.

Ключ: переменная CIVITAI_TOKEN или настройка custom_api_key (та же, что у CivitAI Browser Neo). В браузер он не уходит.
Состав коллекций каждый раз берётся с civitai; на диске только скачанное, в подпапке civitai/.
Рядом с файлом лежит <имя>.json: его читает и родная вкладка Lora (activation text), а метка "sud" отмечает НАШИ файлы:
удаляются только они. Список коллекций отдаёт внутренний API сайта (tRPC), он может поменяться без предупреждения.
"""
import hashlib
import html
import io
import json
import os
import re
import shutil
import struct
import sys
import threading
import time
import types
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote, urlparse

import gradio as gr
import requests
from fastapi import Body, FastAPI, Header
from fastapi.responses import JSONResponse, Response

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


# ───────── лоры из своего репо на Hugging Face ─────────
# Номеров, как на civitai, там нет: делаем свой из sha256 файла. Он одинаков на всех устройствах и не меняется,
# когда файл переименовали или переложили в другую папку. Всё от HF_BASE и выше это HF, у civitai номера меньше.
HF, HF_BASE = "https://huggingface.co", 2 ** 52
REPO = re.compile(r"[\w.\-]+/[\w.\-]+")
PICS = (".jpg", ".jpeg", ".png", ".webp")
hf_seen: dict[str, tuple[float, dict]] = {}        # репо → (когда, папки)
hf_heads: dict[str, dict] = {}                     # sha256 → что внутри файла


def hf_headers() -> dict:
    t = (os.environ.get("HF_TOKEN") or "").strip()
    return {**UA, "Authorization": f"Bearer {t}"} if t else dict(UA)


def hf_repo(text: str) -> str:
    """Принимаем и «кто/репо», и ссылку на страницу."""
    text = re.sub(r"^https?://huggingface\.co/", "", str(text or "").strip()).split("?")[0].strip("/")
    text = "/".join(text.split("/")[:2])
    if not REPO.fullmatch(text) or ".." in text:
        raise Oops("название репо выглядит так: кто/название")
    return text


def hf_get(url: str, more: dict | None = None):
    for n in range(3):
        try:
            r = requests.get(url, headers={**hf_headers(), **(more or {})}, timeout=(10, 25))
        except requests.RequestException:
            if n == 2:
                raise Oops("Hugging Face не отвечает, попробуй ещё раз")
            time.sleep(1 + n)
            continue
        if r.status_code == 429 or r.status_code >= 500:
            time.sleep(2 * (n + 1))
            continue
        if r.status_code in (401, 403, 404):
            raise Oops("Hugging Face не нашёл этот репо или он закрытый" + (": проверь название и права ключа HF" if os.environ.get("HF_TOKEN") else ", а ключа HF здесь нет"))
        if r.status_code not in (200, 206):
            raise Oops(f"Hugging Face ответил {r.status_code}")
        return r
    raise Oops("Hugging Face просит подождать, попробуй через минуту")


def hf_url(repo: str, path: str) -> str:
    return f"{HF}/{repo}/resolve/main/{quote(path)}"


KREA_KEYS = re.compile(r"(?:^|[._])blocks[._]\d+[._]attn[._](?:gate|w[qkvo])(?:[._]|$)|txtfusion|txtmlp|text_fusion|transformer_blocks[._]\d+[._]ff[._]gate")
OTHERS = ((r"double_blocks|single_transformer_blocks|single_blocks", "Flux"), (r"noise_refiner|context_refiner", "Z-Image"), (r"img_mlp|txt_mlp", "Qwen Image"),
          (r"cross_attn|ffn[._]", "Wan"), (r"joint_blocks", "SD 3"), (r"lora_te2_|text_encoder_2|add_embedding|label_emb|transformer_blocks[._]9[._]", "SDXL"), (r"input_blocks|down_blocks|lora_te_", "SD 1.5"))


def hf_base(keys: list, md: dict) -> str:
    """Под какую модель лора: по названиям слоёв, это надёжнее имени файла. Пусто = не узнали."""
    if not any(re.search(r"lora|lokr|loha|hada|dora", k, re.I) for k in keys):
        return "другое, это не лора"
    text = "\n".join(keys)
    if KREA_KEYS.search(text):
        return "Krea 2"
    said = " ".join(str(md.get(k) or "") for k in ("ss_base_model_version", "modelspec.architecture", "base_model")).lower()
    if re.search(r"krea[-_ /]*2", said):
        return "Krea 2"
    return next((n for rx, n in OTHERS if re.search(rx, text)), "")


def hf_head(repo: str, path: str, sha: str) -> dict:
    """Начало файла, пара сотен КБ: модель, слова и подписи. Саму лору ради этого не качаем."""
    if sha in hf_heads:
        return hf_heads[sha]
    out = {"base": "", "words": [], "tags": []}
    url = hf_url(repo, path)
    size = struct.unpack("<Q", hf_get(url, {"Range": "bytes=0-7"}).content[:8])[0]
    if size > 16 * 1024 ** 2:
        return out
    try:
        d = json.loads(hf_get(url, {"Range": f"bytes=8-{7 + size}"}).content[:size])
    except ValueError:
        return out
    md = d.pop("__metadata__", None) or {}
    out["base"] = hf_base(list(d), md)
    for k, v in md.items():
        if re.search(r"trigger|activation|trained_?words", k, re.I) and isinstance(v, str) and v.strip():
            try:
                j = json.loads(v)
            except ValueError:
                j = v
            out["words"] += [w.strip(" ,\n") for w in (j if isinstance(j, list) else [j]) if isinstance(w, str) and 0 < len(w.strip(" ,\n")) <= 200]
    try:                                      # kohya пишет, какие подписи были у картинок и сколько раз
        n: dict[str, int] = {}
        for part in json.loads(md.get("ss_tag_frequency") or "{}").values():
            for t, c in part.items():
                n[t.strip()] = n.get(t.strip(), 0) + int(c)
        out["tags"] = [t for t in sorted(n, key=lambda t: -n[t]) if t and len(t) < 120][:15]
    except (ValueError, TypeError, AttributeError):
        pass
    out["words"] = list(dict.fromkeys(out["words"]))[:12]
    hf_heads[sha] = out
    return out


def hf_folders(repo: str, fresh: bool = False) -> dict:
    """Папки репо в том же виде, что папки civitai: странице всё равно, откуда лора."""
    repo = hf_repo(repo)
    with lock:
        hit = hf_seen.get(repo)
    if hit and not fresh and time.time() - hit[0] < FRESH:
        return hit[1]
    tree, url = [], f"{HF}/api/models/{repo}/tree/main?recursive=true"
    for _ in range(10):
        r = hf_get(url)
        tree += [x for x in r.json() if x.get("type") == "file"]
        url = (r.links.get("next") or {}).get("url") or ""
        if urlparse(url).hostname != "huggingface.co":
            break
    paths = {x["path"]: x for x in tree}
    loras = [x for x in tree if x["path"].lower().endswith(".safetensors") and x.get("size", 0) > 10000][:1000]

    def one(x: dict) -> dict:
        path, stem = x["path"], os.path.splitext(x["path"])[0]
        sha = str((x.get("lfs") or {}).get("oid") or "")
        n = HF_BASE + int((sha or hashlib.sha256(f"{repo}/{path}/{x.get('oid')}".encode()).hexdigest())[:12], 16)
        bad = ""
        try:
            h = hf_head(repo, path, sha or str(n))
        except Oops:                          # одна лора не прочиталась: остальные из-за неё не прячем
            h, bad = {"base": "", "words": [], "tags": []}, "не смог прочитать начало файла"
        text = ""
        if stem + ".txt" in paths and paths[stem + ".txt"].get("size", 0) < 100_000:
            try:
                text = hf_get(hf_url(repo, stem + ".txt")).content.decode("utf-8", "replace").strip("\ufeff \r\n")
            except Oops:
                pass
        lines = [w.strip(" ,\t") for w in text.splitlines() if w.strip(" ,\t")]
        words = lines if lines and len(lines) <= 12 and all(len(w) <= 200 for w in lines) else []      # длинный текст это описание, а не слова
        pics = sorted((p for p in paths if p.lower().endswith(PICS) and re.fullmatch(re.escape(stem) + r"(?:[ ._\-(]*\d+\)?|\.preview)?", os.path.splitext(p)[0])), key=lambda p: (len(p), p))[:12]
        name = os.path.basename(path)
        v = {"id": n, "name": "", "base": h["base"], "words": list(dict.fromkeys(words + h["words"]))[:12], "paid": "", "img": hf_pic(repo, pics[0], 450) if pics else None,
             "files": [{"id": n, "name": name, "mb": round(x["size"] / 1048576, 1), "primary": True, "url": hf_url(repo, path), "sha": sha}]}
        t = os.path.splitext(name)[0]
        with lock:
            known[n] = {"model": n, "title": t, "kind": "lora", "version": v, "hf": {"repo": repo, "path": path, "text": "" if words else text, "tags": h["tags"], "pics": pics, "bad": bad}}
        return {"id": n, "name": t, "type": "LORA", "kind": "lora", "best": n, "hf": f"{HF}/{repo}/blob/main/{quote(path)}",
                "versions": [{**v, "files": [{k: f[k] for k in ("id", "name", "mb")} for f in v["files"]]}]}

    with ThreadPoolExecutor(8) as pool:
        got = list(pool.map(one, loras))
    dirs: dict[str, list] = {}
    for x, m in zip(loras, got):
        dirs.setdefault(os.path.dirname(x["path"]), []).append(m)
    out = {"repo": repo, "folders": [{"id": "hf:" + d, "name": d or "Без папки", "items": dirs[d]} for d in sorted(dirs, key=str.lower)]}
    with lock:
        hf_seen[repo] = (time.time(), out)
    return out


def hf_pic(repo: str, path: str, w: int) -> dict:
    return {"url": f"../sudcol/hf/pic?repo={quote(repo, safe='')}&path={quote(path, safe='')}&w={w}", "adult": False}


def hf_shot(repo: str, path: str, w: int) -> bytes:
    """Картинка закрытого репо: браузеру её не открыть, отдаём сами и сразу уменьшенной."""
    from PIL import Image, ImageOps
    if not path.lower().endswith(PICS) or ".." in path:
        raise Oops("это не картинка")
    raw = hf_get(hf_url(hf_repo(repo), path)).content
    try:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    except Exception:
        raise Oops("картинка не читается")
    im.thumbnail((w, w * 2))
    b = io.BytesIO()
    im.save(b, "JPEG", quality=86)
    return b.getvalue()


def hf_info(mid: int, repo: str) -> dict:
    k = hf_known(mid, repo)
    h, esc = k["hf"], html.escape
    about = f"<p>{esc(h['text'])}</p>".replace("\n", "<br>") if h["text"] else ""
    if h["tags"]:
        about += "<h3>Чем подписывали картинки при обучении</h3><p>Чаще всего. Триггер-слово обычно среди первых.</p><p>" + esc(", ".join(h["tags"])) + "</p>"
    if h["bad"]:
        about += f"<p>{esc(h['bad'])}</p>"
    return {"id": mid, "name": k["title"], "about": about or "<p>Описания рядом с файлом нет. Положи в репо текстовый файл с тем же именем, и он появится здесь.</p>", "author": h["repo"], "tags": [], "downloads": 0, "likes": 0, "versions": {}}


def hf_known(n: int, repo: str) -> dict:
    """После нового пода страница помнит лору, а мы ещё нет: перечитаем репо."""
    if n not in known:
        if not repo:
            raise Oops("эта лора из репо Hugging Face, а его название не вписано в настройках")
        hf_folders(repo)
        if n not in known:                    # файл могли залить только что
            hf_folders(repo, True)
    if n not in known:
        raise Oops("в репо на Hugging Face этого файла больше нет")
    return known[n]


def hf_shots(mid: int, repo: str) -> dict:
    h = hf_known(mid, repo)["hf"]
    return {"items": [{"id": i, "thumb": hf_pic(h["repo"], p, 450)["url"], "big": hf_pic(h["repo"], p, 1600)["url"], "video": False, "adult": False, "user": "", "w": 1, "h": 1, "likes": 0, "meta": None} for i, p in enumerate(h["pics"])], "next": ""}


def fix_keys(path: str) -> None:
    """Часть лор (их пишет PEFT) зовёт слои base_model.model.…: Neo таких имён не знает и молча рисует без лоры. Правим имена, веса те же."""
    pre = "base_model.model."
    with open(path, "rb") as f:
        size = struct.unpack("<Q", f.read(8))[0]
        if size > 16 * 1024 ** 2:
            return
        d = json.loads(f.read(size))
        keys = [k for k in d if k.startswith(pre)]
        if not keys or not KREA_KEYS.search("\n".join(keys)):
            return
        head = json.dumps({("diffusion_model." + re.sub(r"^(?:diffusion_model|transformer)\.", "", k[len(pre):])) if k.startswith(pre) else k: v for k, v in d.items()}, separators=(",", ":")).encode()
        head += b" " * (-len(head) % 8)
        with open(path + ".fix", "wb") as w:
            w.write(struct.pack("<Q", len(head)) + head)
            shutil.copyfileobj(f, w, 1 << 22)
    os.replace(path + ".fix", path)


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
        hf = info.get("hf")
        who = "Hugging Face" if hf else "civitai"
        if u.scheme != "https" or u.hostname not in (("huggingface.co",) if hf else HOSTS):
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
        # requests сам убирает ключ из заголовков, когда сайт перекидывает на чужое хранилище
        with requests.get(f["url"], headers=hf_headers() if hf else headers(), stream=True, timeout=(20, 60)) as r:
            if r.status_code in (401, 403):
                raise Oops("Hugging Face не отдаёт файл: проверь ключ HF" if hf else "civitai не отдаёт файл: платный или закрыт автором")
            if r.status_code != 200 or "text/html" in r.headers.get("content-type", ""):
                raise Oops(f"{who} не отдал файл ({r.status_code})")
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
        if kind == "lora":
            try:
                fix_keys(tmp)
            except (ValueError, struct.error):
                pass                          # не разобрали заголовок: оставляем файл как есть
        stem = os.path.splitext(name)[0]
        if v["img"]:
            try:
                p = None if hf else requests.get(v["img"]["url"], headers=UA, timeout=20)
                shot = hf_shot(hf["repo"], hf["pics"][0], 450) if hf else p.content if p.ok and p.headers.get("content-type", "").startswith("image/") else b""
                if shot:
                    with open(os.path.join(d, stem + ".preview.jpg"), "wb") as w:
                        w.write(shot)
            except (requests.RequestException, Oops):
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
        for x in (tmp, f"{tmp}.fix"):
            if tmp and os.path.exists(x):
                os.remove(x)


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


def want(model: int, version: int, file: int = 0, repo: str = "") -> None:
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
    if version >= HF_BASE:
        hf_known(version, repo)
    elif version not in known:
        for m in api("v1/models", {"ids": str(model), "nsfw": "true", "limit": 1}).get("items") or []:
            slim(m)
    k = known.get(version)
    if not k or not k["version"]["files"]:
        raise Oops("на сайте её больше нет")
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
    def _info(model: int, repo: str = ""):
        return guard(lambda: hf_info(model, repo) if model >= HF_BASE else info(model))

    @app.get("/sudcol/hf")
    def _hf(repo: str, fresh: bool = False):
        return guard(lambda: hf_folders(repo, fresh))

    @app.get("/sudcol/hf/pic")
    def _hf_pic(repo: str, path: str, w: int = 450):
        return guard(lambda: Response(hf_shot(repo, path, 1600 if w > 450 else 450), media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"}))

    @app.get("/sudcol/gallery")
    def _gallery(model: int, version: int = 0, sort: str = "", author: str = "", prompts: bool = False, cursor: str = "", repo: str = ""):
        return guard(lambda: hf_shots(model, repo) if model >= HF_BASE else gallery(model, version, sort, author, prompts, cursor))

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
    def _want(model: int = Body(...), version: int = Body(...), file: int = Body(0), repo: str = Body(""), x_sudcol: str = Header("")):
        def go():
            if not x_sudcol:
                raise Oops("нет доступа")
            want(model, version, file, repo)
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
