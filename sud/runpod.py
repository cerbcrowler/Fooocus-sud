"""Запуск Fooocus-sud на поде RunPod (вторая «прихожая» рядом с sud/colab.py).

Под создаёт пульт Мегабота (модуль «🎮 RunPod») и передаёт всё через переменные окружения:

    SUD_COURIER       https://bots.period.pp.ua/hooks/runpod/drive — курьер Google Drive (ключ Drive — только в Мегаботе)
    SUD_DRIVE_TOKEN   ключ этого пода к курьеру (умирает, когда под выключен)
    SUD_MODEL         чекпоинт из пульта (ссылка HF или имя файла, см. sud.models.pult_model) — необязательно
    SUD_PROG_TOKEN    секретный путь информатора: GET :7866/<токен>/status → этап запуска + log_ago (для пульта)
    VPS_SSH_KEY_B64   ключ туннеля на VPS (тот же урезанный ключ, что в Colab: только туннель, без шелла)
    HF_TOKEN, DEEPL_API_KEY, OPENROUTER_API_KEY, FOOOCUS_USER, FOOOCUS_PASS — как секреты Colab (необязательно)

Что происходит:
  1. С Drive через курьера — в /workspace/drive/MyDrive/FOOOCUS-SUD: links.txt, settings/, wildcards/, эмбеддинги.
     LoRA пока не берём (их сотни; «по требованию» — следующий шаг).
  2. Фоном каждые 10 с: изменённые links.txt / settings / wildcards → обратно на Drive (удалённые → в корзину Drive).
  3. Дальше всё как в Colab (sud/colab.py): модели с HF (сначала из пульта), туннель → colab.period.pp.ua, venv, Fooocus.
     Для этого на поде есть /content — пути Colab работают без правок.

Запуск (команда пода): python3 -m sud.runpod
"""

import base64
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

FOOOCUS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("SUD_DRIVE_ROOT", "/workspace/drive/MyDrive")  # до импорта sud.paths / sud.settings
sys.path.insert(0, FOOOCUS_DIR)

from sud import paths  # noqa: E402

COURIER = os.environ.get("SUD_COURIER", "").rstrip("/")
TOKEN = os.environ.get("SUD_DRIVE_TOKEN", "")
LOCAL = paths.PROJECT
PULL = ("links.txt", "settings/", "wildcards/", "models/embeddings/")   # что берём с Drive при старте
PUSH = ("links.txt", "settings/", "wildcards/")                       # что отдаём обратно (= что курьер разрешает)
SYNC_EVERY = 10
PROG_PORT = 7866

state = {"stage": "start", "message": "", "at": time.time(), "errors": 0, "synced": 0}


def stage(name, message=""):
    state.update(stage=name, message=message, at=time.time())
    print(f"🎮 [{name}] {message}", flush=True)


# ---------- курьер ----------

def _req(method, path, data=None, ctype=None, timeout=120):
    url = f"{COURIER}/{path}"
    headers = {"X-Drive-Token": TOKEN}
    if ctype:
        headers["Content-Type"] = ctype
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    return urllib.request.urlopen(req, timeout=timeout)


def drive_tree(sub):
    q = urllib.parse.urlencode({"path": sub})
    try:
        with _req("GET", f"tree?{q}") as r:
            return json.load(r)["files"]
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise


def drive_get(rel, dest):
    q = urllib.parse.urlencode({"path": rel})
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    with _req("GET", f"file?{q}", timeout=300) as r, open(tmp, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    os.replace(tmp, dest)


def drive_put(rel, full):
    q = urllib.parse.urlencode({"path": rel})
    with open(full, "rb") as f:
        data = f.read()
    with _req("PUT", f"file?{q}", data=data, ctype="application/octet-stream") as r:
        r.read()


def drive_trash(rel):
    q = urllib.parse.urlencode({"path": rel})
    with _req("DELETE", f"file?{q}") as r:
        r.read()


# ---------- 1. с Drive на под ----------

def pull():
    stage("drive", "беру с Drive каталог, настройки, вайлдкарды и эмбеддинги")
    t = time.time()
    files = []
    for sub in PULL:
        if sub.endswith("/"):
            files += drive_tree(sub.rstrip("/"))
        else:
            files.append({"path": sub})
    os.makedirs(LOCAL, exist_ok=True)

    def one(f):
        drive_get(f["path"], os.path.join(LOCAL, f["path"]))
        return f.get("size") or 0

    with ThreadPoolExecutor(16) as ex:
        total = sum(ex.map(one, files))
    stage("drive", f"с Drive: {len(files)} файлов, {total / 2**20:.0f} МБ за {time.time() - t:.0f} с")


# ---------- 2. обратно на Drive ----------

def _snapshot():
    snap = {}
    for root in PUSH:
        full = os.path.join(LOCAL, root)
        if root.endswith("/"):
            for dirpath, _, names in os.walk(full):
                for n in names:
                    if n.endswith(".part"):
                        continue
                    p = os.path.join(dirpath, n)
                    st = os.stat(p)
                    snap[os.path.relpath(p, LOCAL)] = (st.st_mtime_ns, st.st_size)
        elif os.path.isfile(full):
            st = os.stat(full)
            snap[root] = (st.st_mtime_ns, st.st_size)
    # links.txt.bak и прочие links.txt* в корне — тоже (их пишет sud/catalog.py)
    for n in os.listdir(LOCAL):
        if n.startswith("links.txt") and n != "links.txt" and not n.endswith(".part"):
            st = os.stat(os.path.join(LOCAL, n))
            snap[n] = (st.st_mtime_ns, st.st_size)
    return snap


def sync_loop(before):
    while True:
        time.sleep(SYNC_EVERY)
        try:
            now = _snapshot()
        except OSError:
            continue
        for rel, sig in now.items():
            if before.get(rel) != sig:
                try:
                    drive_put(rel, os.path.join(LOCAL, rel))
                    before[rel] = sig
                    state["synced"] += 1
                    print(f"💾 → Drive: {rel}", flush=True)
                except Exception as e:   # повторим в следующий раз
                    state["errors"] += 1
                    print(f"⚠️ не отправил {rel} на Drive: {e}", flush=True)
        for rel in [r for r in before if r not in now]:
            try:
                drive_trash(rel)
                before.pop(rel)
                print(f"🗑 → корзина Drive: {rel}", flush=True)
            except Exception as e:
                state["errors"] += 1
                print(f"⚠️ не удалил {rel} на Drive: {e}", flush=True)


# ---------- информатор для пульта ----------

class _Prog(BaseHTTPRequestHandler):
    def do_GET(self):
        tok = os.environ.get("SUD_PROG_TOKEN", "")
        if not tok or self.path.rstrip("/") != f"/{tok}/status":
            self.send_error(404)
            return
        out = dict(state)
        try:   # лог Fooocus пополняется при генерации → «сколько секунд назад что-то делал» (для сторожа простоя)
            out["log_ago"] = round(time.time() - os.path.getmtime("/content/fooocus.log"))
        except OSError:
            out["log_ago"] = None
        body = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def _watch_ready(port):
    """Этап ready — когда Fooocus ответил на своём порту."""
    while True:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=5).read(1)
            if state["stage"] != "ready":
                stage("ready", "Fooocus запущен")
        except Exception:
            if state["stage"] == "ready":
                stage("restarting", "Fooocus не отвечает (перезапуск?)")
        time.sleep(5)


# ---------- то, что в Colab есть «из коробки» ----------

def _ensure_system():
    """Утилиты, на которые рассчитан код Colab (ss, pgrep, ssh, zstd), и huggingface_hub для моделей."""
    import shutil
    import subprocess
    need = {"ss": "iproute2", "pgrep": "procps", "ssh": "openssh-client", "zstd": "zstd"}
    missing = sorted({pkg for cmd, pkg in need.items() if not shutil.which(cmd)})
    if missing:
        stage("tools", "ставлю " + " ".join(missing))
        subprocess.run("apt-get -qq update > /dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get -qq install -y "
                       + " ".join(missing) + " > /dev/null 2>&1", shell=True, check=True)
    try:
        import huggingface_hub  # noqa: F401
    except ImportError:
        stage("tools", "ставлю huggingface_hub")
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check",
                        "huggingface_hub"], check=True)


# ---------- секреты Colab → env ----------

def _secrets_from_env():
    raw = os.environ.get("VPS_SSH_KEY_B64")
    if raw and not os.environ.get("VPS_SSH_KEY"):
        os.environ["VPS_SSH_KEY"] = base64.b64decode(raw).decode()
    hf = os.environ.get("HF_TOKEN")
    if hf:
        os.makedirs("/root/.cache/huggingface", exist_ok=True)
        with open("/root/.cache/huggingface/token", "w") as f:
            f.write(hf)
        os.chmod("/root/.cache/huggingface/token", 0o600)
    from sud.llm import KEY_FILE as OR_FILE
    from sud.translate import KEY_FILE as DEEPL_FILE
    for name, path in (("DEEPL_API_KEY", DEEPL_FILE), ("OPENROUTER_API_KEY", OR_FILE)):
        if os.environ.get(name):
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w") as f:
                f.write(os.environ[name].strip())
            os.chmod(path, 0o600)


def main(vps_host="128.140.12.50", port=7865):
    threading.Thread(target=lambda: ThreadingHTTPServer(("0.0.0.0", PROG_PORT), _Prog).serve_forever(),
                     daemon=True).start()
    try:
        if not (COURIER and TOKEN):
            raise RuntimeError("нет SUD_COURIER / SUD_DRIVE_TOKEN — под запущен не из пульта")
        os.makedirs("/content", exist_ok=True)   # пути Colab (скрипты запуска, лог, venv)
        _ensure_system()
        _secrets_from_env()
        pull()
        threading.Thread(target=sync_loop, args=(_snapshot(),), daemon=True).start()

        from sud import colab
        stage("models", "модели с HuggingFace")
        import sud.models
        sud.models.sync(FOOOCUS_DIR, hf_token=os.environ.get("HF_TOKEN"))
        stage("tunnel", "туннель на VPS → colab.period.pp.ua")
        colab.tunnel(vps_host, port=port)
        threading.Thread(target=_watch_ready, args=(port,), daemon=True).start()
        stage("venv", "окружение Python + запуск Fooocus")
        return colab.launch(port)
    except Exception as e:
        stage("error", f"{type(e).__name__}: {e}")
        raise


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        # не выходим сразу: пусть пульт увидит этап error, а под выключит сторож
        import traceback
        traceback.print_exc()
        while True:
            time.sleep(3600)
