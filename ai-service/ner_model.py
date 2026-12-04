"""Legal NER model (word embeddings + char CNN + BiLSTM + CRF).

The architecture is the team's trained model, unchanged. What changed for the service:
- files are found next to this file (works from any folder),
- the model is loaded ONCE (first call), not on every request.
"""
import json
import re
import threading
from pathlib import Path

import torch
from torch import nn
from torchcrf import CRF
from seqeval.metrics.sequence_labeling import get_entities

MAX_LEN = 256   # tokens per chunk
MAX_WORD = 20   # characters per word for the char CNN
TOKEN_RE = re.compile(r"\w+|[^\w\s]")
FILES = Path(__file__).resolve().parent / "model_files"


def _load_json(name):
    with open(FILES / name, "r", encoding="utf-8") as f:
        return json.load(f)


word2id = _load_json("word2id.json")
char2id = _load_json("char2id.json")
tag2id = _load_json("tag2id.json")
id2tag = {j: i for i, j in tag2id.items()}
LABELS = sorted({t[2:] for t in tag2id if t != "O"})


def split_by_sentence(toks, max_len=MAX_LEN):
    """Splits long token lists into chunks, cutting at a full stop when possible."""
    chunks, start = [], 0
    while start < len(toks):
        end = min(start + max_len, len(toks))
        if end < len(toks):
            for j in range(end, start + max_len // 2, -1):
                if toks[j - 1] == ".":
                    end = j
                    break
        chunks.append(toks[start:end])
        start = end
    return chunks


class Ner_model(nn.Module):
    def __init__(self, vocab_size, num_chars, num_tags, emb_dim=100, char_dim=30, char_out=50, hidden=128):
        super().__init__()
        self.emb = nn.Embedding(vocab_size, emb_dim, padding_idx=0)
        self.char_emb = nn.Embedding(num_chars, char_dim, padding_idx=0)
        self.char_cnn = nn.Conv1d(char_dim, char_out, kernel_size=3, padding=1)
        self.lstm = nn.LSTM(emb_dim + char_out, hidden, batch_first=True, bidirectional=True)
        self.drop = nn.Dropout(0.3)
        self.fc = nn.Linear(hidden * 2, num_tags)
        self.crf = CRF(num_tags, batch_first=True)

    def emissions(self, x, chars, lengths):
        B, T, W = chars.shape
        c = self.char_emb(chars.view(B * T, W))
        c = self.char_cnn(c.transpose(1, 2))
        c = c.max(dim=2).values.view(B, T, -1)
        e = torch.cat([self.emb(x), c], dim=-1)
        e = self.drop(e)
        packed = nn.utils.rnn.pack_padded_sequence(e, lengths.cpu(), batch_first=True, enforce_sorted=False)
        out, _ = self.lstm(packed)
        out, _ = nn.utils.rnn.pad_packed_sequence(out, batch_first=True, total_length=x.size(1))
        return self.fc(self.drop(out))

    def predict(self, x, chars, lengths):
        em = self.emissions(x, chars, lengths)
        mask = torch.arange(x.size(1), device=x.device)[None, :] < lengths.to(x.device)[:, None]
        return self.crf.decode(em, mask=mask)


_model = None
_device = "cuda" if torch.cuda.is_available() else "cpu"
_lock = threading.Lock()


def get_model():
    """Loads best_model.pt once and keeps it in memory."""
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                m = Ner_model(len(word2id), len(char2id), len(id2tag)).to(_device)
                m.load_state_dict(torch.load(FILES / "best_model.pt", map_location=_device, weights_only=True))
                m.eval()
                _model = m
    return _model


def predict_text(text, max_len=MAX_LEN):
    """Returns [{label, text, start, end}] with character offsets into `text`."""
    matches = list(TOKEN_RE.finditer(text))
    toks = [m.group() for m in matches]
    if not toks:
        return []
    model = get_model()
    all_tags = []
    with torch.no_grad():
        for chunk in split_by_sentence(toks, max_len):
            x = torch.tensor([[word2id.get(w.lower(), 1) for w in chunk]]).to(_device)
            c = torch.zeros(1, len(chunk), MAX_WORD, dtype=torch.long)
            for i, w in enumerate(chunk):
                for j, ch in enumerate(w[:MAX_WORD]):
                    c[0, i, j] = char2id.get(ch, 1)
            lengths = torch.tensor([len(chunk)])
            path = model.predict(x, c.to(_device), lengths)[0]
            all_tags += [id2tag[i] for i in path]
    entities = []
    for label, s, e in get_entities(all_tags):
        entities.append({
            "label": label,
            "text": text[matches[s].start():matches[e].end()],
            "start": matches[s].start(),
            "end": matches[e].end(),
        })
    return entities
