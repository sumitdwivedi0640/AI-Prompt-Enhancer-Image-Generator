import os
import shutil
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel
from app.services.llm_service import enhance_prompt
from app.services.diffusion_service import STYLE_PROMPTS, generate_image, stylize_image
from app.services.history_service import append_history, get_history

router = APIRouter()


class PromptRequest(BaseModel):
    prompt: str


@router.post("/")
def generate(request: PromptRequest):
    enhanced_prompt, negative_prompt, llm_provider = enhance_prompt(request.prompt)

    original_image_path = generate_image(request.prompt)
    enhanced_image_path = generate_image(enhanced_prompt, negative_prompt=negative_prompt)

    original_image_url = f"/outputs/{os.path.basename(original_image_path)}"
    enhanced_image_url = f"/outputs/{os.path.basename(enhanced_image_path)}"

    response_payload = {
        "original_prompt": request.prompt,
        "enhanced_prompt": enhanced_prompt,
        "negative_prompt": negative_prompt,
        "llm_provider": llm_provider,
        "model_id": os.getenv("DIFFUSION_MODEL_ID", "stabilityai/sdxl-turbo"),
        "settings": {
            "inference_steps": int(os.getenv("INFERENCE_STEPS", "4")),
            "guidance_scale": float(os.getenv("GUIDANCE_SCALE", "0.0")),
        },
        "images": {
            "original_path": original_image_path,
            "enhanced_path": enhanced_image_path,
            "original_url": original_image_url,
            "enhanced_url": enhanced_image_url,
        },
        "image_path": enhanced_image_path,
        "image_url": enhanced_image_url,
    }
    append_history(
        {
            "type": "text2img",
            "style": None,
            "original_prompt": request.prompt,
            "enhanced_prompt": enhanced_prompt,
            "negative_prompt": negative_prompt,
            "llm_provider": llm_provider,
            "images": {
                "original_url": original_image_url,
                "enhanced_url": enhanced_image_url,
            },
        }
    )
    return response_payload


@router.post("/style-transfer")
def style_transfer(
    image: UploadFile = File(...),
    style: str = Form(...),
    extra_prompt: str = Form(default="")
):
    normalized_style = style.lower().strip()
    if normalized_style not in STYLE_PROMPTS:
        raise HTTPException(status_code=400, detail=f"Style must be one of: {', '.join(STYLE_PROMPTS.keys())}")

    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image")

    extension = os.path.splitext(image.filename or "")[1] or ".png"
    input_file_name = f"upload_{uuid4().hex}{extension}"
    input_path = os.path.join("outputs", input_file_name)

    try:
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        styled_image_path = stylize_image(input_path=input_path, style=normalized_style, extra_prompt=extra_prompt)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Style transfer failed: {exc}") from exc
    finally:
        image.file.close()

    response_payload = {
        "style": normalized_style,
        "input_image_url": f"/outputs/{os.path.basename(input_path)}",
        "styled_image_url": f"/outputs/{os.path.basename(styled_image_path)}",
        "styled_image_path": styled_image_path,
    }
    append_history(
        {
            "type": "img2img-single",
            "style": normalized_style,
            "input_image_url": response_payload["input_image_url"],
            "outputs": [{"style": normalized_style, "url": response_payload["styled_image_url"]}],
        }
    )
    return response_payload


@router.post("/style-transfer/batch")
def style_transfer_batch(
    image: UploadFile = File(...),
    extra_prompt: str = Form(default="")
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image")

    extension = os.path.splitext(image.filename or "")[1] or ".png"
    input_file_name = f"upload_{uuid4().hex}{extension}"
    input_path = os.path.join("outputs", input_file_name)

    try:
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        outputs = []
        for style_name in STYLE_PROMPTS:
            styled_path = stylize_image(input_path=input_path, style=style_name, extra_prompt=extra_prompt)
            outputs.append(
                {
                    "style": style_name,
                    "styled_image_url": f"/outputs/{os.path.basename(styled_path)}",
                    "styled_image_path": styled_path,
                }
            )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Batch style transfer failed: {exc}") from exc
    finally:
        image.file.close()

    response_payload = {
        "input_image_url": f"/outputs/{os.path.basename(input_path)}",
        "outputs": outputs,
    }
    append_history(
        {
            "type": "img2img-batch",
            "style": "all",
            "input_image_url": response_payload["input_image_url"],
            "outputs": [{"style": item["style"], "url": item["styled_image_url"]} for item in outputs],
        }
    )
    return response_payload


@router.get("/history")
def history(limit: int = Query(default=100, ge=1, le=500)):
    return {"items": get_history(limit=limit)}
