"""Заглушка API для разработки нового интерфейса без Colab: python sud/webui2/mock_server.py [порт]
Открывать http://localhost:7899/sud/ — ответы похожи на настоящий sud/api.py, «картинки» — SVG-градиенты.
Только стандартная библиотека.
"""

import json
import os
import random
import sys
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
TASKS = {}
STATE = {
    "models": ["redcraftHybridH3A2A_illust3relustion.safetensors", "epicrealismXL_pureFix.safetensors", "juggernautXL_v9.safetensors"],
    "loras": ["TECH/TECH-dmd2_sdxl_4step_lora_fp16.safetensors", "AGE/age_slider.safetensors",
              "SLIDERS/W-body_weight_slider_v1.safetensors", "STYLE/0-shiny_nai_pdxl.safetensors"],
    "lora_slots": 3, "lora_min": -5, "lora_max": 5,
    "samplers": ["euler", "euler_ancestral", "dpmpp_2m", "dpmpp_sde_gpu", "lcm", "tcd", "er_sde", "seeds_2"],
    "schedulers": ["normal", "karras", "sgm_uniform", "simple", "lcm", "tcd", "beta", "kl_optimal"],
    "aspects": ["704×1408", "832×1216", "896×1152", "1024×1024", "1152×896", "1216×832", "1344×768"],
    "performances": ["Quality", "Speed", "Extreme Speed", "Lightning", "Hyper-SD"],
    "output_formats": ["png", "jpeg", "webp"], "max_images": 8,
    "defaults": {"model": "redcraftHybridH3A2A_illust3relustion.safetensors",
                 "loras": [[True, "TECH/TECH-dmd2_sdxl_4step_lora_fp16.safetensors", 1.0]],
                 "sampler": "lcm", "scheduler": "sgm_uniform", "steps": 6, "cfg": 1.0, "sharpness": 5.0,
                 "aspect": "1024×1024", "performance": "Speed", "output_format": "png", "image_number": 1, "negative": ""},
    "auto_translate": True,
    "sys": {"gpu": "Tesla T4", "vram_used": 9.6e9, "vram_total": 15.8e9, "ram_used": 7.1e9, "ram_total": 13.6e9, "uptime": 8000},
    "inpaint_modes": {"replace": {"strength": 1.0, "field": 0.618}, "detail": {"strength": 0.5, "field": 0.0}, "modify": {"strength": 1.0, "field": 0.0}},
    "ip": {"types": ["ImagePrompt", "PyraCanny", "CPDS", "OpenPose", "FaceSwap"], "slots": 4,
           "defaults": {"ImagePrompt": [0.5, 0.6], "FaceSwap": [0.9, 0.75], "PyraCanny": [0.5, 1.0], "CPDS": [0.5, 1.0], "OpenPose": [0.8, 0.9]}},
    "sampling_presets": [
        {"name": "LCM/SGM_6", "sampler": "lcm", "scheduler": "sgm_uniform", "cfg": 1.0, "steps": 6, "sharpness": 5.0, "note": "как старый DMD2, но быстрее"},
        {"name": "TCD/TCD_6", "sampler": "tcd", "scheduler": "tcd", "cfg": 1.0, "steps": 6, "sharpness": 5.0, "note": "максимум текстуры"},
        {"name": "SEEDS/Beta_4", "sampler": "seeds_2", "scheduler": "beta", "cfg": 1.0, "steps": 4, "sharpness": 5.0, "note": "самая чистая"},
    ],
    "lora_presets": [
        {"name": "Test1", "loras": [{"name": "TECH/TECH-dmd2_sdxl_4step_lora_fp16.safetensors", "weight": 1.0, "enabled": True},
                                    {"name": "AGE/age_slider.safetensors", "weight": -2.0, "enabled": True},
                                    {"name": "SLIDERS/W-body_weight_slider_v1.safetensors", "weight": -2.0, "enabled": True}]},
        {"name": "Shiny", "loras": [{"name": "TECH/TECH-dmd2_sdxl_4step_lora_fp16.safetensors", "weight": 1.0, "enabled": True},
                                    {"name": "STYLE/0-shiny_nai_pdxl.safetensors", "weight": 1.0, "enabled": True}]},
    ],
    "queue": 0, "busy": False, "sec_per_image": 7.4,
}


EMB = {"folder": "/content/drive/MyDrive/FOOOCUS-SUD/models/embeddings", "message": "", "recent": ["skin_detail"],
       "items": [{"name": n, "folder": f, "neg": neg, "neg_auto": True, "fav": fav, "sdxl": sd, "thumb": None,
                  "tags": [], "note": "", "weight": 1.0, "own": None, "civitai": False}
                 for n, f, neg, fav, sd in [
                     ("skin_detail", "DETAILERS", False, True, True), ("eyes_hd", "DETAILERS", False, False, True),
                     ("unaestheticXL", "!MAIN-NEGS", True, True, True), ("negativeXL_D", "!MAIN-NEGS", True, False, True),
                     ("cinematic_v2", "STYLES", False, False, True), ("film_grain", "STYLES", False, False, True),
                     ("old_sd15_emb", "OTHER", False, False, False), ("random_emb", "", False, False, None)]]}


LRS = {"recent": [], "catalog_at": 1797770000, "message": "", "pv_default": "portrait photo of a woman, upper body, looking at camera, natural light", "items": [
    {"name": n, "folder": n.rpartition("/")[0], "file": n.rpartition("/")[2][:-12], "src": src, "title": t, "version": v, "base": b, "family": fam,
     "trained": tr, "ctags": ct, "creator": "author" if src == "civitai" else "", "likes": lk, "downloads": dl, "mid": 100 + i, "vid": 900 + i,
     "pv": [f"ABCDEF{i:06d}_{k}.jpg" for k in range(npv)], "fav": False, "tags": [], "note": "", "weight": 1.0, "own": [], "pvp": "", "pvt": None}
    for i, (n, src, t, v, b, fam, tr, ct, lk, dl, npv) in enumerate([
        ("STYLE/film_look_xl.safetensors", "civitai", "Film Look XL", "v2", "SDXL 1.0", "SDXL", ["filmlook"], ["photo", "film", "style"], 120, 4000, 3),
        ("STYLE/watercolor_il.safetensors", "civitai", "Watercolor Dream", "Illustrious v1", "Illustrious", "Illustrious", ["watercolor", "wet paint"], ["art", "watercolor"], 50, 900, 3),
        ("CHAR/knight_pony.safetensors", "civitai", "Armored Knight", "Pony", "Pony", "Pony", [], ["armor", "fantasy"], 10, 300, 2),
        ("TECH/detail_slider.safetensors", "file", "detail_slider", "", "sdxl_base_v1-0", "SDXL", [], [], None, None, 0),
        ("OLD/sd15_thing.safetensors", "file", "", "", "stable-diffusion-v1/lora", "SD1.5", [], [], None, None, 0),
        ("mystery.safetensors", "none", "", "", "", "", [], [], None, None, 0),
    ])]}
RF = {"n": 0}
CV = {"n": 0}
LR_INFO = {"desc": "Как пользоваться:\n• вес 0.6–0.9\n• триггер filmlook\n\nЛучше всего с реалистичными моделями.", "vdesc": "Версия 2: мягче цвет.",
           "nsfw": False, "file_tags": ["1girl", "red dress", "outdoors"], "file_base": "", "error": ""}


SCN = [{"name": "Лофт, кирпич", "kind": "loc", "prompt": "industrial loft, exposed brick wall, large steel windows", "light": "soft window light", "negative": "", "note": "индустриальный", "preview": None},
       {"name": "Неон ночью", "kind": "light", "prompt": "", "light": "neon lights at night, magenta and cyan rim light", "negative": "daylight", "note": "киберпанк", "preview": None}]
MMD = {"kind": "CHECKPOINTS", "categories": ["", "Реализм", "Illustrious"], "disk": {"used": 69e9, "total": 112e9}, "catalog": "/content/drive/MyDrive/FOOOCUS-SUD/links.txt", "message": "",
       "items": [
           {"url": "https://hf/a/NovaRealityILV91.safetensors", "file": "NovaRealityILV91.safetensors", "title": "NovaReality IL v9.1", "category": "Illustrious", "note": "мой основной", "autoload": True, "status": "local", "size": 6.9e9, "done": 0, "speed": 0, "error": "", "drive": False},
           {"url": "https://hf/a/redcraftHybridH3A2A_illust3relustion.safetensors", "file": "redcraftHybridH3A2A_illust3relustion.safetensors", "title": "redcraft Hybrid", "category": "Реализм", "note": "", "autoload": True, "status": "local", "size": 6.6e9, "done": 0, "speed": 0, "error": "", "drive": False},
           {"url": "https://hf/a/Juggernaut_XIII.safetensors", "file": "Juggernaut_XIII.safetensors", "title": "Juggernaut XIII", "category": "Реализм", "note": "", "autoload": False, "status": "none", "size": 6.6e9, "done": 0, "speed": 0, "error": "", "drive": False},
           {"url": "", "file": "CyberRealisticXLPlay_V10.0_FP16.safetensors", "title": "CyberRealisticXLPlay_V10.0_FP16", "category": None, "note": "", "autoload": False, "status": "local", "size": 6.9e9, "done": 0, "speed": 0, "error": "", "drive": True}]}
BANK = [{"name": "Стоит прямо", "note": "", "w": 1024, "h": 1024, "photo": None, "people": [{"body": [[.5, .2], [.5, .3], [.42, .31], [.38, .45], [.36, .58], [.58, .31], [.62, .45], [.64, .58],
          [.45, .58], [.44, .75], [.44, .92], [.55, .58], [.56, .75], [.56, .92], [.48, .19], [.52, .19], [.46, .2], [.54, .2]], "left_hand": None, "right_hand": None, "face": None}]}]
SETT = {
    "values": {"sud_info_plate": True, "sud_notify_sound": True, "sud_translate_engine": "deepl", "sud_auto_translate": True,
               "default_max_lora_number": 5, "default_loras_min_weight": -2, "default_loras_max_weight": 2,
               "default_max_image_number": 32, "default_prompt_negative": "embedding:unaestheticXL",
               "sud_prefetch_groups": ["inpaint", "image_prompt", "control", "describe", "enhance", "speed_loras", "upscale"]},
    "groups": [{"id": g, "name": n, "mb": mb, "status": st, "files": [g + ".bin"]} for g, n, mb, st in [
        ("inpaint", "Inpaint / Outpaint (v2.6)", 1263, "done"), ("image_prompt", "Image Prompt и FaceSwap (IP-Adapter)", 3813, "none"),
        ("control", "Canny и CPDS", 754, "done"), ("pose", "OpenPose: ControlNet поз (xinsir) + DWPose", 2853, "done"),
        ("describe", "Describe (BLIP и теги для аниме)", 1495, "partial"), ("enhance", "Enhance-маски (SAM base + GroundingDINO)", 1018, "partial"),
        ("speed_loras", "Ускоряющие LoRA (Extreme Speed, Lightning, Hyper-SD)", 1500, "none"), ("upscale", "Upscale / Variation", 32, "done")]],
    "prefetch_running": False, "log": ["20:07:12 ✅ inpaint_v26.fooocus.patch (1262 МБ за 14 с)", "20:07:40 🏁 Готово за 41 с: скачано 5, ошибок 0"],
    "restart_keys": ["default_max_lora_number", "default_loras_min_weight", "default_loras_max_weight", "default_max_image_number"],
}


def _svg(seed, w=1024, h=1024):
    r = random.Random(seed)
    c1 = "#%02x%02x%02x" % (r.randint(120, 230), r.randint(60, 160), r.randint(20, 120))
    c2 = "#%02x%02x%02x" % (r.randint(200, 250), r.randint(190, 240), r.randint(150, 210))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></linearGradient></defs>'
            f'<rect width="100%" height="100%" fill="url(#g)"/><circle cx="{w/2}" cy="{h*0.42}" r="{w*0.18}" fill="#f2d5b8" opacity=".9"/>'
            f'<text x="20" y="{h-24}" font-family="sans-serif" font-size="28" fill="#1d2021">заглушка · seed {seed}</text></svg>')


class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else (json.dumps(body, ensure_ascii=False) if ctype == "application/json" else body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass

    def do_GET(self):
        p = self.path.split("?")[0]
        if p in ("/", "/sud"):
            self.send_response(302); self.send_header("Location", "/sud/"); self.end_headers(); return
        if p == "/sud/":
            return self._send(200, open(os.path.join(HERE, "index.html"), "rb").read(), "text/html")
        if p.startswith("/sud/static/"):
            name = p[len("/sud/static/"):]
            path = os.path.join(HERE, name)
            if not os.path.isfile(path):
                return self._send(404, {"error": "нет"})
            ctype = {"js": "application/javascript", "css": "text/css"}.get(name.rsplit(".", 1)[-1], "application/octet-stream")
            return self._send(200, open(path, "rb").read(), ctype)
        if p == "/sud/api/state":
            return self._send(200, STATE)
        if p.startswith("/sud/api/task/"):
            t = TASKS.get(p.rsplit("/", 1)[-1])
            if not t:
                return self._send(404, {"error": "нет такой задачи"})
            el = time.time() - t["start"]
            total = 2.5 * t["n"]
            pct = min(100, int(el / total * 100))
            out = {"id": t["id"], "seed": t["seed"], "percent": pct, "title": f"Шаг {min(6, int(pct / 16) + 1)}/6 …",
                   "done": pct >= 100 or t.get("stop"), "images": [], "seconds": round(el, 1)}
            if out["done"]:
                out["images"] = [f"{t['seed'] + t.get('alt', 0) + i}" for i in range(t["n"])]
                out["names"] = [time.strftime("%Y-%m-%d_%H-%M-%S") + f"_{(t['seed'] + i) % 10000:04d}.svg" for i in range(t["n"])]
            return self._send(200, out)
        if p == "/sud/api/embeddings":
            return self._send(200, EMB)
        if p == "/sud/api/loras":
            return self._send(200, LRS)
        if p == "/sud/api/loras/civitai":
            CV["n"] += 1
            st = "done" if CV["n"] > 4 else "upload"
            return self._send(200, {"running": st != "done", "stage": st, "done": min(CV["n"], 4) * 50 * 2**20, "size": 218 * 2**20, "rel": CV.get("rel", ""), "skipped": False, "error": ""})
        if p == "/sud/api/loras/refresh":
            RF["n"] += 1
            done = RF["n"] > 3
            return self._send(200, {"running": not done, "msg": f"каталог civitai: {min(RF['n'], 2)} из 2", "new": ["NEW/a.safetensors", "NEW/b.safetensors"] if done else [],
                                    "gone": [], "catalog": {"total": 8, "civitai": 3} if done else None, "error": ""})
        if p == "/sud/api/loras/info":
            from urllib.parse import parse_qs, urlparse
            name = parse_qs(urlparse(self.path).query).get("name", [""])[0]
            it = next((x for x in LRS["items"] if x["name"] == name), {"pv": []})
            return self._send(200, dict(LR_INFO, name=name, previews=[{"file": f, "prompt": f"photo of a woman, {name}, example {k}", "negative": "", "w": 832, "h": 1216}
                                                                    for k, f in enumerate(it["pv"])]))
        if p.startswith("/sud/api/loras/preview/"):
            return self._send(200, _svg(sum(map(ord, p)) * 7, 600, 800), "image/svg+xml")
        if p == "/sud/api/settings":
            return self._send(200, SETT)
        if p == "/sud/api/posebank":
            return self._send(200, {"poses": BANK})
        if p == "/sud/api/scenes":
            return self._send(200, {"scenes": SCN, "llm": {"model": "deepseek/deepseek-v4.1-flash-1017", "has_key": True, "instr": {"loc": "You write LOCATION…", "light": "You write LIGHTING…"}}})
        if p == "/sud/api/llm/models":
            return self._send(200, {"model": "deepseek/deepseek-v4.1-flash-1017", "has_key": True, "models": [{"id": "deepseek/deepseek-v4.1-flash-1017", "free": True}, {"id": "openai/gpt-5-mini", "free": False}]})
        if p == "/sud/api/models":
            for x in MMD["items"]:
                if x["status"] == "downloading":
                    x["done"] = min(x["size"], x["done"] + x["size"] * 0.2); x["speed"] = 85e6
                    if x["done"] >= x["size"]: x["status"] = "local"
            return self._send(200, MMD)
        if p.startswith("/sud/api/image/"):
            return self._send(200, _svg(int(k) if (k := p.rsplit("/", 1)[-1]).isdigit() else int(k[1:9], 16)), "image/svg+xml")
        return self._send(404, {"error": "нет"})

    def do_POST(self):
        p = self.path.split("?")[0]
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0)
        try:
            body = json.loads(raw or b"{}")
        except ValueError:
            body = {}   # картинка в /upload
        if p == "/sud/api/generate":
            seed = int(body["seed"]) if str(body.get("seed") or "").isdigit() else random.randint(0, 10**9)
            tid = uuid.uuid4().hex
            TASKS[tid] = {"id": tid, "seed": seed, "n": int(body.get("image_number", 1)), "start": time.time(),
                          "alt": 500 if "embedding:" in str(body.get("prompt", "")) + str(body.get("negative", "")) else 0}
            print("generate:", {k: body[k] for k in ("prompt", "negative", "image_number", "sampler", "scheduler", "steps", "cfg", "aspect", "loras", "camera", "ip") if k in body}, flush=True)
            return self._send(200, {"id": tid, "seed": seed, "eta": 7.4})
        if p.endswith("/stop"):
            t = TASKS.get(p.split("/")[-2])
            if t:
                t["stop"] = True
            return self._send(200, {"ok": True})
        if p == "/sud/api/presets/order":
            key = {"sampling": "sampling_presets", "loras": "lora_presets"}[body["kind"]]
            by = {x["name"]: x for x in STATE[key]}
            STATE[key] = [by.pop(n) for n in body["names"] if n in by] + list(by.values())
            return self._send(200, {"ok": True, "presets": STATE[key]})
        if p == "/sud/api/upload":
            if "from" in body:
                return self._send(200, {"key": body["from"], "w": 1024, "h": 1024})
            return self._send(200, {"key": "u" + uuid.uuid4().hex[:16], "w": 800, "h": 600})
        if p == "/sud/api/pose":
            if body.get("op") == "detect":
                return self._send(200, {"w": 1024, "h": 1024, "poses": [{"body": [[.5, .2], [.5, .3], [.42, .31], [.38, .45], None, [.58, .31], [.62, .45], [.64, .58],
                                                                                    [.45, .58], [.44, .75], [.44, .92], [.55, .58], [.56, .75], None, [.48, .19], [.52, .19], None, [.54, .2]],
                                                                           "left_hand": None, "right_hand": None, "face": None}]})
            return self._send(200, {"key": "u" + uuid.uuid4().hex[:16]})
        if p == "/sud/api/scenes":
            L, name, op = SCN, body.get("name"), body.get("op")
            if op == "delete":
                SCN[:] = [s for s in L if s["name"] != name]
            elif op == "save":
                old = body.get("old")
                item = {k: body.get(k) for k in ("name", "kind", "prompt", "light", "negative", "note")}
                item["preview"] = None
                i = next((k for k, s in enumerate(L) if s["name"] == (old or None)), -1)
                if i >= 0: L[i] = item
                elif any(s["name"] == name for s in L): return self._send(400, {"error": f"Сцена «{name}» уже есть"})
                else: L.append(item)
            return self._send(200, {"ok": True, "scenes": SCN})
        if p == "/sud/api/llm/scene":
            time.sleep(1)
            if body.get("kind") == "light":
                return self._send(200, {"name": "Золотой час", "prompt": "", "light": "warm golden hour sunlight from the side, long soft shadows, amber tones", "negative": "", "note": "тёплые портреты", "model": "deepseek/deepseek-v4.1-flash-1017", "seconds": 1.2})
            return self._send(200, {"name": "Деревенская кухня, туман", "prompt": "rustic farmhouse kitchen, worn wooden table, linen curtains, copper pots, foggy window", "light": "soft diffused morning light, gentle shadows", "negative": "modern appliances", "note": "уют, утро", "model": "deepseek/deepseek-v4.1-flash-1017", "seconds": 2.3})
        if p == "/sud/api/models":
            it = next((x for x in MMD["items"] if x["url"] and x["url"] == body.get("url")), None)
            op = body.get("op")
            if op == "download" and it: it.update(status="downloading", done=0)
            elif op == "cancel" and it: it.update(status="none")
            elif op == "autoload" and it: it["autoload"] = bool(body.get("on"))
            elif op in ("title", "note", "category") and it: it[op] = body.get(op)
            elif op == "remove" and it: MMD["items"].remove(it)
            elif op == "delete":
                x = next((x for x in MMD["items"] if x["file"] == body.get("file")), None)
                if x: x["status"] = "none"
            elif op == "add_category": MMD["categories"].append(body.get("category"))
            elif op in ("reorder", "move"):
                if op == "move" and it: it["category"] = body.get("category", "")
                want = {u: i for i, u in enumerate(body.get("urls") or [])}
                MMD["items"].sort(key=lambda x: (0, want[x["url"]]) if x["url"] in want else (1, 0))
            elif op == "add": MMD["items"].append({"url": body["url"], "file": body["url"].rsplit("/", 1)[-1], "title": body.get("title") or body["url"].rsplit("/", 1)[-1], "category": body.get("category", ""), "note": "", "autoload": bool(body.get("star")), "status": "downloading" if body.get("download_now") else "none", "size": 6.6e9, "done": 0, "speed": 0, "error": "", "drive": False})
            print("models:", op, body.get("url") or body.get("file") or "")
            return self._send(200, dict(MMD, message="ok: " + str(op)))
        if p == "/sud/api/posebank":
            L, name, op = BANK, body.get("name"), body.get("op")
            if op == "delete":
                BANK[:] = [b for b in L if b["name"] != name]
            elif op == "save":
                old = body.get("old")
                item = {k: body.get(k) for k in ("name", "note", "people", "w", "h", "photo")}
                i = next((k for k, b in enumerate(L) if b["name"] == (old or None)), -1)
                if i >= 0:
                    L[i] = item
                elif any(b["name"] == name for b in L):
                    return self._send(400, {"error": f"Поза «{name}» уже есть"})
                else:
                    L.append(item)
            return self._send(200, {"ok": True, "poses": BANK})
        if p == "/sud/api/settings":
            SETT["values"].update(body.get("values") or {})
            print("settings:", body.get("values"))
            return self._send(200, dict(SETT, saved=True, restart=[k for k in body.get("values") or {} if k in SETT["restart_keys"]]))
        if p == "/sud/api/restart":
            return self._send(200, {"ok": True})
        if p == "/sud/api/prefetch":
            SETT["prefetch_running"] = True
            return self._send(200, {"ok": True})
        if p == "/sud/api/presets":
            key = {"sampling": "sampling_presets", "loras": "lora_presets"}[body["kind"]]
            L, name, op = STATE[key], body.get("name"), body.get("op")
            i = next((k for k, x in enumerate(L) if x["name"] == name), -1)
            if op == "add":
                if not name or i >= 0:
                    return self._send(400, {"error": f"Пресет «{name}» уже есть" if name else "Введи название пресета"})
                L.append({"name": name, "note": body.get("note", ""), **body["values"]})
            elif i < 0:
                return self._send(400, {"error": f"Пресета «{name}» нет"})
            elif op == "update":
                L[i].update(body["values"])
            elif op == "edit":
                L[i]["name"] = body.get("new") or name
                L[i]["note"] = body.get("note", L[i].get("note", ""))
            elif op == "delete":
                del L[i]
            print("presets:", op, name, body.get("new", ""))
            return self._send(200, {"ok": True, "presets": L})
        if p == "/sud/api/loras":
            it = next((x for x in LRS["items"] if x["name"] == body.get("name")), None)
            op = body.get("op")
            for x in LRS["items"]:
                if op == "fav" and x["name"] in (body.get("names") or [body.get("name")]):
                    x["fav"] = bool(body.get("on"))
                if op == "tag" and x["name"] in (body.get("names") or []):
                    t = " ".join(str(body.get("tag", "")).split()).lower()
                    x["tags"] = [y for y in x["tags"] if y != t] + ([t] if body.get("on") else [])
            if it and op == "meta":
                it.update(tags=[str(t).lower() for t in body.get("tags") or []], note=body.get("note") or "", weight=float(body.get("weight", 1)))
            if it and op == "own_drop":
                it["own"] = []
            if it and op == "meta" and "pv_prompt" in body:
                it.update(pvp=body.get("pv_prompt") or "", pvt=body.get("pv_trig"))
            if it and op == "used":
                LRS["recent"] = [it["name"]] + [r for r in LRS["recent"] if r != it["name"]]
            return self._send(200, LRS)
        if p == "/sud/api/loras/civitai":
            if body.get("op") == "resolve":
                return self._send(200, {"model": "Cosplay Costumes [SDXL & Flux]", "type": "LORA", "lora": True, "creator": "author", "nsfw": False, "chosen": 295907,
                                        "versions": [{"id": 295907, "name": "Pennywise [SDXL]", "base": "SDXL 1.0", "file": "Dollskill_Pennywise.safetensors", "size": 218 * 2**20, "trained": ["Dollskill"], "image": None},
                                                     {"id": 9, "name": "Pennywise [Flux]", "base": "Flux.1 D", "file": "pw_flux.safetensors", "size": 300 * 2**20, "trained": [], "image": None}]})
            CV["n"] = 0
            CV["rel"] = (body.get("folder") + "/" if body.get("folder") else "") + "Dollskill_Pennywise.safetensors"
            LRS["items"].append(dict(LRS["items"][0], name=CV["rel"], folder=body.get("folder") or "", file="Dollskill_Pennywise", title="Cosplay Costumes", pv=[], own=[]))
            return self._send(200, {"running": True, "stage": "download", "done": 0, "size": 0, "rel": ""})
        if p == "/sud/api/loras/refresh":
            RF["n"] = 0
            return self._send(200, {"running": True, "msg": "смотрю Drive…"})
        if p == "/sud/api/loras/own":
            it = next((x for x in LRS["items"] if x["name"] == body.get("name")), None)
            it.update(own=["image/" + k for k in body["keys"]], pvp=body.get("prompt") or "", pvt=body.get("trig"))
            return self._send(200, LRS)
        if p == "/sud/api/embeddings/own":
            it = next((x for x in EMB["items"] if x["name"] == body.get("name")), None)
            it["own"] = {"prompt": body.get("prompt", ""), "shots": [{"img": "image/" + x["key"], "base": "image/" + x["base"] if x.get("base") else None,
                                                                      "label": x.get("label", "")} for x in body["shots"]]}
            return self._send(200, EMB)
        if p == "/sud/api/embeddings":
            it = next((x for x in EMB["items"] if x["name"] == body.get("name")), None)
            op = body.get("op")
            for x in EMB["items"]:
                if op == "fav" and x["name"] in (body.get("names") or []):
                    x["fav"] = bool(body.get("on"))
                if op == "tag" and x["name"] in (body.get("names") or []):
                    t = " ".join(str(body.get("tag", "")).split()).lower()
                    x["tags"] = [y for y in x["tags"] if y != t] + ([t] if body.get("on") else [])
                if op == "rename_tag" and body.get("tag") in x["tags"]:
                    new = " ".join(str(body.get("new", "")).split()).lower()
                    x["tags"] = list(dict.fromkeys(new if y == body["tag"] else y for y in x["tags"] if new or y != body["tag"]))
            if it and op == "own_drop":
                it["own"] = None
            if it and op == "meta":
                it.update(tags=list(dict.fromkeys(" ".join(str(t).split()).lower() for t in body.get("tags") or [] if str(t).strip())),
                          note=str(body.get("note") or "").strip(), weight=round(float(body.get("weight", 1)), 2))
            if it and body.get("op") == "fav":
                it["fav"] = bool(body.get("on"))
            if it and body.get("op") == "neg":
                it["neg"] = bool(body.get("on"))
            if it and body.get("op") == "used":
                EMB["recent"] = [it["name"]] + [r for r in EMB["recent"] if r != it["name"]][:9]
            return self._send(200, EMB)
        if p == "/sud/api/translate":
            return self._send(200, {"text": "[перевод-заглушка] " + body.get("text", ""), "engine": "mock", "warn": ""})
        return self._send(404, {"error": "нет"})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 7899
    print(f"Заглушка нового интерфейса: http://localhost:{port}/sud/")
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
