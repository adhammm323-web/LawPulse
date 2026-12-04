# Law Pulse AI service (legal NER model)

The team's trained legal NER model (word embeddings + char CNN + BiLSTM + CRF), served with FastAPI.
The Law Pulse backend calls it when `AI_PROVIDER=ner` in `backend/.env`; the browser never calls it directly.

Labels: CASE_NUMBER, COURT, DATE, GPE, JUDGE, LAWYER, ORG, OTHER_PERSON, PETITIONER, PRECEDENT,
PROVISION, RESPONDENT, STATUTE, WITNESS.

## First time (once)

```powershell
cd ai-service
python -m venv .venv
.venv\Scripts\python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
.venv\Scripts\python -m pip install -r requirements.txt
```

## Run

```powershell
cd ai-service
.venv\Scripts\python main.py
```
or double-click `start-ai.cmd`. It listens on http://127.0.0.1:8000 (API docs: /docs).

Start it **before** `npm start`. If it is not running, the AI Tools page answers "The AI model service is not running";
set `AI_PROVIDER=demo` in `backend/.env` to use the built-in rule-based demo instead.

## Endpoints

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/health` | | `{status, labels}` |
| POST | `/predict` | `{"text": "..."}` (max 20,000 chars) | `{entities: [{label, text, start, end}]}` |
| POST | `/extract` | multipart `file` = PDF (max 10 MB) | `{filename, text, entities}` |

Optional: set `AI_SERVICE_KEY` (16+ characters) here and in `backend/.env` to require the `X-AI-Key` header.

## Files

| File | Role |
|---|---|
| `main.py` | FastAPI app (localhost only, loads the model once at startup) |
| `ner_model.py` | The model architecture and `predict_text()` |
| `pdf_utils.py` | PDF → text (PyMuPDF) |
| `model_files/` | `best_model.pt` (trained weights) + `word2id`, `char2id`, `tag2id` |
