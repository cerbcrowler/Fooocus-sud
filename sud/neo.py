"""Forge Neo + Krea 2 на поде RunPod (третья «прихожая» рядом с sud/colab.py и sud/runpod.py). Ветка neo.

Под создаёт пульт Мегабота (модуль «🎮 RunPod», тип пресета neo). Переменные окружения:

    SUD_PROG_TOKEN    секретный путь информатора: GET :7866/<токен>/status | /log | /gpu
    VPS_SSH_KEY_B64   ключ туннеля на VPS (урезанный: только туннель, без шелла)
    CIVITAI_TOKEN     ключ civitai: им же качается стартовый Lustify (без ключа стартуем с оригинальной Krea 2)
    HF_TOKEN          ключ HF (чтение): вкладка лор читает им закрытый репо sudden, поэтому Neo его видит
    SUD_MODEL         модель вместо стартовой (ссылка HF на .safetensors) — необязательно

Google Drive здесь НЕ используется: ни LoRA, ни настройки (это проба «как есть»).
Neo слушает только 127.0.0.1 → туннель → colab.period.pp.ua (вход по паролю стоит на VPS).

Запуск (команда пода): python3 -m sud.neo
"""

import ast
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from sud import colab, runpod

NEO_REPO = "https://github.com/Haoming02/sd-webui-forge-classic"
NEO_SHA = "8b582a826d7e8e8f44b668c76305222a9268abf8"   # на ней проверены /sud и «Мои коллекции» (тренажёр стоит на ней же); менять вместе
NEO = "/workspace/neo"
VENV = f"{NEO}/venv"
LOG = "/content/neo.log"
UV = "/usr/local/bin"
PORT = 7865
PRESET = "Krea-2-Turbo"   # имя встроенного пресета Neo (presets/builtin.json)

HF = "Comfy-Org/Krea-2"
VAE = (HF, "vae/qwen_image_vae.safetensors")   # штатный: лежит рядом про запас и для сравнения
# Основной VAE — «HDR · сочнее» с civitai 2718533, BF16 (решение sudden 27.12)
HDR_VAE = ("https://civitai.red/api/download/models/3054865", "qwen_image_hdr_vae-BF16.safetensors",
           "d51d07f00746cc50c487144703fdc75973b79b3dca16b8be530fe11833dbbc45")
# Стартовая модель — Lustify с civitai (решение sudden 27.12). Поля как у «Моих коллекций»: файл ложится к ним же, и они его узнают.
START = {"model": 573152, "version": 3112728, "file_id": 2996235, "file": "lustify-v10-krea-turbo-int8_convrot.safetensors",
         "title": "LUSTIFY! [NSFW checkpoint]", "vname": "v10 (Krea 2)", "words": [],
         "img": {"url": "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/11d3d190-d034-47fd-b9c5-723e0d8f16d9/width=450/136295809.jpeg", "adult": False}}
START_SHA = "0505412ed2ac568286c4bf43f8ace93f9f5a6dd7a607f47f1912a68767e6900d"
MODEL = (HF, "diffusion_models/krea2_turbo_int8_convrot.safetensors")   # запасная: civitai не отдал Lustify
# Энкодер — штатный (решение sudden 27.12). Heretic докачает /sud, если его выбрать.
ENCODER = (HF, "text_encoders/qwen3vl_4b_int8_convrot.safetensors")

# Вкладка civitai: поиск и скачивание LoRA/чекпоинтов в работающий Neo. Чужой код → версия закреплена.
CIVITAI_REPO, CIVITAI_SHA = "https://github.com/eduardoabreu81/sd-civitai-browser-neo", "9c2b430190bd9aad368dcd7c6d9573efd1421262"
CIVITAI_DIR = f"{NEO}/extensions/sd-civitai-browser-neo"

state = runpod.state
stage = runpod.stage
active = {"at": time.time()}   # когда последний раз рисовали — для сторожа простоя


def run(cmd, what, env=None):
    """Команда установки: вывод в лог, при ошибке — хвост в сообщение (его увидишь в Telegram)."""
    with open(LOG, "ab") as f:
        f.write(f"\n$ {what}\n".encode())
        f.flush()
        rc = subprocess.run(cmd, shell=True, stdout=f, stderr=subprocess.STDOUT, env={**os.environ, **(env or {})}).returncode
    if rc:
        raise RuntimeError(f"{what}: код {rc}: {' | '.join(tail(3))[:300]}")


def tail(n):
    try:
        with open(LOG, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 200_000))
            text = f.read().decode("utf-8", "replace")
    except OSError:
        return []
    text = re.sub(r"\x1b\[[0-9;]*m", "", text)
    return [x.rstrip() for x in re.split(r"[\r\n]+", text) if x.strip()][-n:]


# ---------- установка ----------

def pick_torch(smi):
    """Сборка PyTorch под драйвер машины. 24.12 на A40: с cu126 модуль comfy-kitchen не видит карту и int8 рисует
    24 с, с cu130 — 7,4 с (1024x1024, 8 шагов). Драйвер старее CUDA 13 — остаётся cu126 (медленно, но работает)."""
    m = re.search(r"CUDA Version:\s*(\d+)", smi)
    cu = "cu130" if m and int(m.group(1)) >= 13 else "cu126"
    return cu, f"torch==2.14.1+{cu} torchvision==0.29.1+{cu}", f"https://download.pytorch.org/whl/{cu}"


def install():
    t = time.time()
    runpod._retry("apt-get -qq update; DEBIAN_FRONTEND=noninteractive apt-get -qq install -y --no-install-recommends "
                  "curl build-essential ffmpeg libgl1 libglib2.0-0 libgomp1", "библиотеки")
    runpod._retry(f"curl -LsSf https://astral.sh/uv/install.sh | UV_UNMANAGED_INSTALL={UV} sh", "uv")
    if not os.path.exists(NEO):
        runpod._retry(f"rm -rf {NEO} && git init -q {NEO} && git -C {NEO} fetch -q --depth 1 {NEO_REPO} {NEO_SHA} && git -C {NEO} checkout -q FETCH_HEAD", "Forge Neo")
    smi = subprocess.run("nvidia-smi", shell=True, capture_output=True, text=True).stdout
    cu, spec, index = pick_torch(smi)
    state["torch"] = cu
    env = {"UV_LINK_MODE": "copy", "UV_HTTP_TIMEOUT": "120"}
    run(f"{UV}/uv venv {VENV} --python 3.13 --seed --allow-existing", "Python 3.13", env)
    run(f"{UV}/uv pip install --python {VENV}/bin/python {spec} --index-url {index}", f"PyTorch {cu}", env)
    state["install_s"] = round(time.time() - t)
    print(f"🧰 Neo и PyTorch {cu} поставлены за {state['install_s']} с", flush=True)


# ---------- модели ----------

def parse_model(url):
    """https://huggingface.co/<кто>/<репо>/(blob|resolve)/main/<путь> → (репо, путь)."""
    m = re.match(r"^https://huggingface\.co/([^/]+/[^/]+)/(?:blob|resolve)/main/([^?#]+\.(?:safetensors|gguf))(?:[?#].*)?$", url)
    if not m:
        raise ValueError("ссылка на модель должна быть вида https://huggingface.co/…/resolve/main/….safetensors")
    return m.group(1), urllib.parse.unquote(m.group(2))


def fetch(repo, path, folder, revision=None):
    from huggingface_hub import hf_hub_download
    dest = f"{NEO_MODELS}/{folder}/{os.path.basename(path)}"
    if not os.path.exists(dest):
        got = hf_hub_download(repo, path, revision=revision, local_dir="/workspace/dl",
                              token=False if revision else None)   # свои модели открытые: отозванный HF_TOKEN не должен сорвать старт
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        os.replace(got, dest)
    return dest


NEO_MODELS = "/workspace/models"   # отдельно от Neo: качаем, пока он ещё клонируется


def civitai_get(url, dest, want, slow=15, grace=90):
    """Файл с civitai со сверкой. Медленнее slow МБ/с после grace секунд — бросаем: под тикает, запасной с HF быстрее."""
    if not os.environ.get("CIVITAI_TOKEN"):
        raise RuntimeError("нет ключа civitai")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = os.path.join(os.path.dirname(dest), ".start.part")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (sudden)"})
    req.add_unredirected_header("Authorization", "Bearer " + os.environ["CIVITAI_TOKEN"])   # хранилищу ключ не отдаём
    sha, t, got = hashlib.sha256(), time.time(), 0
    try:
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as w:
            while chunk := r.read(1 << 22):
                w.write(chunk)
                sha.update(chunk)
                got += len(chunk)
                spent = time.time() - t
                if spent > grace and got / spent < slow * 1e6:
                    raise RuntimeError(f"слишком медленно, {got / spent / 1e6:.0f} МБ/с")
        if sha.hexdigest() != want:
            raise RuntimeError("файл пришёл не тот или битый")
        os.replace(tmp, dest)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def fetch_vae():
    """HDR с civitai; не отдали — стартуем со штатным, /sud докачает HDR, если его выбрать."""
    url, name, want = HDR_VAE
    dest = f"{NEO_MODELS}/VAE/{name}"
    for n in (1, 2):
        try:
            if not os.path.exists(dest):
                civitai_get(url, dest, want, slow=2, grace=30)
            return dest
        except Exception as e:
            print(f"⚠️ VAE HDR не скачался ({n}): {type(e).__name__}: {str(e)[:200]}", flush=True)
            if isinstance(e, RuntimeError):
                break
    return None


def fetch_start():
    """Стартовый чекпоинт с civitai."""
    d = f"{NEO_MODELS}/Stable-diffusion/civitai"
    dest = f"{d}/{START['file']}"
    stem = os.path.splitext(dest)[0]
    if os.path.exists(dest):
        return dest
    civitai_get(f"https://civitai.red/api/download/models/{START['version']}?fileId={START['file_id']}", dest, START_SHA)
    with open(stem + ".json", "w", encoding="utf-8") as f:
        json.dump({"activation text": "", "description": START["title"], "sud": START}, f, ensure_ascii=False)
    try:
        pic = urllib.request.Request(START["img"]["url"], headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(pic, timeout=15) as r:
            body = r.read()
        with open(stem + ".preview.jpg", "wb") as f:
            f.write(body)
    except OSError:
        pass   # без картинки обойдёмся
    return dest


def fetch_model(url):
    if url:
        return fetch(*parse_model(url), "Stable-diffusion")
    for n in (1, 2):
        try:
            return fetch_start()
        except Exception as e:
            print(f"⚠️ Lustify не скачался ({n}): {type(e).__name__}: {str(e)[:200]}", flush=True)
            if isinstance(e, RuntimeError):   # нет ключа, медленно, не тот файл — повтор не поможет
                break
    print("↪️ стартуем с оригинальной Krea 2", flush=True)
    return fetch(*MODEL, "Stable-diffusion")


def download(url):
    t = time.time()
    with ThreadPoolExecutor(4) as ex:
        jobs = [ex.submit(fetch_model, url), ex.submit(fetch, *ENCODER, "text_encoder"), ex.submit(fetch, *VAE, "VAE"), ex.submit(fetch_vae)]
        model, encoder, stock, hdr = [j.result() for j in jobs]
    files = [model, encoder, hdr or stock]
    gb = sum(os.path.getsize(f) for f in files) / 1e9
    state["download_s"] = round(time.time() - t)
    print(f"⬇️ модели: {gb:.1f} ГБ за {state['download_s']} с", flush=True)
    return files


def _progress(done):
    while not done.wait(5):
        used = subprocess.run("du -s -B1 /workspace/dl /workspace/models 2>/dev/null | awk '{s+=$1} END {print s+0}'",
                              shell=True, capture_output=True, text=True).stdout.strip()
        state["message"] = f"ставлю Neo, скачано {float(used or 0) / 1e9:.1f} ГБ"


# ---------- настройки и запуск ----------

def install_theme():
    """Наша тема Gruvbox и иконки = расширение Neo. Не поставилась — рисуем в родном виде, запуск не срываем."""
    try:
        shutil.copytree(os.path.join(os.path.dirname(os.path.abspath(__file__)), "neo_theme"),
                        f"{NEO}/extensions/sudden-theme", dirs_exist_ok=True)
        print("🎨 тема Gruvbox подключена", flush=True)
    except OSError as e:
        print(f"⚠️ тема не подключилась: {e}", flush=True)


def install_collections():
    """«Мои коллекции»: личные коллекции civitai прямо в Neo. Источник — тренажёр (sandbox-setup/neo-demo), сюда копия."""
    try:
        shutil.copytree(os.path.join(os.path.dirname(os.path.abspath(__file__)), "neo_collections"),
                        f"{NEO}/extensions/sudden-collections", dirs_exist_ok=True)
        print("📁 вкладка «Мои коллекции» подключена", flush=True)
    except OSError as e:
        print(f"⚠️ «Мои коллекции» не подключились: {e}", flush=True)


def install_studio():
    """Свой интерфейс /sud поверх Neo: colab.period.pp.ua/sud/. Источник — тренажёр (sandbox-setup/neo-demo), сюда копия."""
    try:
        shutil.copytree(os.path.join(os.path.dirname(os.path.abspath(__file__)), "neo_studio"),
                        f"{NEO}/extensions/sudden-studio", dirs_exist_ok=True)
        print("🖌 интерфейс /sud подключён", flush=True)
    except OSError as e:
        print(f"⚠️ /sud не подключился: {e}", flush=True)


def install_civitai():
    """Браузер civitai. Не поставился — рисуем без него, запуск не срываем."""
    try:
        run(f"git clone -q {CIVITAI_REPO} {CIVITAI_DIR} && git -C {CIVITAI_DIR} checkout -q {CIVITAI_SHA}", "браузер civitai")
        # aria2 открывает порт с паролем из исходников и не проверяет сертификаты: вместо программы — пустышка (+ use_aria2: false)
        shutil.rmtree(f"{CIVITAI_DIR}/aria2", ignore_errors=True)
        os.makedirs(f"{CIVITAI_DIR}/aria2/lin")
        open(f"{CIVITAI_DIR}/aria2/lin/aria2", "w").close()
        run(f"{UV}/uv pip install --python {VENV}/bin/python send2trash ZipUnicode beautifulsoup4 packaging pysocks",
            "библиотеки браузера civitai", {"UV_LINK_MODE": "copy"})
        os.makedirs(f"{CIVITAI_DIR}/config_states", exist_ok=True)
        with open(f"{CIVITAI_DIR}/config_states/civitai_browser_defaults.json", "w", encoding="utf-8") as f:
            json.dump({"content_type": ["LORA", "Checkpoint"], "base_model": ["Krea 2", "Krea 2 Turbo"],
                       "time_period": "All Time", "sort_by": "Most Downloaded", "exact_search": False}, f, indent=1)
        print("🧩 браузер civitai подключён", flush=True)
    except Exception as e:
        shutil.rmtree(CIVITAI_DIR, ignore_errors=True)   # недоставленный или незакреплённый код не запускаем
        print(f"⚠️ браузер civitai не подключился: {type(e).__name__}: {str(e)[:200]}", flush=True)


def write_config(model, encoder, vae):
    """Чтобы при первом открытии уже были выбраны пресет Krea 2 Turbo, модель, энкодер и VAE."""
    path = f"{NEO}/config.json"
    cfg = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            cfg = json.load(f)
    # метка версии настроек: без неё Neo решает, что config.json от старой версии, и не стартует
    with open(f"{NEO}/modules/launch_utils.py", encoding="utf-8") as f:
        m = re.search(r"^\s*VERSION_UID\b[^=]*=\s*(.+?)\s*(?:#.*)?$", f.read(), re.M)
    if m:
        cfg["VERSION_UID"] = ast.literal_eval(m.group(1))
    name, modules = os.path.relpath(model, f"{NEO_MODELS}/Stable-diffusion"), sorted([encoder, vae])   # у Neo имя с подпапкой
    cfg.update(sd_model_checkpoint=name, forge_additional_modules=modules, forge_preset=PRESET,
               forge_preset_models={PRESET: {"checkpoint": name, "modules": modules}})
    cfg["use_aria2"] = False
    if os.environ.get("CIVITAI_TOKEN"):
        cfg["custom_api_key"] = os.environ["CIVITAI_TOKEN"]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=1)
    os.chmod(path, 0o600)


def serve():
    """Neo; упал или нажали перезапуск в интерфейсе — поднимаем снова (не чаще раза в 10 с)."""
    env = {**os.environ, "PATH": f"{VENV}/bin:{UV}:{os.environ['PATH']}", "VIRTUAL_ENV": VENV,
           "UV_LINK_MODE": "copy", "PYTHONUNBUFFERED": "1"}
    for k in ("VPS_SSH_KEY_B64", "VPS_SSH_KEY", "SUD_PROG_TOKEN", "CIVITAI_TOKEN"):   # чужому коду наши ключи ни к чему
        env.pop(k, None)
    cmd = [f"{VENV}/bin/python", "launch.py", "--uv", "--api", "--skip-version-check", "--port", str(PORT), "--theme", "dark",
           "--model-ref", NEO_MODELS]
    fails = 0
    while True:
        t = time.time()
        with open(LOG, "ab") as f:
            rc = subprocess.run(cmd, cwd=NEO, env=env, stdout=f, stderr=subprocess.STDOUT).returncode
        fails = fails + 1 if state["stage"] != "ready" and time.time() - t < 900 else 0
        if fails >= 2:
            raise RuntimeError(f"Neo не запускается (код {rc}): {' | '.join(tail(3))[:300]}")
        stage("restarting", f"Neo остановился (код {rc}), поднимаю снова")
        time.sleep(10)


def _get(path, timeout=5):
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}{path}", timeout=timeout) as r:
        return json.load(r)


def _downloading():
    """Качается модель из «Моих коллекций»? Тогда под не бездельничает, гасить его рано."""
    try:
        return any(j["state"] in ("run", "wait") for j in _get("/sudcol/state", 10)["jobs"])
    except Exception:
        return False


def _watch():
    """ready — когда ответил API; рисует (job_count > 0) или качает модель → отметка активности."""
    misses = 0
    while True:
        try:
            st = _get("/sdapi/v1/progress?skip_current_image=true", 20)["state"]
            misses = 0
            if state["stage"] != "ready":
                active["at"] = time.time()
                stage("ready", "Forge Neo запущен")
            if st.get("job_count") or st.get("job") or _downloading():
                active["at"] = time.time()
        except Exception:
            misses += 1
            if state["stage"] == "ready" and misses >= 6:
                stage("restarting", "Neo не отвечает")
        time.sleep(3)


class _Prog(BaseHTTPRequestHandler):
    def do_GET(self):
        tok = os.environ.get("SUD_PROG_TOKEN", "")
        what = self.path.split("?")[0].rstrip("/")
        if not tok or what not in (f"/{tok}/status", f"/{tok}/log", f"/{tok}/gpu"):
            self.send_error(404)
            return
        if what.endswith("/status"):
            body = json.dumps({**state, "log_ago": round(time.time() - active["at"])}).encode()
        elif what.endswith("/log"):
            body = "\n".join(tail(150)).encode()
        else:
            body = subprocess.run("nvidia-smi", shell=True, capture_output=True).stdout
        self.send_response(200)
        self.send_header("Content-Type", "application/json" if what.endswith("/status") else "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


def main(vps_host="128.140.12.50"):
    os.makedirs("/content", exist_ok=True)
    os.makedirs(f"{NEO_MODELS}/Lora", exist_ok=True)   # сюда — LoRA для Krea 2 (шаг 2)
    threading.Thread(target=lambda: ThreadingHTTPServer(("0.0.0.0", runpod.PROG_PORT), _Prog).serve_forever(),
                     daemon=True).start()
    done = threading.Event()
    try:
        url = os.environ.get("SUD_MODEL", "").strip()
        if url:
            parse_model(url)   # кривая ссылка — сразу ошибка, а не после установки
        runpod._ensure_system()
        runpod._secrets_from_env()
        stage("tunnel", "туннель на VPS → colab.period.pp.ua")
        colab.tunnel(vps_host, port=PORT, write_auth=False)   # рано: если установка сломается, на под можно зайти
        stage("models", "ставлю Neo и качаю модели")
        threading.Thread(target=_progress, args=(done,), daemon=True).start()
        with ThreadPoolExecutor(2) as ex:
            a, b = ex.submit(install), ex.submit(download, url)
            a.result()
            files = b.result()
        done.set()
        write_config(*files)
        install_theme()
        install_collections()
        install_studio()
        install_civitai()
        stage("launch", "первый запуск Forge Neo (доставляет библиотеки)")
        threading.Thread(target=_watch, daemon=True).start()
        serve()
    except Exception as e:
        done.set()
        stage("error", f"{type(e).__name__}: {e}")
        raise


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        import traceback   # не выходим: пульт увидит этап error и выключит под
        traceback.print_exc()
        while True:
            time.sleep(3600)
