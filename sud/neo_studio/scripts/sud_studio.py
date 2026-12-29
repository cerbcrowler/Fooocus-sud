"""/sud: свой интерфейс поверх Neo (Krea 2). Страница в web/, рисует сам Neo тем же путём, что его API txt2img.

SUD_DEMO=1 (тренажёр без видеокарты): модели и картинки понарошку, всё остальное настоящее.
"""
import base64
import contextlib
import datetime
import hashlib
import importlib.util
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

from fastapi import Body, FastAPI, Header, Request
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
    if not prompt and p.get("up"):
        prompt = "detailed high quality photo"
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
    if p.get("up"):
        for k in [k for k in req if k.startswith("hr_") or k in ("enable_hr", "denoising_strength")]:
            del req[k]
        req.update(up_of(p["up"]))
    seeds = {"seed": seed_of(p, "seed"), "subseed": -1, "strength": 0.0}
    x = {} if p.get("up") else p.get("extra") or {}
    if x.get("on"):
        seeds["strength"] = num(x, "strength", 0, 1, 0)
        if seeds["strength"] > 0:
            seeds["subseed"] = seed_of(x, "seed")
        w, hh = num(x, "w", 0, 4096, 0, int), num(x, "h", 0, 4096, 0, int)
        if w > 0 and hh > 0:
            req.update(seed_resize_from_w=w, seed_resize_from_h=hh)
    return req, {"model": pick(p, "model", v["models"]), "modules": [pick(p, "te", v["te"]), pick(p, "vae", v["vae"])]}, seeds, num(p, "count", 1, 32, 1, int), loras_of(p), texts_of(p)


# ───── улучшить готовую картинку (i2i) ─────
sources: dict[str, dict] = {}                 # что загрузили: лежит на диске пода и пропадает вместе с ним


def tidy(text):
    """Старый промпт SDXL → обычный текст: без <lora:…> и весов, Krea 2 прочла бы их буквально."""
    text = re.sub(r"<(?:lora|lyco|hypernet):[^>]*>", "", str(text or "")).replace("\\(", "(").replace("\\)", ")")
    for _ in range(4):
        text = re.sub(r"\(([^()]*?)(?::\s*[\d.]+)?\)", r"\1", text)
    return re.sub(r"\s+", " ", re.sub(r"(?:\s*,)+", ",", text)).strip(" ,")[:4000]


def old_prompt(im):
    """Промпт, с которым картинку рисовали: пишут его и Neo с A1111, и Fooocus."""
    import json
    from modules import images
    try:
        info = images.read_info_from_image(im)[0]
        if not info:
            return ""
        with contextlib.suppress(ValueError):
            d = json.loads(info)                  # Fooocus
            return tidy(d.get("prompt") or d.get("Prompt")) if isinstance(d, dict) else ""
        return tidy(re.split(r"\n\s*(?:Negative prompt:|Steps:)", "\n" + info)[0]) if re.search(r"Steps: \d+", info) else ""
    except Exception:                         # чужие данные бывают любыми, картинке это не мешает
        return ""


def take(data):
    """Картинка со страницы → источник: повёрнута как надо, без прозрачности."""
    from PIL import Image, ImageOps
    try:
        im = Image.open(io.BytesIO(data))
        if im.width * im.height > 50_000_000:
            raise Bad("картинка слишком большая, нужно до 50 мегапикселей")
        text = old_prompt(im)
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info:
            im = im.convert("RGBA")
            im = Image.alpha_composite(Image.new("RGBA", im.size, "white"), im)
        im = im.convert("RGB")
    except Bad:
        raise
    except Exception:
        raise Bad("это не картинка или файл повреждён: подойдут PNG, JPG и WebP") from None
    if min(im.size) < 64:
        raise Bad("картинка слишком маленькая")
    os.makedirs(OUT, exist_ok=True)
    key = uuid.uuid4().hex
    path = os.path.join(OUT, f"src-{key}.png")
    im.save(path, "PNG", compress_level=1)
    with lock:
        sources[key] = {"path": path, "w": im.width, "h": im.height}
        old = [sources.pop(k) for k in list(sources)[:-20]]
    for x in old:
        with contextlib.suppress(OSError):
            os.remove(x["path"])
    return {"key": key, "w": im.width, "h": im.height, "prompt": text}


def source(key):
    s = sources.get(str(key))
    if not s or not os.path.isfile(s["path"]):
        raise Bad("исходной картинки уже нет на поде, загрузи её ещё раз")
    return s


def up_of(u):
    """Что сделать с готовой картинкой → размер результата и план для draw()."""
    if not isinstance(u, dict):
        raise Bad("странные настройки улучшения")
    s, fit = source(u.get("source")), str(u.get("fit") or "x")
    if fit == "x":
        k = num(u, "scale", 0.5, 4, 1.5)
        w, h = s["w"] * k, s["h"] * k
    elif fit in ("in", "crop", "pad"):
        w, h = num(u, "w", 256, 4096, 1024, int), num(u, "h", 256, 4096, 1024, int)
        if fit == "in":                       # вписать: пропорции картинки, рамка только предел
            k = min(w / s["w"], h / s["h"])
            w, h = s["w"] * k, s["h"] * k
    else:
        raise Bad("странный способ подогнать размер")
    w, h = (max(256, round(x / 16) * 16) for x in (w, h))
    if max(w, h) > 4096:
        raise Bad(f"выйдет {w}×{h}, это слишком много: выбери размер поменьше")
    brush = None
    if u.get("mask"):
        try:
            brush = base64.b64decode(str(u["mask"]).split(",")[-1][:8_000_000], validate=True)
        except ValueError:
            raise Bad("закрашенное место не дошло, закрась ещё раз") from None
    return {"width": w, "height": h, "up": {"path": s["path"], "pad": fit == "pad", "brush": brush, "denoise": num(u, "denoise", 0.05, 1, 0.25), "paint": num(u, "paint", 0.05, 1, 0.6)}}


def canvas(req):
    """Исходник на холсте нужного размера, маска новых полей и маска кисти. Пары точек по краям не жалеем, чтобы ничего не сплющить."""
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageOps
    u, size = req["up"], (req["width"], req["height"])
    with Image.open(u["path"]) as im:
        im = im.convert("RGB")
    brush = None
    if u["brush"]:
        try:
            with Image.open(io.BytesIO(u["brush"])) as m:
                brush = m.convert("RGBA").getchannel("A").resize(im.size, Image.BILINEAR).point(lambda x: 255 if x > 100 else 0)
        except Exception:
            raise Bad("закрашенное место не прочиталось, закрась ещё раз") from None
    if not u["pad"]:
        im = ImageOps.fit(im, size, Image.LANCZOS)
        brush = brush and ImageOps.fit(brush, size, Image.NEAREST)
        return im, None, brush if brush and brush.getbbox() else None
    k = min(size[0] / im.width, size[1] / im.height)
    w, h = min(size[0], round(im.width * k)), min(size[1], round(im.height * k))
    x, y = (size[0] - w) // 2, (size[1] - h) // 2
    small = im.resize((w, h), Image.LANCZOS)
    if brush:
        full = Image.new("L", size, 0)
        full.paste(brush.resize((w, h), Image.NEAREST), (x, y))
        brush = full if full.getbbox() else None
    if max(size[0] - w, size[1] - h) < 16:    # пропорции почти те же, дорисовывать нечего
        return ImageOps.fit(im, size, Image.LANCZOS), None, brush
    # новые поля: зеркало краёв, сильно размытое. Это только подсказка по цвету, рисовать их будет модель
    wide = np.pad(np.asarray(small), ((y, size[1] - h - y), (x, size[0] - w - x), (0, 0)), mode="symmetric")
    full = Image.fromarray(wide).filter(ImageFilter.GaussianBlur(max(size) / 28))
    full.paste(small, (x, y))
    lap = max(16, round(max(size) / 64))      # чуть залезаем на саму картинку, чтобы не было шва
    border = Image.new("L", size, 255)
    ImageDraw.Draw(border).rectangle((x + (lap if x else 0), y + (lap if y else 0), x + w - 1 - (lap if x + w < size[0] else 0), y + h - 1 - (lap if y + h < size[1] else 0)), fill=0)
    return full, border, brush


def zone(brush):
    """В каком размере рисовать закрашенное место: мелочь (рука, лицо) рисуем крупно, потом Neo ужмёт её обратно."""
    x1, y1, x2, y2 = brush.getbbox()
    pad = int(min(256, max(48, 0.35 * max(x2 - x1, y2 - y1))))
    w, h = min(brush.width, x2 + pad) - max(0, x1 - pad), min(brush.height, y2 + pad) - max(0, y1 - pad)
    r = min(2.0, max(0.5, w / h))
    area = min(2.4e6, max(1024 * 1024, w * h))
    return pad, max(256, round((area * r) ** 0.5 / 16) * 16), max(256, round((area / r) ** 0.5 / 16) * 16)


def improve(api, models, req):
    """Дорисовать поля → улучшить целиком или перерисовать закрашенное. Промежуточное на диск не пишем."""
    from PIL import Image
    u, halt = req["up"], req["halt"]
    base = {k: x for k, x in req.items() if k not in ("up", "halt")}
    # шаги делаем все: иначе при denoise 0,2 из восьми остался бы один. Neo вернёт настройку, только если она записана
    shared.opts.data.setdefault("img2img_fix_steps", False)
    base.update(resize_mode=0, override_settings={"img2img_fix_steps": True})
    im, border, brush = canvas(req)
    u["before"] = im
    if border:
        u["phase"] = "Дорисовываю края"
        r = api.img2imgapi(models.StableDiffusionImg2ImgProcessingAPI(**{**base, "init_images": [b64(im)], "mask": b64(border), "denoising_strength": 0.9, "inpainting_fill": 1,
                                                                         "inpaint_full_res": False, "mask_blur": max(4, round(max(im.size) / 160)), "save_images": False}))
        if halt() or not r.images:
            return r
        im = Image.open(io.BytesIO(base64.b64decode(r.images[0]))).convert("RGB")
    if brush:
        pad, w, h = zone(brush)
        u["phase"] = "Перерисовываю закрашенное"
        extra = {"mask": b64(brush), "denoising_strength": u["paint"], "inpainting_fill": 1, "inpaint_full_res": True, "inpaint_full_res_padding": pad, "mask_blur": max(4, round(max(im.size) / 200)), "width": w, "height": h}
    else:
        u["phase"] = "Улучшаю"
        extra = {"denoising_strength": u["denoise"]}
    return api.img2imgapi(models.StableDiffusionImg2ImgProcessingAPI(**{**base, "init_images": [b64(im)], **extra}))


def b64(im):
    b = io.BytesIO()
    im.save(b, "PNG", compress_level=1)
    return base64.b64encode(b.getvalue()).decode()


NO = re.compile(r"^\W*(i['’]?m (sorry|unable|not able)|i (can(['’]t|not)|won['’]t)|sorry\b|as an ai)", re.I)


def ask(p):
    """«Описать картинку»: встаёт в ту же очередь, что и рисование."""
    v = view()
    s = source(p.get("source"))
    t = {"id": uuid.uuid4().hex, "ask": s["path"], "what": {"model": pick(p, "model", v["models"]), "modules": [pick(p, "te", v["te"]), pick(p, "vae", v["vae"])]},
         "title": "В очереди…", "text": "", "error": "", "done": False, "stop": False}
    with lock:
        asks[t["id"]] = t
        for k in [k for k, x in asks.items() if x["done"]][:-20]:
            del asks[k]
    line.put(t["id"])
    return {"id": t["id"]}


def read(t):
    """Выполняется в главном потоке Neo, как и рисование."""
    try:
        from PIL import Image
        from modules import sd_models
        from modules_forge import main_entry
        preset = getattr(shared.opts, "forge_preset", None)
        main_entry.checkpoint_change(t["what"]["model"], preset)
        main_entry.modules_change(t["what"]["modules"], preset)
        sd_models.forge_model_reload()
        if not hasattr(shared.sd_model, "text_processing_engine_qwen"):
            raise Bad("описывать картинки умеет только Krea 2, выбери её чекпоинт")
        spec = importlib.util.spec_from_file_location("sud_see", os.path.join(os.path.dirname(WEB), "see.py"))
        see = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(see)
        def say(n):
            t["title"] = f"Описываю: {n} слов" if n else "Рассматриваю…"
        with Image.open(t["ask"]) as im:
            return see.describe(shared.sd_model, im, stop=lambda: t["stop"], say=say)
    except Exception as e:
        return e


def run_ask(t):
    from modules.call_queue import queue_lock
    from modules_forge import main_thread
    if not all(bring_file(t, m) for m in t["what"]["modules"]):
        return
    t["title"] = "Neo занят, жду…"
    with queue_lock:
        if t["stop"]:
            return
        t["title"] = "Готовлю модель…"
        if DEMO:
            time.sleep(1.5)
            got = "TRAINER: a young woman with long dark hair in a red silk dress, soft smile, standing by a window, warm evening light, photo"
        else:
            got = main_thread.run_and_wait_result(read, t)
    if isinstance(got, Exception):
        raise got
    if t["stop"]:
        return
    if not got or NO.match(got):
        raise Bad("этот энкодер отказался описывать картинку: выбери в карточке «Модель» энкодер Heretic или напиши сам")
    t["text"] = got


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
        one = {"repo": str(p.get("hf") or "")[:200], "model": num(x, "model", 1, 2**53, None, int), "version": num(x, "version", 1, 2**53, None, int), "name": str(x.get("name") or "")[:120], "weight": round(num(x, "weight", -100, 100, 1), 2)}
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
            col.want(x["model"], x["version"], 0, x["repo"])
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
asks: dict[str, dict] = {}                    # «Описать картинку»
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
        if "up" in req:
            r = improve(api, models, req)
        else:
            r = api.text2imgapi(models.StableDiffusionTxt2ImgProcessingAPI(**req))
        return base64.b64decode(r.images[0]) if r.images else None
    except Exception as e:                    # иначе Neo проглотит ошибку, а страница будет ждать вечно
        return e


def store(data, name, before=None):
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
    if before:                                # для шторки «до / после»
        before.save(path + ".b.jpg", "JPEG", quality=92)
    with lock:
        files[key] = path
        old = [files.pop(k) for k in list(files)[:-KEEP]]
    for f in old:
        for x in (f, f + ".t.jpg", f + ".b.jpg"):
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
                got = main_thread.run_and_wait_result(draw, {**req, "prompt": (texts[i][0] if texts else req["prompt"]) + tail, "seed": seed, "subseed": sub, "subseed_strength": seeds["strength"],
                                                                 **({"halt": lambda: t["stop"] or t["skip"]} if "up" in req else {})}, what)
            finally:
                t["drawing"] = False
            name = saved
        if isinstance(got, Exception):
            raise got
        failed = getattr(sys.modules.get("networks"), "failed_networks", None) or {}
        t["warn"] = "; ".join(f"лора «{x['name']}» не подключилась: {str(failed[stem])[:120]}" for stem, x in tags if stem in failed)
        if t["stop"] or t["skip"] or not got:   # недорисованное не показываем
            continue
        key, ext, name, size = store(got, name, req["up"].get("before") if "up" in req else None)
        t["images"].append({"key": key, "w": size[0], "h": size[1], "file": f"{name}.{ext}", "seed": seed, "subseed": sub if vary else None, "seconds": round(time.time() - began, 1), "vae": what["modules"][1],
                            "loras": [{"name": x["name"], "weight": x["weight"], "model": x["model"], "version": x["version"]} for _, x in tags],
                            **({"up": req["up"]["paint" if req["up"]["brush"] else "denoise"], "how": "кисть" if req["up"]["brush"] else "улучшение"} if "up" in req else {}),
                            **({"prompt": texts[i][0], "picks": texts[i][1]} if texts else {})})


def worker():
    while True:
        k = line.get()
        t = tasks.get(k) or asks.get(k)
        if not t:
            continue
        try:
            if not t["stop"]:
                (run_ask if "ask" in t else run)(t)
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
        up = t["job"][0].get("up") or {}
        out["title"] = (up["phase"] + ", " if up.get("phase") else "") + ("Hires Fix, " if jobs > 1 and st.job_no > 0 else "") + f"шаг {min(step, steps)} из {steps}"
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
    if getattr(p, "init_images", None):       # улучшение: та же картинка, чуть резче и ярче
        from PIL import ImageEnhance
        src = p.init_images[0].convert("RGB")
        img = ImageEnhance.Color(src.filter(ImageFilter.UnsharpMask(3, 160))).enhance(1.35)
        if p.image_mask:                      # маска: меняется только она
            m = p.image_mask.convert("L")
            img = Image.composite(Image.blend(img, Image.new("RGB", img.size, "#b16286"), 0.6), src, m)
        st.job_count, st.job_no, st.sampling_steps = 1, 0, p.steps
        for s in range(p.steps):
            if st.interrupted:
                return Processed(p, [])
            time.sleep(0.25)
            st.sampling_step = s + 1
        d = ImageDraw.Draw(img)
        d.text((20, 20), f"TRAINER {img.width}x{img.height} draw {w}x{h} denoise {p.denoising_strength} steps {p.steps}", fill="white", stroke_width=2, stroke_fill="black", font_size=max(16, w // 40))
        from modules import images
        if not p.do_not_save_samples:
            images.save_image(img, p.outpath_samples, "", p.seed, p.prompt, shared.opts.samples_format, info="trainer", p=p)
        return Processed(p, [img], p.seed, "")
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
        if name not in ("app.js", "keep.js", "wild.js", "pre.js", "app.css", *ICONS):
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

    @app.post("/sud/api/source")
    async def _source(q: Request, x_sud: str = Header("")):
        from starlette.concurrency import run_in_threadpool
        if not x_sud:
            return guard(dict, x_sud)
        data = bytearray()
        async for part in q.stream():
            data += part
            if len(data) > 60 << 20:
                return JSONResponse({"error": "файл больше 60 МБ"}, 400)
        return await run_in_threadpool(guard, lambda: take(bytes(data)), x_sud)

    @app.post("/sud/api/describe")
    def _describe(p: dict = Body(...), x_sud: str = Header("")):
        return guard(lambda: ask(p), x_sud)

    @app.get("/sud/api/describe/{tid}")
    def _described(tid: str):
        t = asks.get(tid)
        return JSONResponse({k: t[k] for k in ("title", "text", "error", "done")}) if t else JSONResponse({"error": "Neo перезапускался, начни заново"}, 404)

    @app.get("/sud/api/before/{key}")
    def _before(key: str):
        path = files.get(key)
        if not path or not os.path.isfile(path + ".b.jpg"):
            return JSONResponse({"error": "картинки уже нет"}, 404)
        return FileResponse(path + ".b.jpg", headers={"Cache-Control": "private, max-age=86400"})

    @app.post("/sud/api/stop")
    def _stop(id: str = Body(...), skip: bool = Body(False), x_sud: str = Header("")):
        def go():
            t = tasks.get(id) or asks.get(id)
            if t and not t["done"]:
                t["skip" if skip else "stop"] = True
                if t.get("drawing"):          # чужое рисование из обычной вкладки не трогаем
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
