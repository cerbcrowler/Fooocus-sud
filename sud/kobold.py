"""Режим KoboldCpp в Colab-блокноте: LLM-сервер для SillyTavern на VPS.

Ячейка «🚀 Запуск» при ПРОЕКТ = "KoboldCpp" вызывает run_all() отсюда.
Общее с Fooocus (секреты, sshd для входа по SSH, туннель на VPS) берём из sud/colab.py.

Модели GGUF — только с HuggingFace на локальный диск Colab (/content/llm):
с Drive большие файлы читаются медленно и нестабильно.
"""

import json
import os
import re
import shutil
import subprocess
import time
import urllib.request

from sud import colab as sc
from sud.logfmt import DIM, RESET

KOBOLD_DIR = "/content/koboldcpp"
KOBOLD_BIN = f"{KOBOLD_DIR}/koboldcpp-linux-x64"   # сборка с CUDA 12
RELEASE_API = "https://api.github.com/repos/LostRuins/koboldcpp/releases/latest"
ASSET = "koboldcpp-linux-x64"
MODELS_DIR = "/content/llm"
RUN_SCRIPT = "/content/run_kobold.sh"
KOBOLD_LOG = "/content/kobold.log"
PORT = 5001
DEFAULT_QUANT = "Q4_K_M"


def _rule():
    return f"{DIM}━━━━━━━━━━━━━━  KoboldCpp  ━━━━━━━━━━━━━━{RESET}"


# ---------- бинарник KoboldCpp ----------

def ensure_binary():
    """Готовый бинарник linux x64 (CUDA 12) с GitHub releases LostRuins/koboldcpp."""
    if os.path.exists(KOBOLD_BIN) and os.path.getsize(KOBOLD_BIN) > 100 * 2**20:
        ver = open(f"{KOBOLD_DIR}/VERSION").read().strip() if os.path.exists(f"{KOBOLD_DIR}/VERSION") else "?"
        print(f"✅ KoboldCpp уже скачан ({ver})", flush=True)
        return KOBOLD_BIN
    os.makedirs(KOBOLD_DIR, exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(RELEASE_API, headers={"User-Agent": "colab"}),
                                timeout=30) as r:
        rel = json.load(r)
    asset = next((a for a in rel["assets"] if a["name"] == ASSET), None)
    if not asset:
        raise RuntimeError(f"❌ В релизе {rel.get('tag_name')} нет файла {ASSET}")
    print(f"⏳ Качаю KoboldCpp {rel['tag_name']} ({asset['size'] / 2**20:.0f} МБ)…", flush=True)
    t = time.time()
    sc.sh(f"curl -fsSL --retry 3 -o '{KOBOLD_BIN}.part' '{asset['browser_download_url']}'", check=True)
    os.replace(f"{KOBOLD_BIN}.part", KOBOLD_BIN)
    os.chmod(KOBOLD_BIN, 0o755)
    with open(f"{KOBOLD_DIR}/VERSION", "w") as f:
        f.write(rel["tag_name"])
    print(f"✅ KoboldCpp {rel['tag_name']} · {time.time() - t:.0f} с", flush=True)
    return KOBOLD_BIN


# ---------- модель с HuggingFace ----------

_SPLIT = re.compile(r"-(\d{5})-of-(\d{5})\.gguf$", re.I)


def _is_main_gguf(path):
    name = os.path.basename(path).lower()
    return name.endswith(".gguf") and not name.startswith(("mmproj", "mtp-")) and "/mtp/" not in path.lower()


def parse_spec(spec):
    """Что можно вписать в МОДЕЛЬ:
      • ссылку на файл: https://huggingface.co/<репо>/resolve/main/<файл>.gguf (или /blob/)
      • репо и квант:   unsloth/gemma-4-26B-A4B-it-GGUF:Q4_K_M
      • только репо:    unsloth/gemma-4-26B-A4B-it-GGUF  (квант Q4_K_M по умолчанию)
    Возвращает (repo, file_or_None, quant_or_None)."""
    spec = spec.strip()
    m = re.match(r"https?://(?:www\.)?huggingface\.co/([^/]+/[^/]+)/(?:resolve|blob)/[^/]+/(.+?)(?:\?.*)?$", spec)
    if m:
        return m.group(1), urllib.request.unquote(m.group(2)), None
    m = re.match(r"https?://(?:www\.)?huggingface\.co/([^/]+/[^/?#]+)", spec)
    if m:
        spec = m.group(1)
    repo, _, quant = spec.partition(":")
    if repo.count("/") != 1:
        raise ValueError(f"❌ Не понял модель «{spec}»: нужно «автор/репо:квант» или ссылка на .gguf")
    return repo, None, (quant.strip() or None)


def pick_files(repo, file=None, quant=None, token=None):
    """Список файлов для скачивания (части split-модели — все) + размер в байтах."""
    from huggingface_hub import HfApi
    info = HfApi().model_info(repo, files_metadata=True, token=token)
    sizes = {s.rfilename: (s.size or 0) for s in info.siblings}
    ggufs = [p for p in sizes if _is_main_gguf(p)]
    if file:
        chosen = [file]
    else:
        q = (quant or DEFAULT_QUANT)
        pat = re.compile(rf"(?<![A-Za-z0-9]){re.escape(q)}(?![A-Za-z0-9])", re.I)
        chosen = [p for p in ggufs if pat.search(os.path.basename(p))]
        if not chosen and not quant and len(ggufs) == 1:
            chosen = ggufs
        if not chosen:
            names = sorted({_SPLIT.sub(".gguf", os.path.basename(p)) for p in ggufs})
            raise RuntimeError(f"❌ В {repo} нет файла с квантом {q}. Есть:\n  " + "\n  ".join(names))
        # несколько разных файлов одного кванта (например, UD-Q4_K_M и Q4_K_M) — берём первый по имени
        bases = sorted({_SPLIT.sub("", p) for p in chosen})
        chosen = [p for p in chosen if _SPLIT.sub("", p) == bases[0]]
    m = _SPLIT.search(chosen[0])
    if m:  # split-модель: нужны все части, KoboldCpp грузит первую
        base = _SPLIT.sub("", chosen[0])
        chosen = sorted(p for p in ggufs if _SPLIT.sub("", p) == base)
    return chosen, sum(sizes.get(p, 0) for p in chosen)


def _gpu_mem_mb():
    r = subprocess.run("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits",
                       shell=True, text=True, capture_output=True)
    try:
        name, mb = r.stdout.strip().splitlines()[0].rsplit(",", 1)
        return name.strip(), int(mb)
    except Exception:
        return None, 0


def download_model(spec, token=None):
    repo, file, quant = parse_spec(spec)
    files, total = pick_files(repo, file, quant, token)
    gb = total / 2**30
    print(f"🧠 {repo}\n   {', '.join(os.path.basename(f) for f in files)} · {gb:.1f} ГБ", flush=True)
    gpu, vram = _gpu_mem_mb()
    if gpu:
        free = vram / 1024 - gb
        hint = ("✅ влезет целиком, ещё останется под контекст" if free > 2 else
                "⚠️ впритык: контекст придётся урезать или часть слоёв уйдёт на CPU" if free > 0 else
                "⚠️ целиком не влезет: часть слоёв будет на CPU (медленнее)")
        print(f"   {gpu} · {vram / 1024:.0f} ГБ → {hint}", flush=True)

    local = os.path.join(MODELS_DIR, repo.replace("/", "__"))
    os.makedirs(local, exist_ok=True)
    need = sum(1 for f in files if not os.path.exists(os.path.join(local, f)))
    if need:
        free_disk = shutil.disk_usage("/content").free
        if free_disk < total * 1.05:
            raise RuntimeError(f"❌ На диске Colab {free_disk / 2**30:.0f} ГБ свободно, а модель {gb:.1f} ГБ")
        from huggingface_hub import hf_hub_download
        t = time.time()
        for f in files:
            hf_hub_download(repo, f, local_dir=local, token=token)
        dt = time.time() - t
        print(f"✅ Скачано за {dt:.0f} с ({total / 2**20 / max(dt, 1):.0f} МБ/с)", flush=True)
    else:
        print("✅ Модель уже на диске Colab", flush=True)
    return os.path.join(local, files[0])


# ---------- запуск ----------

def _running():
    return subprocess.run(f"pgrep -f '[k]oboldcpp-linux-x64.*--port {PORT}'", shell=True,
                          capture_output=True).returncode == 0


def _api_ok():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/v1/model", timeout=3) as r:
            return json.load(r).get("result")
    except Exception:
        return None


def write_run_script(model, context, gpu_layers, extra_args=""):
    import shlex
    args = [KOBOLD_BIN, "--model", model, "--contextsize", str(context), "--gpulayers", str(gpu_layers),
            "--usecuda", "--host", "127.0.0.1", "--port", str(PORT), "--skiplauncher", "--quiet"]
    cmd = " ".join(shlex.quote(a) for a in args) + (f" {extra_args}" if extra_args.strip() else "")
    with open(RUN_SCRIPT, "w") as f:
        f.write(f"#!/bin/bash\n# Сгенерировано sud/kobold.py. Лог: {KOBOLD_LOG}\nexec {cmd}\n")
    os.chmod(RUN_SCRIPT, 0o755)


def _follow(wait_new=90):
    """Показывать лог KoboldCpp в ячейке, пока он работает (перезапуск по SSH тоже подхватит).
    Пока ячейка занята, Colab не считает среду бездействующей."""
    pos, idle_since, announced = 0, time.time(), False
    while True:
        try:
            size = os.path.getsize(KOBOLD_LOG)
            if size < pos:
                pos = 0
                print(f"\n{_rule()}\n🔄 KoboldCpp перезапущен", flush=True)
                announced = False
            if size > pos:
                with open(KOBOLD_LOG, encoding="utf-8", errors="replace") as f:
                    f.seek(pos)
                    chunk = f.read()
                    pos = f.tell()
                print(chunk, end="", flush=True)
        except FileNotFoundError:
            pass
        if _running():
            idle_since = time.time()
            if not announced and _api_ok():
                announced = True
                print(f"\n{_rule()}\n✅ KoboldCpp готов: модель {_api_ok()}\n"
                      f"   В SillyTavern на VPS: API KoboldCpp → http://172.19.0.1:{PORT}"
                      f"  (OpenAI-совместимый: http://172.19.0.1:{PORT}/v1)\n", flush=True)
        elif time.time() - idle_since > wait_new:
            print(f"\n⏹ KoboldCpp не работает уже {wait_new} с — ячейка завершается.", flush=True)
            return
        time.sleep(1)


def launch(model, context, gpu_layers, extra_args=""):
    write_run_script(model, context, gpu_layers, extra_args)
    if _running():
        print("ℹ️ KoboldCpp уже запущен — подключаюсь к его логу (чтобы сменить модель: ⏹ и ▶ заново).",
              flush=True)
    else:
        print(f"{_rule()}\n▶️ Запуск KoboldCpp  {DIM}(лог: {KOBOLD_LOG}){RESET}", flush=True)
        subprocess.Popen(f"nohup bash {RUN_SCRIPT} > {KOBOLD_LOG} 2>&1 &", shell=True)
        time.sleep(2)
    try:
        _follow()
    except KeyboardInterrupt:
        print("\n⏹ Останавливаю KoboldCpp...", flush=True)
        sc.sh(f"pkill -f '[k]oboldcpp-linux-x64.*--port {PORT}'")


def run_all(vps_host, vps_user="root", vps_bind=f"172.19.0.1:{PORT}", model="", context=16384,
            gpu_layers=-1, extra_args=""):
    """Одна кнопка: секреты → туннель (+ вход по SSH) → KoboldCpp → модель с HF → запуск."""
    if not model.strip():
        raise ValueError("❌ Впиши МОДЕЛЬ: например unsloth/gemma-4-26B-A4B-it-GGUF:Q4_K_M")
    sc.ask_early()
    if subprocess.run("pgrep -f '[l]aunch.py --port'", shell=True, capture_output=True).returncode == 0:
        print("⚠️ В этой среде уже работает Fooocus — вдвоём на одной видеокарте тесно. "
              "Лучше: Среда выполнения → Отключиться и удалить, потом ▶ заново.", flush=True)

    print(f"\n{_rule()}\n🔐 Туннель на VPS ({vps_bind})", flush=True)
    sc.tunnel(vps_host, vps_user, vps_bind, PORT, ok_marker="KOBOLD: OK", write_auth=False)

    print(f"\n{_rule()}\n📦 KoboldCpp и модель", flush=True)
    ensure_binary()
    token = sc._secret("HF_TOKEN")
    print(f"✅ HF-токен: {token[:7]}..." if token else "⚠️ HF-токена нет: приватные модели не скачаются",
          flush=True)
    path = download_model(model, token)
    launch(path, int(context), int(gpu_layers), extra_args)
