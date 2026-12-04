"""Law Pulse AI service: the team's legal NER model behind a small HTTP API.

Only the Law Pulse backend calls this service (server to server), so it listens on 127.0.0.1 only
and has no CORS. Endpoints:
  GET  /health    -> {"status": "ok", "labels": [...]}
  POST /predict   {"text": "..."}  -> {"entities": [{label, text, start, end}]}
  POST /extract   multipart field "file" (PDF) -> {"filename", "text", "entities"}

Run:  python main.py        (or: uvicorn main:app --host 127.0.0.1 --port 8000)
Optional: set AI_SERVICE_KEY to require the header "X-AI-Key" (use the same value in backend/.env).
"""
import os

import uvicorn
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

from ner_model import LABELS, get_model, predict_text
from pdf_utils import PdfError, extract_text

MAX_TEXT = 20_000
MAX_PDF_BYTES = 10 * 1024 * 1024
SERVICE_KEY = os.environ.get("AI_SERVICE_KEY", "")

app = FastAPI(title="Law Pulse NER service", docs_url="/docs", redoc_url=None)


def check_key(x_ai_key: str | None):
    if SERVICE_KEY and x_ai_key != SERVICE_KEY:
        raise HTTPException(status_code=401, detail="Invalid service key")


class PredictBody(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT)


@app.on_event("startup")
def warm_up():
    get_model()  # load the weights once, before the first request


@app.get("/health")
def health():
    return {"status": "ok", "labels": LABELS}


@app.post("/predict")
def predict(body: PredictBody, x_ai_key: str | None = Header(default=None)):
    check_key(x_ai_key)
    return {"entities": predict_text(body.text)}


@app.post("/extract")
async def extract(file: UploadFile = File(...), x_ai_key: str | None = Header(default=None)):
    check_key(x_ai_key)
    content = await file.read(MAX_PDF_BYTES + 1)
    if len(content) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF is too large")
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Only PDF files")
    try:
        text = extract_text(content)
    except PdfError:
        raise HTTPException(status_code=400, detail="Corrupted PDF")
    if not text:
        raise HTTPException(status_code=422, detail="No text found in this PDF (scanned image?)")
    text = text[:MAX_TEXT]
    return {"filename": file.filename, "text": text, "entities": predict_text(text)}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("AI_SERVICE_PORT", "8000")))
