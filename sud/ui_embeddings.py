"""Панель 🧬 «Эмбеддинги» у поля промпта: превью, поиск, ⭐ избранное, недавние, негативные.

Список — файлы в models/embeddings (туда ссылками подключены папки с Drive, см. sud/paths.py).
Превью — картинка с тем же именем рядом с эмбеддингом (.jpeg/.jpg/.png/.webp, в т.ч. «имя.preview.png»),
уменьшается до миниатюры и отдаётся как data-URI. Избранное, недавние, ручные пометки «негативный»,
🏷 теги, заметки и вес по умолчанию — в FOOOCUS-SUD/settings/embeddings.json.
🎨 Свои превью (нарисованные на своей модели, «до/после») — settings/emb_previews/<sha1 имени>/, список — там же
в embeddings.json → own. Они важнее картинки с civitai, а её саму не трогаем (удалил свои — вернулась civitai).

SDXL или нет: у SDXL-эмбеддингов в .safetensors есть ключи clip_g/clip_l (читаем только заголовок файла).
"""

import base64
import hashlib
import io
import json
import os
import re
import struct
import threading

import gradio as gr

from sud import paths

FOOOCUS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMB_DIR = os.path.join(FOOOCUS_DIR, "models", "embeddings")
EXTS = (".safetensors", ".pt", ".bin")
PREVIEW_EXTS = (".preview.png", ".preview.jpeg", ".preview.jpg", ".jpeg", ".jpg", ".png", ".webp")
NEG_RE = re.compile(r"neg|unaesthetic|bad[_-]?|worst|lowres|ugly|easynegative|deformed", re.I)
RECENT_MAX = 10
TAG_MAX = 40          # длина тега
# 🎨 стандартные промпты своих превью; свои — ⚙️ Настройки (sud_emb_pv_portrait / sud_emb_pv_full), у эмбеддинга — в карточке
PV_DEFAULT = {"portrait": "portrait photo of a woman, upper body, looking at camera, natural light",
              "full": "full body photo of a woman standing, outdoors, natural light"}
NOTE_MAX = 2000
# кэш превью и SDXL-проверки: чтение с Drive медленное (~1 с на файл), поэтому храним в памяти
# и в файле рядом с Fooocus (переживает перезапуски Fooocus в пределах сессии Colab)
CACHE_FILE = os.path.join(FOOOCUS_DIR, "sud_embeddings_cache.json")
try:
    with open(CACHE_FILE, encoding="utf-8") as _f:
        _disk = json.load(_f)
except Exception:
    _disk = {}
_thumbs = {tuple(k.split("|", 1)): v for k, v in _disk.get("thumbs", {}).items()}
_kinds = {tuple(k.split("|", 1)): v for k, v in _disk.get("kinds", {}).items()}
_dirty = False
_lock = threading.Lock()   # запросы панели идут из разных потоков — чтение-правка-запись по одному


def _key(path):
    return (path, str(os.path.getmtime(path)))


def _flush_cache():
    global _dirty
    if not _dirty:
        return
    try:
        data = {"thumbs": {"|".join(k): v for k, v in _thumbs.items()},
                "kinds": {"|".join(k): v for k, v in _kinds.items()}}
        with open(CACHE_FILE + ".tmp", "w", encoding="utf-8") as f:
            json.dump(data, f)
        os.replace(CACHE_FILE + ".tmp", CACHE_FILE)
        _dirty = False
    except OSError:
        pass


def _store_path():
    return paths.settings_file("embeddings.json") if paths.drive_mounted() else os.path.join(FOOOCUS_DIR, "sud_embeddings.json")


def _load_store():
    try:
        with open(_store_path(), encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        data = {}
    data.setdefault("favorites", [])
    data.setdefault("recent", [])
    data.setdefault("negative", {})
    data.setdefault("tags", {})      # имя → [тег, …]
    data.setdefault("notes", {})     # имя → заметка
    data.setdefault("weights", {})   # имя → вес по умолчанию (нет записи — 1.0)
    data.setdefault("own", {})       # имя → {"prompt": …, "shots": [{"img": файл, "base": файл без эмбеддинга | None, "label"}]}
    return data


def _tag(t):
    return " ".join(str(t or "").split()).lower()[:TAG_MAX]


def _set_tags(store, name, tags):
    tags = list(dict.fromkeys(t for t in map(_tag, tags) if t))
    if tags:
        store["tags"][name] = tags
    else:
        store["tags"].pop(name, None)


def _save_store(data):
    p = _store_path()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(p + ".tmp", p)


def own_dir(name=None):
    """Папка своих превью (settings/emb_previews), с name — папка одного эмбеддинга."""
    root = os.path.join(os.path.dirname(_store_path()), "emb_previews")
    return os.path.join(root, hashlib.sha1(name.encode()).hexdigest()[:16]) if name else root


def own_files(store, name):
    """Файлы своих превью эмбеддинга → [{img, base, label}] с полными путями (только существующие)."""
    rec, d = store["own"].get(name) or {}, own_dir(name)
    out = []
    for sh in rec.get("shots") or []:
        img = os.path.join(d, sh.get("img") or "")
        if os.path.isfile(img):
            base = os.path.join(d, sh["base"]) if sh.get("base") else None
            out.append({"img": img, "base": base if base and os.path.isfile(base) else None, "label": sh.get("label") or ""})
    return out


def _own_public(store, name):
    rec = store["own"].get(name)
    if not rec:
        return None
    d = os.path.basename(own_dir(name))
    url = lambda p: f"embeddings/own/{d}/{os.path.basename(p)}"  # noqa: E731
    shots = [{"img": url(s["img"]), "base": url(s["base"]) if s["base"] else None, "label": s["label"]} for s in own_files(store, name)]
    return {"prompt": rec.get("prompt") or "", "full": rec.get("full") or "", "shots": shots, "at": rec.get("at")} if shots else None


def pv_prompts():
    """Стандартные промпты превью: из ⚙️ Настроек, пусто — PV_DEFAULT."""
    try:
        from sud import settings
        cfg = settings.effective()
    except Exception:
        cfg = {}
    return {k: (cfg.get(f"sud_emb_pv_{k}") or "").strip() or v for k, v in PV_DEFAULT.items()}


def set_own(name, prompt, shots, at, full=""):
    """Запомнить новый набор своих превью (файлы уже лежат в own_dir(name)); старые файлы — удалить."""
    with _lock:
        store = _load_store()
        store["own"][name] = {"prompt": prompt, "full": full, "shots": shots, "at": at}
        _save_store(store)
    keep = {x for s in shots for x in (s.get("img"), s.get("base")) if x}
    d = own_dir(name)
    for f in os.listdir(d) if os.path.isdir(d) else []:
        if f not in keep:
            try:
                os.remove(os.path.join(d, f))
            except OSError:
                pass


def _drop_own(store, name):
    store["own"].pop(name, None)
    d = own_dir(name)
    for f in os.listdir(d) if os.path.isdir(d) else []:
        try:
            os.remove(os.path.join(d, f))
        except OSError:
            pass
    try:
        os.rmdir(d)
    except OSError:
        pass


def _is_sdxl(path):
    """True — SDXL, False — SD1.5, None — не понять (.pt/.bin или битый файл)."""
    global _dirty
    try:
        key = _key(path)
    except OSError:
        return None
    if key in _kinds:
        return _kinds[key]
    result = None
    if path.endswith(".safetensors"):
        try:
            with open(path, "rb") as f:
                n = struct.unpack("<Q", f.read(8))[0]
                header = json.loads(f.read(min(n, 1_000_000)))
            keys = set(header) - {"__metadata__"}
            result = bool({"clip_g", "clip_l"} & keys) if keys else None
        except Exception:
            result = None
    _kinds[key] = result
    _dirty = True
    return result


def _preview(path):
    real = os.path.realpath(path)
    stem = os.path.splitext(real)[0]
    for ext in PREVIEW_EXTS:
        p = stem + ext
        if os.path.isfile(p):
            return p
    return None


def _thumb(img_path, size=112):
    global _dirty
    try:
        key = _key(img_path)
    except OSError:
        return None
    if key in _thumbs:
        return _thumbs[key]
    try:
        from PIL import Image
        with Image.open(img_path) as im:
            im = im.convert("RGB")
            im.thumbnail((size, size))
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=80)
        uri = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        uri = None
    _thumbs[key] = uri
    _dirty = True
    return uri


def _own_main(store, name):
    if name not in store["own"]:
        return None
    files = own_files(store, name)
    return files[0]["img"] if files else None


def _folder(full):
    """Папка эмбеддинга на Drive относительно models/embeddings ('' — корень).
    Fooocus видит их плоским списком (ссылки), поэтому папку берём из того, куда ведёт ссылка."""
    real = os.path.dirname(os.path.realpath(full))
    for base in (os.path.realpath(paths.EMBEDDINGS), os.path.realpath(EMB_DIR)):
        rel = os.path.relpath(real, base)
        if rel == ".":
            return ""
        if not rel.startswith(".."):
            return rel.replace(os.sep, "/")
    return ""


def _items(store):
    items = []
    if not os.path.isdir(EMB_DIR):
        return items
    for root, _, files in os.walk(EMB_DIR):
        for f in sorted(files, key=str.lower):
            if not f.endswith(EXTS):
                continue
            full = os.path.join(root, f)
            if not os.path.exists(full):      # битая ссылка
                continue
            name = os.path.splitext(f)[0]
            neg = store["negative"].get(name)
            items.append({
                "name": name,
                "folder": _folder(full),
                "neg": bool(NEG_RE.search(name)) if neg is None else bool(neg),
                "neg_auto": neg is None,
                "fav": name in store["favorites"],
                "tags": store["tags"].get(name, []),
                "note": store["notes"].get(name, ""),
                "weight": store["weights"].get(name, 1.0),
                "own": _own_public(store, name),
                "civitai": bool(_preview(full)),
                "sdxl": _is_sdxl(full),
                "thumb": (lambda p: _thumb(p) if p else None)(_own_main(store, name) or _preview(full)),
            })
    return items


def state(msg=""):
    store = _load_store()
    items = _items(store)
    names = {i["name"] for i in items}
    _flush_cache()
    return json.dumps({"items": items, "recent": [r for r in store["recent"] if r in names], "pv": pv_prompts(),
                       "folder": paths.EMBEDDINGS, "message": msg}, ensure_ascii=False)


def apply(payload):
    with _lock:
        return _apply(payload)


def _apply(payload):
    try:
        cmd = json.loads(payload or "{}")
    except ValueError:
        cmd = {}
    op, name = cmd.get("op", "state"), cmd.get("name", "")
    store = _load_store()
    changed = True
    if op == "fav":            # {name, on} или {names: [...], on}
        for n in cmd.get("names") or [name]:
            if cmd.get("on") and n not in store["favorites"]:
                store["favorites"].append(n)
            elif not cmd.get("on") and n in store["favorites"]:
                store["favorites"].remove(n)
    elif op == "neg":
        store["negative"][name] = bool(cmd.get("on"))
    elif op == "tag":          # {names: [...], tag, on} — повесить/снять тег у нескольких сразу
        t = _tag(cmd.get("tag"))
        if not t:
            return state("пустой тег")
        for n in cmd.get("names") or []:
            have = store["tags"].get(n, [])
            _set_tags(store, n, have + [t] if cmd.get("on") else [x for x in have if x != t])
    elif op == "meta":         # {name, tags, note, weight} — из карточки эмбеддинга
        _set_tags(store, name, cmd.get("tags") or [])
        note = str(cmd.get("note") or "").strip()[:NOTE_MAX]
        if note:
            store["notes"][name] = note
        else:
            store["notes"].pop(name, None)
        try:
            w = round(min(max(float(cmd.get("weight", 1.0)), 0.0), 3.0), 2)
        except (TypeError, ValueError):
            w = 1.0
        if w == 1.0:
            store["weights"].pop(name, None)
        else:
            store["weights"][name] = w
    elif op == "rename_tag":   # {tag, new} — во всех эмбеддингах; new пустой — удалить тег
        old, new = _tag(cmd.get("tag")), _tag(cmd.get("new"))
        for n, have in list(store["tags"].items()):
            if old in have:
                _set_tags(store, n, [new if x == old else x for x in have])
    elif op == "own_drop":     # {name} — удалить свои превью (вернётся картинка с civitai, если есть)
        _drop_own(store, name)
    elif op == "used":
        store["recent"] = [name] + [r for r in store["recent"] if r != name]
        store["recent"] = store["recent"][:RECENT_MAX]
    else:
        changed = False
    if changed:
        try:
            _save_store(store)
        except OSError as e:
            return state(f"Не удалось сохранить: {e}")
    return state()


def preview_file(name):
    """Полная картинка-превью эмбеддинга по имени (для карточки) → путь | None."""
    for root, _, files in os.walk(EMB_DIR):
        for f in files:
            if f.endswith(EXTS) and os.path.splitext(f)[0] == name:
                return _preview(os.path.join(root, f))
    return None


def warm_up():
    """Прогреть кэш превью в фоне при старте Fooocus — чтобы первое открытие 🧬 было мгновенным."""
    import threading
    threading.Thread(target=lambda: state(), daemon=True).start()


def wire():
    warm_up()
    with gr.Column(elem_classes=["sud-hidden-btn"]):
        op = gr.Textbox(value="", show_label=False, container=False, elem_classes=["sud-em-op"])
        out = gr.Textbox(value="", show_label=False, container=False, elem_classes=["sud-em-state"])
        btn = gr.Button("apply", elem_classes=["sud-em-op-btn"])
    btn.click(apply, [op], [out], queue=False, show_progress=False)
