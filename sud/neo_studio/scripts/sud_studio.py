"""/sud: свой интерфейс поверх Neo (Krea 2). Страница в web/, рисует сам Neo тем же путём, что его API txt2img.

SUD_DEMO=1 (тренажёр без видеокарты): модели и картинки понарошку, всё остальное настоящее.
"""
import base64
import contextlib
import datetime
import hashlib
import io
import os
import queue
import random
import re
import shutil
import sys
import tempfile
import threading
import time
import uuid

from fastapi import Body, FastAPI, Header
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse

from modules import script_callbacks, sd_samplers, sd_schedulers, shared

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")
OUT = os.path.join(tempfile.gettempdir(), "sud-studio")
DEMO = os.environ.get("SUD_DEMO") == "1"
ICONS = [f"{a}-{b}.png" for a in ("icon", "demo") for b in ("192", "512", "mask")]     # значки приложения
RUNS = 100                                    # и столько последних запусков
KEEP = 300                                    # столько последних картинок держим для страницы
SAME = "Use same choices"
SEED_MAX = 2**32 - 1

DEMO_MODELS = ["krea2_turbo_int8_convrot.safetensors", "lustify-v10-krea-turbo-int8_convrot.safetensors", "krea2_raw_int8_convrot.safetensors"]
DEMO_TE = ["qwen3vl_4b_int8_convrot.safetensors"]
DEMO_VAE = ["qwen_image_vae.safetensors", "qwen_image_hdr_vae-BF16.safetensors"]
BASE_VAE = "qwen_image_hdr_vae-BF16.safetensors"      # основной, если в настройках Neo ничего не выбрано

# При старте пода не ставятся, докачиваем, когда с ними решили рисовать: имя файла → папка, что это, адрес, размер, sha256
LATER = {
    "qwen3vl_4b_int8_convrot.safetensors": ("text_encoder", "штатный энкодер", "https://huggingface.co/Comfy-Org/Krea-2/resolve/588feaf955b08b9ac4723eeb751752ab045dba71/text_encoders/qwen3vl_4b_int8_convrot.safetensors",
                                            4858559240, "32de113cbf8282b02cbff0794b637b9d6676da09314a1db5a30bcea9bf4ee01c"),
    "Qwen3-VL-4B-Heretic-int-quality.safetensors": ("text_encoder", "энкодер Heretic", "https://huggingface.co/NekoPatsu/Qwen3-VL-4B-TextEncoder/resolve/5203114cd3d773b150b20cd8ab86d7ea63b6e687/Qwen3-VL-4B-Heretic-int-quality.safetensors",
                                                    4448526295, "3a5fd13ca9899c41c9e85348c5740b97d33b8c62050905906a838701cbf9ff6c"),
    # HDR VAE с civitai 2718533: у автора ещё fp32 и fp8, картинка у всех трёх одинаковая
    "qwen_image_hdr_vae-BF16.safetensors": ("VAE", "VAE «HDR»", "https://civitai.red/api/download/models/3054865", 253806246, "d51d07f00746cc50c487144703fdc75973b79b3dca16b8be530fe11833dbbc45"),
    "qwen_image_HDR_vae_fp32_comfy.safetensors": ("VAE", "VAE «HDR яркий»", "https://huggingface.co/Kijai/QwenImage_experimental/resolve/04987755e10002ff33e4ea307a811487dddd79d9/qwen_image_HDR_vae_fp32_comfy.safetensors",
                                                  507591244, "410ec4600c2726897ea728366ff2d4c7145aecfded1ce9e4b1f4137caf74ee1e"),
    "Krea2-HD-vae.safetensors": ("VAE", "VAE «HD контрастный»", "https://huggingface.co/wikeeyang/Krea2-Turbo-HD-V1/resolve/4ebaa9abc4145ad1176099e5d7f8d491fc016e34/Krea2-HD-vae.safetensors",
                                 507591324, "3401bbf1953cdc920c3d20ec178cb0368f5527a96cb78abe30904b27a82361f2"),
}


class Bad(ValueError):
    pass


# ───── имена файлов: 2026-12-17_19-38-04_2961, по киевскому времени (часы пода идут по UTC) ─────
try:
    from zoneinfo import ZoneInfo
    ZONE = ZoneInfo("Europe/Kyiv")
except Exception:                             # старая база часовых поясов
    import pytz
    ZONE = pytz.timezone("Europe/Kiev")
saved = ""                                    # как назвали последнюю сохранённую картинку


def new_name():
    return f"{datetime.datetime.now(ZONE):%Y-%m-%d_%H-%M-%S}_{random.SystemRandom().randint(1000, 9999)}"


def on_save(params):
    """Neo собрался записать картинку (из /sud или обычной вкладки): даём имя по дате."""
    global saved
    folder, ext = os.path.dirname(params.filename), os.path.splitext(params.filename)[1]
    name = new_name()
    while os.path.exists(os.path.join(folder, name + ext)):
        name = new_name()
    params.filename = os.path.join(folder, name + ext)
    saved = name


# ───── ресурсы ─────
def ram():
    """Память контейнера, а не всей машины: на поде соседей не видно, но psutil их считает."""
    import psutil
    m = psutil.virtual_memory()
    for cur, top, stat, key in (("memory.current", "memory.max", "memory.stat", "inactive_file"),
                                ("memory/memory.usage_in_bytes", "memory/memory.limit_in_bytes", "memory/memory.stat", "total_inactive_file")):
        try:
            with open("/sys/fs/cgroup/" + top) as f:
                limit = int(f.read())         # «max» = предела нет → ValueError
            with open("/sys/fs/cgroup/" + cur) as f:
                used = int(f.read())
            with open("/sys/fs/cgroup/" + stat) as f:
                cache = next((int(x.split()[1]) for x in f if x.startswith(key + " ")), 0)
            if limit < m.total:
                return max(0, used - cache), limit
        except (OSError, ValueError):
            continue
    return m.total - m.available, m.total


def usage():
    from modules import paths
    d = shutil.disk_usage(paths.models_path if os.path.isdir(paths.models_path) else "/")
    out = {"disk": (d.total - d.free, d.total), "ram": ram(), "vram": None}
    if DEMO:
        out["vram"] = (19.2 * 1024 ** 3, 48 * 1024 ** 3)
    else:
        import torch
        if torch.cuda.is_available():
            free, total = torch.cuda.mem_get_info()
            out["vram"] = (total - free, total)
    return {k: v and [round(x / 1024 ** 3, 2) for x in v] for k, v in out.items()}


# ───── что есть в Neo ─────
def modules_of():
    """Энкодеры и VAE у Neo лежат в одном списке; различаем по папке."""
    if DEMO:
        return list(DEMO_TE), DEMO_VAE
    from modules_forge import main_entry
    te, vae = [], []
    for name, path in main_entry.module_list.items():
        (te if "text_encoder" in os.path.normpath(str(path)).split(os.sep) or "text_encoder" in str(path) else vae).append(name)
    return te, vae


def models_of():
    if DEMO:
        d = os.path.join(sys.modules["modules.sd_models"].model_path, "civitai")
        return DEMO_MODELS + sorted("civitai/" + n for n in (os.listdir(d) if os.path.isdir(d) else []) if n.endswith((".safetensors", ".gguf")))
    from modules import sd_models
    return sorted({x.name for x in sd_models.checkpoints_list.values()}, key=str.lower)


def on_disk():
    """Чекпоинты на диске: имя в списке Neo → путь. В тренажёре у ненастоящих моделей пути нет."""
    if DEMO:
        d = sys.modules["modules.sd_models"].model_path
        return {n: (os.path.join(d, n) if n.startswith("civitai/") else "") for n in models_of()}
    from modules import sd_models
    return {x.name: x.filename for x in sd_models.checkpoints_list.values()}


def stock():
    from modules import paths
    out = []
    for name, path in on_disk().items():
        try:
            size = os.path.getsize(path) if path else 13.4e9
        except OSError:
            continue
        out.append({"name": name, "mb": size / 1048576, "own": "civitai" not in name.replace("\\", "/").split("/")})
    d = shutil.disk_usage(paths.models_path if os.path.isdir(paths.models_path) else "/")
    return {"items": sorted(out, key=lambda x: (not x["own"], x["name"].lower())), "free_gb": round(d.free / 1024 ** 3, 1)}


def drop_model(name):
    """Удалить чекпоинт с диска. Только из списка Neo и только если он сейчас не нужен."""
    path = on_disk().get(name)
    if path is None:
        raise Bad("такого файла уже нет")
    with lock:
        if any(not t["done"] and t["job"][1]["model"] == name for t in tasks.values()):
            raise Bad("этой моделью рисует очередь: дождись конца")
    if not path:
        DEMO_MODELS.remove(name)
        return stock()
    from modules import sd_models
    data = sd_models.model_data
    held = getattr((getattr(data, "forge_loading_parameters", None) or {}).get("checkpoint_info"), "filename", "") if getattr(data, "forge_hash", "") else ""
    if held and os.path.realpath(held) == os.path.realpath(path):       # файл открыт: место всё равно не освободится
        raise Bad("эта модель ещё в памяти: нарисуй картинку на другой, потом удаляй")
    stem = os.path.splitext(path)[0]
    try:
        os.remove(path)
    except OSError as e:
        raise Bad(f"не удалился: {e.strerror}") from None
    for extra in (stem + ".preview.jpg", stem + ".json"):               # картинка и подпись от «Моих коллекций»
        with contextlib.suppress(OSError):
            os.remove(extra)
    if not DEMO:
        from modules_forge import main_entry
        main_entry.refresh_models()
    return stock()


def round_of():
    """До какого числа Neo округляет размер после Hires Fix."""
    from modules import ui
    return int(getattr(ui, "_STEP", 0) or 16)


def view():
    te, vae = modules_of()
    far = {n: round(x[3] / 1048576) for n, x in LATER.items() if n not in te and n not in vae}      # ещё не на диске, но выбрать можно
    te += [n for n in far if LATER[n][0] == "text_encoder"]
    rank = list(LATER)
    vae = sorted([*vae, *(n for n in far if LATER[n][0] == "VAE")], key=lambda n: rank.index(n) if n in rank else -1)      # штатный первым
    models = models_of()
    now = [os.path.basename(str(m)) for m in getattr(shared.opts, "forge_additional_modules", None) or []]
    cur = re.sub(r"\s*\[[0-9a-f]+\]$", "", str(getattr(shared.opts, "sd_model_checkpoint", "") or ""))
    with lock:
        live = [t["id"] for t in tasks.values() if not t["done"]]
    return {"demo": DEMO, "models": models, "te": te, "far": far, "vae": vae,
            "current": {"model": cur if cur in models else next((m for m in models if os.path.basename(m) == os.path.basename(cur)), models[0] if models else ""),
                        "te": next((m for m in now if m in te), te[0] if te else ""), "vae": next((m for m in [*now, BASE_VAE] if m in vae), vae[0] if vae else "")},
            "samplers": sd_samplers.visible_sampler_names(), "schedulers": [s.label for s in sd_schedulers.schedulers],
            "upscalers": [*shared.latent_upscale_modes, *[x.name for x in shared.sd_upscalers if x.name != "None"]], "live": live, "round": round_of()}


# ───── проверка того, что прислала страница ─────
def num(p, key, lo, hi, default, kind=float):
    try:
        v = kind(p.get(key, default))
    except (TypeError, ValueError, OverflowError):
        raise Bad(f"странное значение «{key}»")
    if not lo <= v <= hi:
        raise Bad(f"«{key}» должно быть от {lo} до {hi}")
    return v


def pick(p, key, allowed, empty=False):
    v = p.get(key) or ""
    if (empty and not v) or v in allowed:
        return v
    raise Bad(f"в Neo нет «{v}», нажми «обновить»" if v else f"не выбрано: {key}")


def seed_of(p, key):
    v = num(p, key, -1, SEED_MAX, -1, int)
    return random.randint(0, SEED_MAX) if v == -1 else v


def parse(p):
    """Настройки страницы → запрос txt2img (без сида) + что ставить в модель + сиды."""
    v = view()
    prompt = str(p.get("prompt") or "").strip()
    if not prompt:
        raise Bad("напиши, что нарисовать")
    if not v["models"]:
        raise Bad("нет ни одной модели: скачай чекпоинт и нажми «обновить»")
    if not v["te"] or not v["vae"]:
        raise Bad("нет текстового энкодера или VAE")
    cfg = num(p, "cfg", 1, 30, 1)
    req = {"prompt": prompt, "negative_prompt": str(p.get("negative") or "") if cfg > 1 else "",
           "sampler_name": pick(p, "sampler", v["samplers"]), "scheduler": pick(p, "scheduler", v["schedulers"]),
           "steps": num(p, "steps", 1, 150, 8, int), "cfg_scale": cfg, "distilled_cfg_scale": num(p, "shift", 0.1, 24, 1.15),
           "width": num(p, "width", 256, 4096, 1024, int) // 16 * 16, "height": num(p, "height", 256, 4096, 1024, int) // 16 * 16,
           "batch_size": 1, "n_iter": 1, "save_images": True, "send_images": True, "hr_additional_modules": [SAME]}
    h = p.get("hr") or {}
    if h.get("on"):
        req.update(enable_hr=True, hr_upscaler=pick(h, "upscaler", v["upscalers"]), hr_scale=num(h, "scale", 1, 4, 1.5), denoising_strength=num(h, "denoise", 0, 1, 0.35),
                   hr_second_pass_steps=num(h, "steps", 0, 150, 0, int), hr_cfg=num(h, "cfg", 1, 30, 1), hr_distilled_cfg=num(h, "shift", 0.1, 24, 1.15),
                   hr_resize_x=num(h, "w", 0, 4096, 0, int) // 16 * 16, hr_resize_y=num(h, "h", 0, 4096, 0, int) // 16 * 16,
                   hr_sampler_name=pick(h, "sampler", v["samplers"], True) or None, hr_scheduler=pick(h, "scheduler", v["schedulers"], True) or None)
    seeds = {"seed": seed_of(p, "seed"), "subseed": -1, "strength": 0.0}
    x = p.get("extra") or {}
    if x.get("on"):
        seeds["strength"] = num(x, "strength", 0, 1, 0)
        if seeds["strength"] > 0:
            seeds["subseed"] = seed_of(x, "seed")
        w, hh = num(x, "w", 0, 4096, 0, int), num(x, "h", 0, 4096, 0, int)
        if w > 0 and hh > 0:
            req.update(seed_resize_from_w=w, seed_resize_from_h=hh)
    return req, {"model": pick(p, "model", v["models"]), "modules": [pick(p, "te", v["te"]), pick(p, "vae", v["vae"])]}, seeds, num(p, "count", 1, 32, 1, int), loras_of(p), texts_of(p)


def texts_of(p):
    """Вайлдкарды подставил браузер: свой готовый промпт каждой картинке и что в нём выпало. None = промпт один на всех."""
    texts, picks = p.get("prompts"), p.get("picks") or []
    if not texts:
        return None
    if not isinstance(texts, list) or not isinstance(picks, list) or len(texts) != num(p, "count", 1, 32, 1, int):
        raise Bad("промптов прислано не столько, сколько картинок")
    texts = [str(x).strip()[:20000] for x in texts]
    if not all(texts):
        raise Bad("после подстановки промпт вышел пустым")
    return [(x, [str(y)[:300] for y in (picks[i] if i < len(picks) and isinstance(picks[i], list) else [])[:30]]) for i, x in enumerate(texts)]


def loras_of(p):
    """Включённые лоры со страницы. В промпте их не видно: теги допишем сами перед рисованием."""
    out = []
    for x in (p.get("loras") or [])[:40]:
        if not isinstance(x, dict) or not x.get("on"):
            continue
        one = {"model": num(x, "model", 1, 2**53, None, int), "version": num(x, "version", 1, 2**53, None, int), "name": str(x.get("name") or "")[:120], "weight": round(num(x, "weight", -100, 100, 1), 2)}
        if one["weight"] and one["version"] not in [o["version"] for o in out]:
            out.append(one)
    return out


def bring(t, loras):
    """Чего нет на диске, докачиваем; возвращаем теги для промпта. Видеокарту на это время не занимаем."""
    col = getattr(shared, "sudcol", None)
    if loras and not col:
        raise Bad("не подключено расширение «Мои коллекции», лоры взять неоткуда")
    tags = []
    for x in loras:
        try:
            col.want(x["model"], x["version"])
        except col.Oops as e:
            raise Bad(f"лора «{x['name']}»: {e}. Выключи её и попробуй снова")
    for x in loras:
        while not (have := col.find(x["version"])):
            if t["stop"]:
                return None
            j = col.job(x["version"])
            if not j or j["state"] in ("err", "ok"):
                have = col.find(x["version"])     # могла доехать между двумя проверками
                if have:
                    break
                raise Bad(f"лора «{x['name']}» не скачалась: {(j or {}).get('error') or 'файл пропал'}. Выключи её и попробуй снова")
            t["title"] = f"Качаю лору «{x['name']}»" + (f": {round(100 * j['done'] / j['total'])}%" if j["total"] else ", ждёт очереди")
            time.sleep(0.4)
        tags.append((have["stem"], x))
    return tags


def bring_file(t, name):
    """Энкодер или VAE выбран, а на диске его нет: качаем. False = нажали «Стоп»."""
    te, vae = modules_of()
    if name not in LATER or name in te or name in vae:
        return True
    where, label, url, size, want = LATER[name]
    def say(got):
        t["title"] = f"Качаю {label}: {100 * got // size}%"
    if DEMO:                                  # тренажёр: понарошку
        for n in range(1, 21):
            if t["stop"]:
                return False
            say(size * n // 20)
            time.sleep(0.3 if size > 1e9 else 0.1)
        (DEMO_TE if where == "text_encoder" else DEMO_VAE).append(name)
        return True
    import requests
    from modules import paths
    from modules_forge import main_entry
    d = os.path.join(paths.models_path, where)
    os.makedirs(d, exist_ok=True)
    if shutil.disk_usage(d).free < size + 2 * 1024 ** 3:
        raise Bad(f"чтобы скачать {label}, нужно {size / 1024 ** 3 + 2:.1f} ГБ на диске: удали лишний чекпоинт или выбери другой")
    head = {}
    if url.startswith("https://civitai.red/"):      # requests сам уберёт ключ, когда civitai перекинет на хранилище
        key = (os.environ.get("CIVITAI_TOKEN") or getattr(shared.opts, "custom_api_key", "") or "").strip()
        head = {"Authorization": f"Bearer {key}"} if key else {}
    tmp, sha, got = os.path.join(d, ".later.part"), hashlib.sha256(), 0
    try:
        with requests.get(url, headers=head, stream=True, timeout=(20, 60)) as r:
            if r.status_code in (401, 403):
                raise Bad(f"{label} не отдают: проверь ключ civitai или выбери другой")
            r.raise_for_status()
            with open(tmp, "wb") as w:
                for chunk in r.iter_content(1 << 22):
                    if t["stop"]:
                        return False
                    w.write(chunk)
                    sha.update(chunk)
                    got += len(chunk)
                    say(got)
        if sha.hexdigest() != want:
            raise Bad(f"{label} скачался с ошибкой, попробуй ещё раз")
        os.replace(tmp, os.path.join(d, name))
    except requests.RequestException:
        raise Bad(f"{label} не скачался: связь оборвалась. Попробуй ещё раз или выбери другой") from None
    except OSError as e:
        raise Bad(f"{label} не записался на диск: {e.strerror}") from None
    finally:
        with contextlib.suppress(OSError):
            os.remove(tmp)
    main_entry.refresh_models()
    return True


# ───── очередь ─────
lock = threading.Lock()
tasks: dict[str, dict] = {}
files: dict[str, str] = {}
line: "queue.Queue[str]" = queue.Queue()
engine = None                                 # API самого Neo: берём готовый путь txt2img вместо своего


def neo_api():
    global engine
    if engine is None:
        from modules.api import api as mod
        if DEMO:
            mod.process_images = fake_images
        # свой FastAPI: адреса /sdapi наружу не открываем; замок пустой, очередь Neo занимаем сами (иначе взаимная блокировка с обычной вкладкой)
        engine = mod.Api(FastAPI(), contextlib.nullcontext())
    return engine


def draw(req, what):
    """Одна картинка. Выполняется в главном потоке Neo: там же, где рисует обычная вкладка."""
    try:
        from modules.api import models
        if not DEMO:
            from modules_forge import main_entry
            preset = getattr(shared.opts, "forge_preset", None)
            main_entry.checkpoint_change(what["model"], preset)
            main_entry.modules_change(what["modules"], preset)
        api = neo_api()
        r = api.text2imgapi(models.StableDiffusionTxt2ImgProcessingAPI(**req))
        return base64.b64decode(r.images[0]) if r.images else None
    except Exception as e:                    # иначе Neo проглотит ошибку, а страница будет ждать вечно
        return e


def store(data, name):
    os.makedirs(OUT, exist_ok=True)
    ext = "png" if data[:4] == b"\x89PNG" else "webp" if data[8:12] == b"WEBP" else "jpg"
    key = uuid.uuid4().hex
    path = os.path.join(OUT, f"{key}.{ext}")
    with open(path, "wb") as f:
        f.write(data)
    from PIL import Image
    with Image.open(io.BytesIO(data)) as im:  # миниатюра для плитки: полные картинки весят по мегабайту и больше
        size = im.size
        im = im.convert("RGB")
        im.thumbnail((768, 768))
        im.save(path + ".t.jpg", "JPEG", quality=84)
    with lock:
        files[key] = path
        old = [files.pop(k) for k in list(files)[:-KEEP]]
    for f in old:
        for x in (f, f + ".t.jpg"):
            with contextlib.suppress(OSError):
                os.remove(x)
    return key, ext, name or new_name(), size


def explain(e):
    if isinstance(e, Bad):
        return str(e)
    s = f"{type(e).__name__}: {e}"
    if "out of memory" in s.lower() or "OutOfMemory" in s:
        return "не хватило видеопамяти: уменьши размер или Hires Fix"
    return s[:300]


def run(t):
    from modules.call_queue import queue_lock
    from modules_forge import main_thread
    global saved
    req, what, seeds, count, loras, texts = t["job"]
    tags = bring(t, loras)
    if tags is None or not all(bring_file(t, m) for m in what["modules"]):
        return
    tail = " " + "".join(f"<lora:{stem}:{x['weight']:g}>" for stem, x in tags) if tags else ""
    for i in range(count):
        if t["stop"]:
            break
        # как в Neo: с вариацией основной сид стоит, меняется только сид вариации
        vary = seeds["strength"] > 0
        seed = seeds["seed"] if vary else (seeds["seed"] + i) % (SEED_MAX + 1)
        sub = (seeds["subseed"] + i) % (SEED_MAX + 1) if vary else -1
        t["title"] = "Neo занят обычной вкладкой, жду…"
        with queue_lock:
            if t["stop"]:
                break
            t.update(n=i, title="Готовлю модель…", skip=False, drawing=True, shown=-1)
            saved, began = "", time.time()
            try:
                got = main_thread.run_and_wait_result(draw, {**req, "prompt": (texts[i][0] if texts else req["prompt"]) + tail, "seed": seed, "subseed": sub, "subseed_strength": seeds["strength"]}, what)
            finally:
                t["drawing"] = False
            name = saved
        if isinstance(got, Exception):
            raise got
        failed = getattr(sys.modules.get("networks"), "failed_networks", None) or {}
        t["warn"] = "; ".join(f"лора «{x['name']}» не подключилась: {str(failed[stem])[:120]}" for stem, x in tags if stem in failed)
        if t["stop"] or t["skip"] or not got:   # недорисованное не показываем
            continue
        key, ext, name, size = store(got, name)
        t["images"].append({"key": key, "w": size[0], "h": size[1], "file": f"{name}.{ext}", "seed": seed, "subseed": sub if vary else None, "seconds": round(time.time() - began, 1), "vae": what["modules"][1],
                            "loras": [{"name": x["name"], "weight": x["weight"], "model": x["model"], "version": x["version"]} for _, x in tags],
                            **({"prompt": texts[i][0], "picks": texts[i][1]} if texts else {})})


def worker():
    while True:
        t = tasks.get(line.get())
        if not t:
            continue
        try:
            if not t["stop"]:
                run(t)
        except Exception as e:
            if not isinstance(e, Bad):
                from modules import errors
                errors.report("[sud] не нарисовалось", exc_info=True)
            t["error"] = explain(e)
        t.update(done=True, title="")


def add(p):
    job = parse(p)
    t = {"id": uuid.uuid4().hex, "job": job, "count": job[3], "n": 0, "title": "В очереди…", "images": [], "done": False, "stop": False, "skip": False,
         "drawing": False, "error": "", "warn": "", "shown": -1, "at": time.time(), "prompt": str(p.get("prompt") or "").strip()[:160],
         "w": job[0].get("width"), "h": job[0].get("height")}
    with lock:
        tasks[t["id"]] = t
        for k in [k for k, x in tasks.items() if x["done"]][:-RUNS]:
            del tasks[k]
    line.put(t["id"])
    return {**brief(t), "seed": job[2]["seed"]}


def brief(t):
    """Запуск для плитки: картинки, которые ещё лежат на диске."""
    return {**{k: t[k] for k in ("id", "count", "n", "done", "at", "prompt", "w", "h")}, "images": [x for x in list(t["images"]) if x["key"] in files]}


def runs():
    with lock:
        every = list(tasks.values())
    return {"runs": [b for b in map(brief, every) if b["images"] or not b["done"]]}


look = threading.Lock()


def progress(t, seen):
    out = {k: t[k] for k in ("id", "count", "n", "title", "images", "done", "error", "warn")}
    out["percent"] = round(100 * len(t["images"]) / t["count"])
    st = shared.state
    if not t["drawing"]:
        return out
    if t["stop"] or t["skip"]:                # нажали в тот миг, когда Neo ещё только начинал и сбросил бы флажок
        st.interrupt()
        out["title"] = "Останавливаю…"
        return out
    step, steps, jobs = st.sampling_step, st.sampling_steps, max(st.job_count, 1)
    if steps > 0 and (step > 0 or st.job_no > 0):
        part = min((st.job_no + min(step / steps, 1)) / jobs, 1)
        out["percent"], out["part"] = round(100 * (t["n"] + part) / t["count"]), round(100 * part)
        out["title"] = ("Hires Fix, " if jobs > 1 and st.job_no > 0 else "") + f"шаг {min(step, steps)} из {steps}"
        with look:
            if st.current_latent is not None:
                st.set_current_image()
            img, no = st.current_image, st.id_live_preview
        out["preview_no"] = no
        if img is not None and no != seen and no > 0:
            b = io.BytesIO()
            img.convert("RGB").save(b, "JPEG", quality=80)
            out["preview"] = "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
    return out


# ───── тренажёр: рисуем понарошку ─────
def fake_images(p):
    from PIL import Image, ImageDraw, ImageFilter
    from modules.processing import Processed
    st, rnd = shared.state, random.Random(f"{p.seed}/{p.subseed}/{p.subseed_strength}")
    w, h = p.width, p.height
    if p.enable_hr:
        p.calculate_target_resolution()
        w, h = p.hr_upscale_to_x, p.hr_upscale_to_y
    st.job_count = 2 if p.enable_hr else 1
    time.sleep(1.2)
    base = Image.new("RGB", (3, 4))
    base.putdata([tuple(rnd.randint(30, 225) for _ in range(3)) for _ in range(12)])
    base = base.resize((p.width // 4, p.height // 4), Image.BICUBIC)
    for no in range(st.job_count):
        st.job_no, st.sampling_step = no, 0
        st.sampling_steps = p.steps if not no else (p.hr_second_pass_steps or p.steps)
        for s in range(st.sampling_steps):
            if st.interrupted:
                return Processed(p, [])
            time.sleep(min(0.45, 9 / st.sampling_steps))
            st.sampling_step = s + 1
            st.assign_current_image(base.filter(ImageFilter.GaussianBlur(max(0, 24 - 30 * s / st.sampling_steps))))
    img = base.resize((w, h), Image.BICUBIC)
    d = ImageDraw.Draw(img)
    from PIL import ImageFont
    font = ImageFont.load_default(size=max(20, w // 34))
    text = "\n".join(["TRAINER: not a real picture", f"{w}x{h}  seed {p.seed}", f"{p.sampler_name} / {p.scheduler}  steps {p.steps}  cfg {p.cfg_scale}  shift {p.distilled_cfg_scale}"]
                     + ([f"hires {p.hr_upscaler}  denoise {p.denoising_strength}  steps {p.hr_second_pass_steps}  cfg {p.hr_cfg}  shift {p.hr_distilled_cfg}"] if p.enable_hr else [])
                     + re.findall(r"<lora:[^>]+>", p.prompt)
                     + ([f"variation {p.subseed} x {p.subseed_strength}"] if p.subseed_strength else []))
    d.multiline_text((w // 24, w // 24), text, font=font, fill="white", stroke_width=3, stroke_fill="black", spacing=8)
    from modules import images                # файл пишет настоящий Neo: имена проверяются по-честному
    images.save_image(img, p.outpath_samples, "", p.seed, p.prompt, shared.opts.samples_format, info="trainer", p=p)
    return Processed(p, [img], p.seed, "")


# ───── адреса ─────
def on_app(_, app: FastAPI):
    def guard(fn, mark="1"):
        if not mark:                          # чужая страница не сможет нажать кнопку за нас
            return JSONResponse({"error": "запрос не со страницы /sud"}, 403)
        try:
            return JSONResponse(fn())
        except Bad as e:
            return JSONResponse({"error": str(e)}, 400)

    @app.get("/sud")
    def _to():
        return RedirectResponse("sud/")

    @app.get("/sud/")
    def _index():
        return FileResponse(os.path.join(WEB, "index.html"), headers={"Cache-Control": "no-cache"})

    @app.get("/sud/app.webmanifest")
    def _manifest():                          # у тренажёра своё имя и цвет значка, чтобы не путать с подом
        pic = "demo" if DEMO else "icon"
        return JSONResponse({
            "id": "/sud/", "start_url": "/sud/", "scope": "/", "lang": "ru",
            "name": "sud тренажёр" if DEMO else "sud", "short_name": "sud тест" if DEMO else "sud",
            "description": "Рисование Krea 2", "display": "standalone", "display_override": ["window-controls-overlay", "standalone"],
            "background_color": "#1d2021", "theme_color": "#282828",
            "icons": [{"src": f"web/{pic}-{n}.png", "sizes": f"{s}x{s}", "type": "image/png", "purpose": p}
                      for n, s, p in (("192", 192, "any"), ("512", 512, "any"), ("mask", 512, "maskable"))],
        }, headers={"Cache-Control": "no-cache"}, media_type="application/manifest+json")

    @app.get("/sud/web/{name}")
    def _web(name: str):
        col = {"collections.js": "javascript/sud_collections.js", "collections.css": "style.css"}.get(name)      # вкладка «Мои коллекции»: код один на оба места
        if col and getattr(shared, "sudcol", None):
            return FileResponse(os.path.join(shared.sudcol.home, col), headers={"Cache-Control": "no-cache"})
        if name not in ("app.js", "keep.js", "wild.js", "app.css", *ICONS):
            return JSONResponse({"error": "нет такого файла"}, 404)
        return FileResponse(os.path.join(WEB, name), headers={"Cache-Control": "no-cache"})

    @app.get("/sud/api/state")
    def _state():
        return guard(view)

    @app.get("/sud/api/sys")
    def _sys():
        return guard(usage)

    @app.get("/sud/api/disk")
    def _disk():
        return guard(stock)

    @app.post("/sud/api/disk/delete")
    def _drop(name: str = Body(..., embed=True), x_sud: str = Header("")):
        return guard(lambda: drop_model(name), x_sud)

    @app.post("/sud/api/refresh")
    def _refresh(x_sud: str = Header("")):
        def go():
            if not DEMO:
                from modules_forge import main_entry
                main_entry.refresh_models()
            return view()
        return guard(go, x_sud)

    @app.post("/sud/api/generate")
    def _generate(p: dict = Body(...), x_sud: str = Header("")):
        return guard(lambda: add(p), x_sud)

    @app.get("/sud/api/task/{tid}")
    def _task(tid: str, seen: int = -1):
        t = tasks.get(tid)
        return JSONResponse(progress(t, seen)) if t else JSONResponse({"error": "Neo перезапускался, задача пропала"}, 404)

    @app.get("/sud/api/runs")
    def _runs():
        return guard(runs)

    @app.get("/sud/api/thumb/{key}")
    def _thumb(key: str):
        path = files.get(key)
        if not path or not os.path.isfile(path + ".t.jpg"):
            return JSONResponse({"error": "картинки уже нет"}, 404)
        return FileResponse(path + ".t.jpg", headers={"Cache-Control": "private, max-age=86400"})

    @app.post("/sud/api/stop")
    def _stop(id: str = Body(...), skip: bool = Body(False), x_sud: str = Header("")):
        def go():
            t = tasks.get(id)
            if t and not t["done"]:
                t["skip" if skip else "stop"] = True
                if t["drawing"]:              # чужое рисование из обычной вкладки не трогаем
                    shared.state.interrupt()
            return {"ok": True}
        return guard(go, x_sud)

    @app.get("/sud/api/image/{key}")
    def _image(key: str):
        path = files.get(key)
        if not path or not os.path.isfile(path):
            return JSONResponse({"error": "картинки уже нет"}, 404)
        return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


threading.Thread(target=worker, daemon=True, name="sud-studio").start()
script_callbacks.on_before_image_saved(on_save)
script_callbacks.on_app_started(on_app)
