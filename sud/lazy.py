"""LoRA по требованию (под RunPod): на диске — «пустышки», файл качается с Drive перед первой генерацией с ним.

sud/runpod.py при старте кладёт пустышки (0 байт) всех .safetensors из Drive models/loras и реестр
/workspace/sud_lazy.json: {полный путь пустышки: {"rel": путь на Drive, "size": байт}}.
modules/core.py → refresh_loras зовёт ensure(путь) перед загрузкой LoRA. Скачивание — через курьер Мегабота
(SUD_COURIER + SUD_DRIVE_TOKEN из env), второй раз за сессию не качаем.
Нет реестра (Colab) → ensure ничего не делает. Только стандартная библиотека.

refresh() — «🔄 обновить» во вкладке LoRA: LoRA, добавленные на Drive после старта пода, → новые пустышки и записи
реестра; Мегабот дописывает их в каталог civitai (settings/loras.json), под забирает свежий каталог и картинки.
"""

import json
import os
import threading
import time
import urllib.parse
import urllib.request

REGISTRY = "/workspace/sud_lazy.json"
PULLED = "/workspace/sud_pulled.json"   # что refresh() взял с Drive сам — sync_loop (sud/runpod.py) не отправит обратно
LAZY = "models/loras"
_reg = {"mtime": None, "data": {}}
_locks: dict[str, threading.Lock] = {}
_guard = threading.Lock()


def _registry():
    try:
        m = os.path.getmtime(REGISTRY)
    except OSError:
        return {}
    if m != _reg["mtime"]:
        with open(REGISTRY, encoding="utf-8") as f:
            _reg.update(mtime=m, data=json.load(f))
    return _reg["data"]


def pending(path):
    """Пустышка, которую ещё надо скачать → запись реестра, иначе None."""
    entry = _registry().get(os.path.realpath(path))
    if not entry:
        return None
    try:
        return entry if os.path.getsize(os.path.realpath(path)) != entry["size"] else None
    except OSError:
        return entry


def _courier():
    return os.environ.get("SUD_COURIER", "").rstrip("/"), os.environ.get("SUD_DRIVE_TOKEN", "")


def _call(method, path, timeout=120):
    courier, token = _courier()
    req = urllib.request.Request(f"{courier}/{path}", method=method, headers={"X-Drive-Token": token})
    return urllib.request.urlopen(req, timeout=timeout)


def _fetch(rel, dest, wait=900):
    """Файл с Drive через курьер → dest (через .part). 202 — Мегабот кладёт на полку R2, переспрашиваем."""
    tmp = dest + ".part"
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    q = urllib.parse.urlencode({"path": rel})
    deadline = time.time() + wait
    while True:
        with _call("GET", f"file?{q}") as r:
            if r.status == 202:
                if time.time() > deadline:
                    raise TimeoutError("Мегабот так и не выложил файл на полку")
                time.sleep(3)
                continue
            with open(tmp, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
        break
    os.replace(tmp, dest)


def ensure(path):
    """Скачать LoRA, если на месте пустышка. True — файл настоящий (или не наш), False — скачать не вышло."""
    entry = pending(path)
    if not entry:
        return True
    real = os.path.realpath(path)
    with _guard:
        lock = _locks.setdefault(real, threading.Lock())
    with lock:
        if not pending(path):   # пока ждали — скачал другой поток
            return True
        name = os.path.basename(real)
        mb = entry["size"] / 2**20
        print(f"[sud.lazy] ⬇️ LoRA с Drive: {name} ({mb:.0f} МБ)…", flush=True)
        t, tmp = time.time(), real + ".part"
        try:
            _fetch(entry["rel"], tmp)   # 202 — Мегабот кладёт LoRA на полку R2; потом ссылка Cloudflare
            if os.path.getsize(tmp) != entry["size"]:
                raise IOError(f"размер {os.path.getsize(tmp)} вместо {entry['size']}")
            os.replace(tmp, real)
        except Exception as e:
            for junk in (tmp, tmp + ".part"):
                try:
                    os.remove(junk)
                except OSError:
                    pass
            print(f"[sud.lazy] ❌ LoRA {name} не скачалась: {e}", flush=True)
            return False
        dt = max(time.time() - t, 0.01)
        print(f"[sud.lazy] ✅ {name}: {mb:.0f} МБ за {dt:.0f} с ({mb / dt:.0f} МБ/с)", flush=True)
        return True


# ---------- 🔄 «обновить» во вкладке LoRA ----------

def _tree(sub):
    q = urllib.parse.urlencode({"path": sub})
    try:
        with _call("GET", f"tree?{q}") as r:
            return json.load(r)["files"]
    except urllib.error.HTTPError as e:
        if e.code == 404:   # папки ещё нет
            return []
        raise


def _mark_pulled(rels, root):
    """Свежие файлы с Drive — отметить для sync_loop, чтобы он не отправил их обратно как «изменённые»."""
    try:
        with open(PULLED, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        data = {}
    for rel in rels:
        st = os.stat(os.path.join(root, rel))
        data[rel] = [st.st_mtime_ns, st.st_size]
    with open(PULLED + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(PULLED + ".tmp", PULLED)


def refresh(root, say=print):
    """→ {"new": [...], "gone": [...], "catalog": итог|None}. root — локальная копия FOOOCUS-SUD (sud.paths.PROJECT)."""
    if not os.path.exists(REGISTRY):
        return {"new": [], "gone": [], "catalog": None}
    say("смотрю Drive…")
    files = [f for f in _tree(LAZY) if f["path"].endswith(".safetensors") and f.get("size")]
    with open(REGISTRY, encoding="utf-8") as f:
        reg = json.load(f)
    have = {e["rel"] for e in reg.values()}
    new, gone = [], []
    for f in files:
        if f["path"] in have:
            continue
        full = os.path.join(root, f["path"])
        os.makedirs(os.path.dirname(full), exist_ok=True)
        if not os.path.exists(full):
            open(full, "wb").close()
        reg[os.path.realpath(full)] = {"rel": f["path"], "size": f["size"]}
        new.append(f["path"][len(LAZY) + 1:])
    on_drive = {f["path"] for f in files}
    for real, e in list(reg.items()):   # с Drive убрали — пустышку тоже (скачанную не трогаем)
        if e["rel"] not in on_drive and os.path.exists(real) and os.path.getsize(real) == 0:
            os.remove(real)
            reg.pop(real)
            gone.append(e["rel"][len(LAZY) + 1:])
    with open(REGISTRY + ".tmp", "w", encoding="utf-8") as f:
        json.dump(reg, f, ensure_ascii=False)
    os.replace(REGISTRY + ".tmp", REGISTRY)
    _reg["mtime"] = None
    catalog = None
    if new:
        catalog = _catalog(root, say)
    return {"new": new, "gone": gone, "catalog": catalog}


def _catalog(root, say):
    """Мегабот: новые LoRA → каталог civitai; потом свежий settings/loras.json и недостающие картинки — сюда."""
    try:
        with _call("POST", "loras/scan", timeout=60) as r:
            st = json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            say("каталог: Мегабот пока не умеет обновлять его с пода")
            return None
        if e.code != 409:   # 409 — уже обновляется, просто ждём
            raise
        st = {"running": True}
    deadline = time.time() + 900
    while st.get("running") and time.time() < deadline:
        say(f"каталог civitai: {st.get('done', 0)} из {st.get('total') or '…'}")
        time.sleep(3)
        with _call("GET", "loras/scan", timeout=60) as r:
            st = json.load(r)
    pulled = ["settings/loras.json"]
    _fetch("settings/loras.json", os.path.join(root, "settings", "loras.json"))
    for f in _tree("settings/lora_previews"):
        dest = os.path.join(root, f["path"])
        if not os.path.exists(dest):
            _fetch(f["path"], dest)
            pulled.append(f["path"])
    _mark_pulled(pulled, root)
    return st.get("summary")
