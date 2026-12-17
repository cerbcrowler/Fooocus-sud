"""LoRA по требованию (под RunPod): на диске — «пустышки», файл качается с Drive перед первой генерацией с ним.

sud/runpod.py при старте кладёт пустышки (0 байт) всех .safetensors из Drive models/loras и реестр
/workspace/sud_lazy.json: {полный путь пустышки: {"rel": путь на Drive, "size": байт}}.
modules/core.py → refresh_loras зовёт ensure(путь) перед загрузкой LoRA. Скачивание — через курьер Мегабота
(SUD_COURIER + SUD_DRIVE_TOKEN из env), второй раз за сессию не качаем.
Нет реестра (Colab) → ensure ничего не делает. Только стандартная библиотека.
"""

import json
import os
import threading
import time
import urllib.parse
import urllib.request

REGISTRY = "/workspace/sud_lazy.json"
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
        courier, token = os.environ.get("SUD_COURIER", "").rstrip("/"), os.environ.get("SUD_DRIVE_TOKEN", "")
        name = os.path.basename(real)
        mb = entry["size"] / 2**20
        print(f"[sud.lazy] ⬇️ LoRA с Drive: {name} ({mb:.0f} МБ)…", flush=True)
        t, tmp = time.time(), real + ".part"
        try:
            q = urllib.parse.urlencode({"path": entry["rel"]})
            req = urllib.request.Request(f"{courier}/file?{q}", headers={"X-Drive-Token": token})
            deadline = time.time() + 900
            while True:
                # 202 — Мегабот кладёт LoRA на полку R2; потом переадресация на ссылку Cloudflare
                with urllib.request.urlopen(req, timeout=120) as r:
                    if r.status == 202:
                        if time.time() > deadline:
                            raise TimeoutError("Мегабот так и не выложил LoRA на полку")
                        time.sleep(3)
                        continue
                    with open(tmp, "wb") as f:
                        while True:
                            chunk = r.read(1 << 20)
                            if not chunk:
                                break
                            f.write(chunk)
                break
            if os.path.getsize(tmp) != entry["size"]:
                raise IOError(f"размер {os.path.getsize(tmp)} вместо {entry['size']}")
            os.replace(tmp, real)
        except Exception as e:
            try:
                os.remove(tmp)
            except OSError:
                pass
            print(f"[sud.lazy] ❌ LoRA {name} не скачалась: {e}", flush=True)
            return False
        dt = max(time.time() - t, 0.01)
        print(f"[sud.lazy] ✅ {name}: {mb:.0f} МБ за {dt:.0f} с ({mb / dt:.0f} МБ/с)", flush=True)
        return True
