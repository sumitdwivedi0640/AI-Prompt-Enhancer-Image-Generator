# AI Prompt Enhancer + Image Generator

End-to-end GenAI app with:
- FastAPI backend
- Ollama-based prompt enhancement (with fallback)
- Diffusers image generation (default `stabilityai/sdxl-turbo`)
- React + Tailwind frontend for before/after comparison

Repository: [github.com/sumitdwivedi0640/AI-Prompt-Enhancer-Image-Generator](https://github.com/sumitdwivedi0640/AI-Prompt-Enhancer-Image-Generator)

## Backend setup

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Optional environment variables:
- `DIFFUSION_MODEL_ID` (default: `stabilityai/sdxl-turbo`)
- `INFERENCE_STEPS` (default: `4`)
- `GUIDANCE_SCALE` (default: `0.0`)
- `OLLAMA_BASE_URL` (default: `http://localhost:11434`)
- `OLLAMA_MODEL` (default: `mistral`)
- `CORS_ALLOW_ORIGINS` (default: `*`)

## Ollama setup

Install and run Ollama, then pull a model:

```bash
ollama pull mistral
ollama serve
```

If Ollama is unavailable, backend auto-falls back to rule-based enhancement.

## Frontend setup

```bash
cd frontend
npm install
npm run dev
```

Optional frontend env:
- `VITE_API_BASE_URL` (default: `http://127.0.0.1:8000`)

## API

POST `/generate/` with:

```json
{
  "prompt": "A futuristic city above the clouds"
}
```

Returns original/enhanced prompts and before/after image URLs in `/outputs`.

## Image style transfer

You can upload an image and transform it into one of:
- `cinematic`
- `anime`
- `realistic`

Endpoint:
- `POST /generate/style-transfer` (multipart form-data)
  - `image` (file, required)
  - `style` (string, required)
  - `extra_prompt` (string, optional)

- `POST /generate/style-transfer/batch` (multipart form-data)
  - `image` (file, required)
  - `extra_prompt` (string, optional)
  - returns all styles (`cinematic`, `anime`, `realistic`) in one response

- `GET /generate/history?limit=100`
  - returns persistent history of all previous outputs (stored in `outputs/history.jsonl`)
