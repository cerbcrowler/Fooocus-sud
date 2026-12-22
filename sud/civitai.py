"""⬇ LoRA с civitai по ссылке (вкладка «LoRA» нового интерфейса). Только стандартная библиотека.

Под RunPod: всё делает Мегабот через курьер (у него ключ CIVITAI_TOKEN и ключ от Drive) — файл сразу ложится
на Drive в models/loras/<папка>/, потом 🔄 (sud/lazy.refresh) делает пустышку и тянет карточку каталога.
Colab: Drive смонтирован — качаем сами прямо туда; ключ — секрет Colab CIVITAI_TOKEN (sud/colab.py кладёт в KEY_FILE).
"""

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

KEY_FILE = os.path.expanduser("~/.config/fooocus-sud/civitai.key")
API = "https://civitai.com/api/v1"
DOWNLOAD = "https://civitai.com/api/download/models"
UA = "Mozilla/5.0 (compatible; Fooocus-sud)"   # urllib-овский User-Agent civitai режет (403)
LORA_TYPES = ("LORA", "LoCon", "DoRA", "LyCORIS")


class CivitaiError(Exception):
    pass


def on_pod():
    return bool(os.environ.get("SUD_DRIVE_TOKEN"))


def key():
    try:
        with open(KEY_FILE, encoding="utf-8") as f:
            k = f.read().strip()
    except OSError:
        k = ""
    return k or os.environ.get("CIVITAI_TOKEN", "").strip()


# ---------- под: через курьер Мегабота ----------

def _courier(method, path, body=None, timeout=60):
    url = os.environ.get("SUD_COURIER", "").rstrip("/") + "/" + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "X-Drive-Token": os.environ.get("SUD_DRIVE_TOKEN", ""), **({"Content-Type": "application/json"} if data else {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            msg = json.load(e).get("error") or e.reason
        except ValueError:
            msg = e.reason
        if e.code == 404 and path.startswith("civitai"):
            msg = msg if "загрузки" in str(msg) else "Мегабот пока не умеет качать с civitai (нужна выкатка)"
        raise CivitaiError(str(msg)) from None


# ---------- Colab: напрямую ----------

def parse(url):
    url = (url or "").strip()
    if not re.match(r"^https?://(?:www\.)?civitai\.(?:com|red|green)/", url, re.IGNORECASE):
        raise CivitaiError("это не ссылка civitai")
    m = re.search(r"/api/download/models/(\d+)", url)
    if m:
        return None, int(m.group(1))
    mid, vid = re.search(r"/models/(\d+)", url), re.search(r"[?&]modelVersionId=(\d+)", url)
    if not mid and not vid:
        raise CivitaiError("в ссылке нет номера модели (…/models/123…)")
    return (int(mid.group(1)) if mid else None), (int(vid.group(1)) if vid else None)


def _headers():
    k = key()
    return {"User-Agent": UA, **({"Authorization": f"Bearer {k}"} if k else {})}


def _get(path):
    try:
        with urllib.request.urlopen(urllib.request.Request(API + path, headers=_headers()), timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise CivitaiError("на civitai такого нет (или модель скрыта)") from None
        if e.code in (401, 403):
            raise CivitaiError("civitai не пускает — нужен ключ CIVITAI_TOKEN (секрет Colab) или модель закрыта автором") from None
        raise CivitaiError(f"civitai ответил {e.code}") from None


def _file(v):
    files = [f for f in v.get("files") or [] if f.get("type") == "Model"]
    return next((f for f in files if f.get("primary")), files[0] if files else None)


def _version(v):
    f = _file(v) or {}
    return {"id": v.get("id"), "name": v.get("name") or "", "base": v.get("baseModel") or "",
            "file": f.get("name") or "", "size": int((f.get("sizeKB") or 0) * 1024),
            "trained": [w.strip() for w in v.get("trainedWords") or [] if w and w.strip()],
            "image": next((i.get("url") for i in v.get("images") or [] if (i.get("type") or "image") == "image"), None)}


def clean_folder(folder):
    parts = [p.strip() for p in str(folder or "").replace("\\", "/").split("/") if p.strip()]
    if any(p in (".", "..") or not re.fullmatch(r"[\w .+()\[\]-]{1,60}", p) for p in parts) or len(parts) > 3:
        raise CivitaiError("папка: буквы, цифры, пробел, - _ . + ( ) [ ], не глубже 3 уровней")
    return "/".join(parts)


def clean_file(name):
    name = re.sub(r"[^\w .+()\[\]-]", "_", str(name or "")).strip(" .")
    if not name.lower().endswith(".safetensors"):
        raise CivitaiError(f"это не .safetensors: {name or '—'}")
    return name


def resolve(url):
    """Что за модель по ссылке → {model, type, lora, creator, nsfw, versions: [...], chosen}."""
    if on_pod():
        return _courier("POST", "civitai/resolve", {"url": url})
    mid, vid = parse(url)
    if mid is None:
        mid = _get(f"/model-versions/{vid}").get("modelId")
    m = _get(f"/models/{mid}")
    versions = [_version(v) for v in m.get("modelVersions") or []]
    if vid and not any(x["id"] == vid for x in versions):
        versions.insert(0, _version(_get(f"/model-versions/{vid}")))
    if not versions:
        raise CivitaiError("у модели нет файлов для скачивания")
    return {"model_id": mid, "model": m.get("name") or "", "type": m.get("type") or "", "nsfw": bool(m.get("nsfw")),
            "creator": (m.get("creator") or {}).get("username") or "", "lora": (m.get("type") or "") in LORA_TYPES,
            "versions": versions, "chosen": vid or versions[0]["id"]}


def download(version_id, folder, loras_dir, st):
    """Скачать версию; st — словарь состояния (stage, done, size, rel, error) — его читает интерфейс.
    Под: Мегабот кладёт на Drive, тут ждём. Colab: качаем сами в loras_dir/<папка>/<файл> (это и есть Drive)."""
    folder = clean_folder(folder)
    if on_pod():
        job = _courier("POST", "civitai", {"version_id": int(version_id), "folder": folder})
        st.update(rel=job["rel"], size=job["size"], stage=job["stage"], model=job.get("model", ""))
        while job["stage"] in ("download", "upload"):
            time.sleep(2)
            job = _courier("GET", f"civitai/{job['id']}")
            st.update(stage=job["stage"], done=job.get("done", 0), size=job.get("size") or st["size"])
        if job["stage"] == "error":
            raise CivitaiError(job.get("error") or "не скачалось")
        st.update(skipped=bool(job.get("skipped")))
        return
    v = _get(f"/model-versions/{int(version_id)}")
    f = _file(v)
    if not f:
        raise CivitaiError("у этой версии нет файла модели")
    name = clean_file(f.get("name"))
    rel = f"{folder}/{name}" if folder else name
    dest = os.path.join(loras_dir, *rel.split("/"))
    size = int((f.get("sizeKB") or 0) * 1024)
    st.update(rel=rel, size=size, stage="download", model=(v.get("model") or {}).get("name") or "")
    if os.path.isfile(dest) and size and abs(os.path.getsize(dest) - size) < 65536:
        st.update(skipped=True, done=size)
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = urllib.request.Request(f"{DOWNLOAD}/{int(version_id)}", headers=_headers())
    try:
        with urllib.request.urlopen(req, timeout=120) as r, open(dest + ".part", "wb") as out:
            st["size"] = int(r.headers.get("Content-Length") or 0) or size
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                out.write(chunk)
                st["done"] = st.get("done", 0) + len(chunk)
    except urllib.error.HTTPError as e:
        try:
            os.remove(dest + ".part")
        except OSError:
            pass
        if e.code in (401, 403):
            raise CivitaiError("civitai не отдаёт файл — нужен ключ CIVITAI_TOKEN (секрет Colab) или ранний доступ у автора") from None
        raise CivitaiError(f"civitai: скачивание — HTTP {e.code}") from None
    os.replace(dest + ".part", dest)
