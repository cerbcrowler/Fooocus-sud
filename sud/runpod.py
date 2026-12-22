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
PULL = ("links.txt", "settings/", "wildcards/")                       # что берём с Drive по файлу
BUNDLES = ("models/embeddings", "models/loras", "settings/lora_previews")  # одним архивом (у loras — без .safetensors)
OPTIONAL = ("settings/lora_previews",)   # 📚 картинки каталога LoRA (Мегабот) — может ещё не быть, это не ошибка
LAZY = "models/loras"                                                 # .safetensors отсюда — пустышки, качаются по требованию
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


def drive_get(rel, dest, wait=1800):
    """Файл через курьер. Крупное (окружение, LoRA) Мегабот кладёт на полку R2: пока кладёт — 202 «подожди»,
    потом переадресация на одноразовую ссылку Cloudflare (urllib идёт по ней сам)."""
    q = urllib.parse.urlencode({"path": rel})
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    deadline = time.time() + wait
    while True:
        with _req("GET", f"file?{q}", timeout=120) as r:
            if r.status == 202:
                if time.time() > deadline:
                    raise TimeoutError(f"Мегабот так и не выложил {rel} на полку")
                time.sleep(5)
                continue
            with open(tmp, "wb") as f:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    f.write(chunk)
        break
    os.replace(tmp, dest)


def drive_bundle(sub, dest_dir):
    """Папка одним tar-архивом от Мегабота → распаковать в dest_dir. → число файлов."""
    import tarfile
    q = urllib.parse.urlencode({"path": sub})
    tmp = "/tmp/bundle.tar"
    deadline, tries = time.time() + 900, 0
    while True:
        # 202 = Мегабот ещё собирает архив → переспросить. Сеть RunPod молча рвёт молчащие соединения (~1 мин),
        # поэтому никаких долгих ожиданий ответа: таймаут 120 с и повтор (17.12 под висел 15 мин)
        try:
            with _req("GET", f"bundle?{q}", timeout=120) as r:
                if r.status == 202:
                    if time.time() > deadline:
                        raise TimeoutError("Мегабот так и не собрал архив")
                    time.sleep(5)
                    continue
                with open(tmp, "wb") as f:
                    while True:
                        chunk = r.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
            break
        except (OSError, urllib.error.URLError) as e:
            tries += 1
            if tries >= 3 or isinstance(e, urllib.error.HTTPError):
                raise
            print(f"⚠️ архив {sub}: {e} — повтор", flush=True)
    os.makedirs(dest_dir, exist_ok=True)
    with tarfile.open(tmp) as t:
        names = [m for m in t.getmembers() if m.isfile() and not m.name.startswith(("/", "..")) and "/../" not in m.name]
        t.extractall(dest_dir, members=names)
    os.remove(tmp)
    return len(names)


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
            files += [f for f in drive_tree(sub.rstrip("/")) if not any(f["path"].startswith(b + "/") for b in BUNDLES)]
        else:
            files.append({"path": sub})
    os.makedirs(LOCAL, exist_ok=True)

    def one(f):
        drive_get(f["path"], os.path.join(LOCAL, f["path"]))
        return f.get("size") or 0

    with ThreadPoolExecutor(16) as ex:
        total = sum(ex.map(one, files))
    stage("drive", f"с Drive: {len(files)} файлов, {total / 2**20:.0f} МБ за {time.time() - t:.0f} с")
    for sub in BUNDLES:
        t = time.time()
        try:
            n = drive_bundle(sub, os.path.join(LOCAL, sub))
        except Exception as e:   # архив не вышел — по одному файлу (медленно, но надёжно)
            if sub in OPTIONAL:
                print(f"ℹ️ {sub}: нет архива ({e}) — пропускаю", flush=True)
                continue
            print(f"⚠️ архив {sub} не получился ({e}) — беру по одному файлу", flush=True)
            fs = drive_tree(sub)
            with ThreadPoolExecutor(16) as ex:
                list(ex.map(one, fs))
            n = len(fs)
        stage("drive", f"{sub}: {n} файлов архивом за {time.time() - t:.0f} с")
    lazy_placeholders()


def lazy_placeholders():
    """LoRA с Drive: пустышки (0 байт) с теми же именами и папками + реестр для sud/lazy.py."""
    from sud import lazy
    files = [f for f in drive_tree(LAZY) if f["path"].endswith(".safetensors") and f.get("size")]
    reg = {}
    for f in files:
        full = os.path.join(LOCAL, f["path"])
        os.makedirs(os.path.dirname(full), exist_ok=True)
        if not os.path.exists(full):
            open(full, "wb").close()
        reg[os.path.realpath(full)] = {"rel": f["path"], "size": f["size"]}
    with open(lazy.REGISTRY, "w", encoding="utf-8") as fh:
        json.dump(reg, fh, ensure_ascii=False)
    gb = sum(f["size"] for f in files) / 2**30
    stage("drive", f"LoRA: {len(files)} шт ({gb:.0f} ГБ) — скачаются при первой генерации с ними")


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


def _take_pulled(before):
    """Файлы, которые Fooocus сам взял с Drive (🔄 во вкладке LoRA, sud/lazy.refresh) — уже совпадают с Drive."""
    from sud import lazy
    try:
        with open(lazy.PULLED, encoding="utf-8") as f:
            data = json.load(f)
        os.remove(lazy.PULLED)
    except (OSError, ValueError):
        return
    for rel, sig in data.items():
        before[rel] = tuple(sig)


def sync_loop(before):
    while True:
        time.sleep(SYNC_EVERY)
        _take_pulled(before)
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
        _retry("apt-get -qq update; DEBIAN_FRONTEND=noninteractive apt-get -qq install -y " + " ".join(missing),
               "утилиты " + " ".join(missing))
    try:
        import huggingface_hub  # noqa: F401
    except ImportError:
        stage("tools", "ставлю huggingface_hub")
        _retry(f"{sys.executable} -m pip install -q --disable-pip-version-check --retries 8 --timeout 60 huggingface_hub",
               "huggingface_hub")


def _retry(cmd, what, waits=(10, 30, 60)):
    """Команда установки с повторами: сеть дата-центра RunPod до PyPI/apt иногда сбоит (22.12: pip упал в IS с кодом 2).
    Не вышло и после повторов — ошибка с хвостом вывода (его увидишь в Telegram), а не голое «exit status 2»."""
    import subprocess
    for i, wait in enumerate((*waits, None)):
        r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
        if r.returncode == 0:
            return
        tail = " | ".join(x.strip() for x in (r.stderr or r.stdout or "").strip().splitlines()[-3:] if x.strip())[:300]
        if wait is None:
            raise RuntimeError(f"не поставилось ({what}) после {i + 1} попыток: {tail or 'код ' + str(r.returncode)}")
        stage("tools", f"{what}: сбой (попытка {i + 1}), повторю через {wait} с")
        print(f"⚠️ {what}: код {r.returncode}: {tail}", flush=True)
        time.sleep(wait)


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


def restore_venv():
    """Готовое окружение Python из Colab (Drive: cache/venv-fooocus-<код>.tar.zst) — вместо сборки с нуля.
    Пути на поде как в Colab (/content/venv-fooocus), поэтому архив подходит как есть. Нет архива — соберётся."""
    from sud import colab
    py = f"{colab.VENV}/bin/python"
    if os.path.exists(py):
        return
    name = f"venv-fooocus-{colab._venv_cache_key()}.tar.zst"
    rel = f"cache/{name}"
    stage("venv", f"беру готовое окружение с Drive ({name})")
    t = time.time()
    tmp = "/workspace/venv.tar.zst"
    try:
        drive_get(rel, tmp)
    except urllib.error.HTTPError as e:
        stage("venv", f"готового окружения на Drive нет ({e.code}) — соберу с нуля")
        return
    mb = os.path.getsize(tmp) / 2**20
    ok = colab._restore_venv(tmp) and colab._venv_healthy(py)
    os.remove(tmp)
    stage("venv", f"окружение с Drive: {mb:.0f} МБ за {time.time() - t:.0f} с" if ok
          else "архив окружения не завёлся — соберу с нуля")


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
        restore_venv()
        stage("launch", "запуск Fooocus")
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
