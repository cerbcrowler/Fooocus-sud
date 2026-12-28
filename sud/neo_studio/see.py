"""Описать картинку словами. У Krea 2 энкодер промпта это Qwen3-VL: он умеет видеть, но Neo берёт из него только «понимание» текста.
Здесь недостающее: слово за словом, через те же слои и ту же память видеокарты, вторую модель не грузим."""

ASK = ("Describe this image as a prompt for an image generator, in English, as one paragraph of 60 to 110 words. "
       "Start with the main subject. Cover appearance, clothing, pose, expression, background, lighting, colors and the photo or art style. "
       "State only what is visible. No introduction, no lists, no comments.")
IMAGE, END = 151655, (151645, 151643)         # <|image_pad|>, <|im_end|> и <|endoftext|>


def write(clip, ids, image, limit=220, stop=lambda: False, end=END, image_id=IMAGE, penalty=1.05, say=lambda n: None):
    """clip: SDClipModel из Neo; ids: токены с местом под картинку; image: [1, h, w, 3] от 0 до 1. Отдаёт номера новых токенов."""
    import torch
    from backend.nn.llm.llama import attention_function, precompute_freqs_cis
    net = clip.transformer
    core, c, emb = net.model, net.model.config, net.get_input_embeddings()
    dev = emb.weight.device
    x, _, _, info = clip.process_tokens([[{"type": "image", "data": image} if i == image_id else i for i in ids]], dev)
    pos, seen, deep = net.build_image_inputs(x, info)
    # выходной слой у 4B общий со словарём; таблицу берём через сам слой, чтобы сжатие int8 раскрыл Neo
    n, half = emb.weight.shape[0], torch.float16 if dev.type == "cuda" else torch.float32
    table = torch.cat([emb(torch.arange(a, min(a + 16384, n), device=dev)).to(half) for a in range(0, n, 16384)])
    past, out, at = [()] * len(core.layers), [], int(pos.max()) + 1
    for step in range(limit):
        if stop():
            break
        say(step)
        rope = precompute_freqs_cis(c.head_dim, pos, c.rope_theta, c.rope_scale, c.rope_dims, interleaved_mrope=getattr(c, "interleaved_mrope", False), device=dev)
        size = x.shape[1]
        mask = torch.full((size, size), torch.finfo(x.dtype).min / 4, dtype=x.dtype, device=dev).triu_(1) if size > 1 else None
        for i, layer in enumerate(core.layers):
            x, past[i] = layer(x=x, attention_mask=mask, freqs_cis=rope, optimized_attention=attention_function, past_key_value=past[i])
            if not step and deep is not None and i < len(deep):
                x[seen] = x[seen] + deep[i].to(x)
        last = core.norm(x[:, -1:])[0, 0].float()
        score = torch.cat([part.float() @ last for part in table.split(16384)])
        if out and penalty != 1:              # чтобы не зациклился на одном слове
            used = torch.tensor(sorted(set(out)), device=dev)
            score[used] = torch.where(score[used] > 0, score[used] / penalty, score[used] * penalty)
        tok = int(score.argmax())
        if tok in end:
            break
        out.append(tok)
        x = emb(torch.tensor([[tok]], device=dev)).to(torch.float32)
        pos = torch.full((3, 1), at + step, device=dev, dtype=pos.dtype)
    return out


def describe(engine, picture, stop=lambda: False, say=lambda n: None):
    """engine: загруженная Krea 2 (shared.sd_model); picture: PIL."""
    import numpy as np
    import torch
    from backend import memory_management
    eng = engine.text_processing_engine_qwen
    picture = picture.convert("RGB")
    picture.thumbnail((1024, 1024))
    with torch.inference_mode():
        memory_management.load_model_gpu(engine.forge_objects.clip.patcher)
        tok = eng.tokenizer.tokenizer
        ids = tok(f"<|im_start|>user\n<|vision_start|><|image_pad|><|vision_end|>{ASK}<|im_end|>\n<|im_start|>assistant\n")["input_ids"]
        image = torch.from_numpy(np.asarray(picture).astype("float32") / 255)[None]
        return " ".join(tok.decode(write(eng.text_encoder, ids, image, stop=stop, say=say), skip_special_tokens=True).split())
