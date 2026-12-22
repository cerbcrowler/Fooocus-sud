"""📚 Вкладка «LoRA» нового интерфейса: каталог с civitai + свои ★, теги, заметки, вес.

Каталог собирает Мегабот (megabot/modules/runpod/loracat.py) по SHA256 файлов на Drive и кладёт в
FOOOCUS-SUD/settings/loras.json (+ картинки settings/lora_previews/). Тут его только читаем — писать в
loras.json нельзя (под отправил бы свою копию на Drive поверх свежей). Своё — в settings/lora_meta.json.
🎨 Свои превью (3 варианта на своей модели) — settings/lora_own/<sha1 имени>/<ts>_<i>.jpg, список — lora_meta.json → own;
промпт превью и «добавлять ли триггер-слова» — lora_meta.json → pvcfg (у каждой LoRA свои).
Список файлов — тот же, что видит Fooocus (modules.config.lora_filenames): «папка/имя.safetensors».
"""

import hashlib
import json
import os
import re
import threading

from sud import paths

FOOOCUS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG_MAX, NOTE_MAX, RECENT_MAX = 40, 2000, 12
PREVIEW_RE = re.compile(r"[0-9A-Fa-f]{12}_\d+\.jpg")
PV_DEFAULT = "portrait photo of a woman, upper body, looking at camera, natural light"   # ⚙️ sud_lora_pv_prompt
_lock = threading.Lock()
_cat = {"mtime": None, "items": {}, "at": None}

# семейство базовой модели: civitai пишет «SDXL 1.0», «Pony», «Illustrious»…, заголовок файла — «sdxl_base_v1-0»,
# «stable-diffusion-v1/lora»… SDXL, Pony, Illustrious, NoobAI — одна архитектура: подходят к SDXL-чекпоинтам
FAMILIES = (("Pony", r"pony"), ("Illustrious", r"illustrious|noob"), ("SDXL", r"sdxl|stable-diffusion-xl"),
            ("SD1.5", r"sd ?1\.?5|stable-diffusion-v1|sd_v1"), ("Flux", r"flux"), ("SD3", r"sd ?3"))
SDXL_LIKE = ("SDXL", "Pony", "Illustrious")


def family(base):
    b = str(base or "").lower()
    for name, rx in FAMILIES:
        if re.search(rx, b):
            return name
    return "" if not b else "другое"


def _dir():
    return os.path.dirname(paths.settings_file("loras.json")) if paths.drive_mounted() else FOOOCUS_DIR


def preview_path(fname):
    return os.path.join(_dir(), "lora_previews", fname) if PREVIEW_RE.fullmatch(fname or "") else None


def _catalog():
    p = os.path.join(_dir(), "loras.json")
    try:
        m = os.path.getmtime(p)
    except OSError:
        return {}
    if m != _cat["mtime"]:
        try:
            with open(p, encoding="utf-8") as f:
                data = json.load(f)
            _cat.update(mtime=m, items=data.get("items") or {}, at=data.get("at"))
        except (OSError, ValueError):
            return _cat["items"]
    return _cat["items"]


def _store_path():
    return paths.settings_file("lora_meta.json") if paths.drive_mounted() else os.path.join(FOOOCUS_DIR, "sud_lora_meta.json")


def _load():
    try:
        with open(_store_path(), encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    for k, v in (("favorites", []), ("recent", []), ("tags", {}), ("notes", {}), ("weights", {}), ("own", {}), ("pvcfg", {})):
        d.setdefault(k, v)
    return d


def _save(d):
    p = _store_path()
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + ".tmp", "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(p + ".tmp", p)


def _tag(t):
    return " ".join(str(t or "").split()).lower()[:TAG_MAX]


def _set_tags(d, name, tags):
    tags = list(dict.fromkeys(t for t in map(_tag, tags) if t))
    if tags:
        d["tags"][name] = tags
    else:
        d["tags"].pop(name, None)


def own_dir(name=None):
    root = os.path.join(os.path.dirname(_store_path()), "lora_own")
    return os.path.join(root, hashlib.sha1(name.encode()).hexdigest()[:16]) if name else root


def _own_urls(d, name):
    rec = d["own"].get(name) or {}
    folder = own_dir(name)
    return [f"loras/own/{os.path.basename(folder)}/{f}" for f in rec.get("shots") or [] if os.path.isfile(os.path.join(folder, f))]


def pv_default():
    try:
        from sud import settings
        return (settings.effective().get("sud_lora_pv_prompt") or "").strip() or PV_DEFAULT
    except Exception:
        return PV_DEFAULT


def set_own(name, files, prompt, trig, at):
    with _lock:
        d = _load()
        d["own"][name] = {"shots": files, "prompt": prompt, "trig": trig, "at": at}
        if prompt or trig is not None:   # с чем рисовали — то и запомнить как промпт превью этой LoRA
            d["pvcfg"][name] = {"prompt": prompt, "trig": trig}
        _save(d)
    folder = own_dir(name)
    for f in os.listdir(folder) if os.path.isdir(folder) else []:
        if f not in files:
            try:
                os.remove(os.path.join(folder, f))
            except OSError:
                pass


def _drop_own(d, name):
    d["own"].pop(name, None)
    folder = own_dir(name)
    for f in os.listdir(folder) if os.path.isdir(folder) else []:
        try:
            os.remove(os.path.join(folder, f))
        except OSError:
            pass
    try:
        os.rmdir(folder)
    except OSError:
        pass


def _key(name):
    return str(name).replace("\\", "/")


def _item(name, cat, d):
    e = cat.get(_key(name)) or {}
    c, fm = e.get("civitai") or {}, e.get("file") or {}
    base = c.get("base") or fm.get("base") or ""
    folder, _, file = _key(name).rpartition("/")
    return {"name": name, "folder": folder, "file": file[:-12] if file.lower().endswith(".safetensors") else file,
            "src": e.get("source") or "", "title": c.get("model") or fm.get("title") or "", "version": c.get("version") or "",
            "base": base, "family": family(base), "trained": c.get("trained") or ([fm["trigger"]] if fm.get("trigger") else []),
            "ctags": c.get("tags") or [], "creator": c.get("creator") or "", "likes": c.get("likes"), "downloads": c.get("downloads"),
            "mid": c.get("model_id"), "vid": c.get("version_id"), "pv": [p["file"] for p in e.get("previews") or []],
            "fav": name in d["favorites"], "tags": d["tags"].get(name, []), "note": d["notes"].get(name, ""),
            "weight": d["weights"].get(name, 1.0), "own": _own_urls(d, name) if name in d["own"] else [],
            "pvp": (d["pvcfg"].get(name) or {}).get("prompt", ""), "pvt": (d["pvcfg"].get(name) or {}).get("trig")}


def state(names, msg=""):
    cat, d = _catalog(), _load()
    have = set(names)
    return {"items": [_item(n, cat, d) for n in names], "recent": [r for r in d["recent"] if r in have],
            "catalog_at": _cat["at"] if cat else None, "pv_default": pv_default(), "message": msg}


def info(name):
    """Подробно для карточки: описание, промпты картинок-примеров, теги обучения из файла."""
    e = _catalog().get(_key(name)) or {}
    c, fm = e.get("civitai") or {}, e.get("file") or {}
    return {"name": name, "desc": c.get("desc") or "", "vdesc": c.get("vdesc") or "", "nsfw": c.get("nsfw"),
            "previews": [{"file": p["file"], "prompt": p.get("prompt") or "", "negative": p.get("negative") or "",
                          "w": p.get("w"), "h": p.get("h")} for p in e.get("previews") or []],
            "file_tags": fm.get("tags") or [], "file_base": fm.get("base") or "", "error": e.get("error") or ""}


def apply(cmd, names):
    with _lock:
        d = _load()
        op, name = cmd.get("op"), cmd.get("name") or ""
        if op == "fav":
            for n in cmd.get("names") or [name]:
                if cmd.get("on") and n not in d["favorites"]:
                    d["favorites"].append(n)
                elif not cmd.get("on") and n in d["favorites"]:
                    d["favorites"].remove(n)
        elif op == "tag":
            t = _tag(cmd.get("tag"))
            if not t:
                return state(names, "пустой тег")
            for n in cmd.get("names") or []:
                have = d["tags"].get(n, [])
                _set_tags(d, n, have + [t] if cmd.get("on") else [x for x in have if x != t])
        elif op == "meta":
            _set_tags(d, name, cmd.get("tags") or [])
            note = str(cmd.get("note") or "").strip()[:NOTE_MAX]
            if note:
                d["notes"][name] = note
            else:
                d["notes"].pop(name, None)
            try:
                w = round(min(max(float(cmd.get("weight", 1.0)), -5.0), 5.0), 2)
            except (TypeError, ValueError):
                w = 1.0
            if w == 1.0:
                d["weights"].pop(name, None)
            else:
                d["weights"][name] = w
            if "pv_prompt" in cmd or "pv_trig" in cmd:   # промпт превью и галочка «триггер-слова»
                cfg = {"prompt": " ".join(str(cmd.get("pv_prompt") or "").split())[:1000], "trig": cmd.get("pv_trig")}
                if cfg["prompt"] or cfg["trig"] is not None:
                    d["pvcfg"][name] = cfg
                else:
                    d["pvcfg"].pop(name, None)
        elif op == "own_drop":
            _drop_own(d, name)
        elif op == "rename_tag":
            old, new = _tag(cmd.get("tag")), _tag(cmd.get("new"))
            for n, have in list(d["tags"].items()):
                if old in have:
                    _set_tags(d, n, [new if x == old else x for x in have])
        elif op == "used":
            d["recent"] = ([name] + [r for r in d["recent"] if r != name])[:RECENT_MAX]
        else:
            return state(names)
        _save(d)
    return state(names)
