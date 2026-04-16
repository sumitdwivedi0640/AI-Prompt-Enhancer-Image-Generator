import os
import threading
from datetime import datetime

import torch
from diffusers import AutoPipelineForImage2Image, AutoPipelineForText2Image, StableDiffusionPipeline
from PIL import Image

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MODEL_ID = os.getenv("DIFFUSION_MODEL_ID", "stabilityai/sdxl-turbo")

# float16 is fast on GPU; CPU must use float32 for compatibility.
TORCH_DTYPE = torch.float16 if DEVICE == "cuda" else torch.float32
DEFAULT_STEPS = int(os.getenv("INFERENCE_STEPS", "4" if "turbo" in MODEL_ID.lower() else "12"))
DEFAULT_GUIDANCE_SCALE = float(os.getenv("GUIDANCE_SCALE", "0.0" if "turbo" in MODEL_ID.lower() else "7.5"))
DEFAULT_IMG2IMG_STRENGTH = float(os.getenv("IMG2IMG_STRENGTH", "0.65"))

STYLE_PROMPTS = {
    "cinematic": "cinematic composition, dramatic lighting, movie still, rich color grading",
    "anime": "anime style, cel shading, clean line art, vibrant palette, studio quality",
    "realistic": "photorealistic, natural lighting, highly detailed textures, professional photography",
}

# Diffusers tokenizers/pipelines are not fully thread-safe under concurrent access.
# Serialize inference calls to prevent "Already borrowed" runtime crashes.
PIPELINE_LOCK = threading.Lock()


def _load_pipeline():
    model_id_lower = MODEL_ID.lower()
    if "sdxl" in model_id_lower:
        pipeline = AutoPipelineForText2Image.from_pretrained(
            MODEL_ID,
            torch_dtype=TORCH_DTYPE,
            use_safetensors=True
        )
    else:
        pipeline = StableDiffusionPipeline.from_pretrained(
            MODEL_ID,
            torch_dtype=TORCH_DTYPE
        )

    pipeline = pipeline.to(DEVICE)
    pipeline.enable_attention_slicing()
    return pipeline


def _load_img2img_pipeline():
    model_id_lower = MODEL_ID.lower()
    if "sdxl" in model_id_lower:
        pipeline = AutoPipelineForImage2Image.from_pretrained(
            MODEL_ID,
            torch_dtype=TORCH_DTYPE,
            use_safetensors=True
        )
    else:
        # StableDiffusionImg2ImgPipeline can be resolved via AutoPipelineForImage2Image.
        pipeline = AutoPipelineForImage2Image.from_pretrained(
            MODEL_ID,
            torch_dtype=TORCH_DTYPE
        )

    pipeline = pipeline.to(DEVICE)
    pipeline.enable_attention_slicing()
    return pipeline


text2img_pipe = _load_pipeline()
img2img_pipe = _load_img2img_pipeline()
os.makedirs("outputs", exist_ok=True)


def generate_image(prompt: str, negative_prompt: str = "") -> str:
    with PIPELINE_LOCK:
        image = text2img_pipe(
            prompt,
            negative_prompt=negative_prompt if negative_prompt else None,
            num_inference_steps=DEFAULT_STEPS,
            guidance_scale=DEFAULT_GUIDANCE_SCALE
        ).images[0]

    file_name = f"generated_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}.png"
    file_path = os.path.join("outputs", file_name)
    image.save(file_path)

    return file_path


def stylize_image(input_path: str, style: str, extra_prompt: str = "") -> str:
    normalized_style = style.lower().strip()
    if normalized_style not in STYLE_PROMPTS:
        raise ValueError(f"Unsupported style: {style}")

    style_prompt = STYLE_PROMPTS[normalized_style]
    final_prompt = style_prompt if not extra_prompt else f"{style_prompt}, {extra_prompt}"

    with Image.open(input_path) as source_image:
        source = source_image.convert("RGB").resize((1024, 1024))
    with PIPELINE_LOCK:
        image = img2img_pipe(
            prompt=final_prompt,
            image=source,
            strength=DEFAULT_IMG2IMG_STRENGTH,
            num_inference_steps=DEFAULT_STEPS,
            guidance_scale=DEFAULT_GUIDANCE_SCALE
        ).images[0]

    file_name = f"styled_{normalized_style}_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}.png"
    file_path = os.path.join("outputs", file_name)
    image.save(file_path)
    return file_path