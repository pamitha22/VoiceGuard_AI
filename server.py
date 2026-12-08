"""VoiceGuard backend: real vs AI voice using a wav2vec2 deepfake-audio classifier.
Run: uvicorn server:app --host 0.0.0.0 --port 8000
Use your own trained model: MODEL_ID=./model uvicorn server:app --port 8000
"""
import io
import os
import re
import time

import joblib
import librosa
import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, File, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from transformers import pipeline

MODEL_ID = os.environ.get("MODEL_ID", "MelodyMachine/Deepfake-audio-detection-V2")
NORMALIZE = os.environ.get("NORMALIZE", "0") == "1"
SR = 16000
WIN = SR * 4

CUSTOM = joblib.load("clf.joblib") if os.path.exists("clf.joblib") else None
if CUSTOM is not None:
    from embed import embed
    print("Using YOUR trained detector (clf.joblib)")
else:
    clf = pipeline("audio-classification", model=MODEL_ID, device=0 if torch.cuda.is_available() else -1)
    print("Using pretrained model. Labels:", clf.model.config.id2label)

app = FastAPI(title="VoiceGuard API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)
RAW = []


def ai_prob(wave: np.ndarray) -> float:
    """Return probability (0..1) that the audio is AI-generated."""
    global RAW
    wave = np.nan_to_num(np.asarray(wave, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if NORMALIZE and np.max(np.abs(wave)) > 0:
        wave = wave / np.max(np.abs(wave)) * 0.9

    if CUSTOM is not None:
        probabilities = CUSTOM.predict_proba([embed(wave)])[0]
        classes = list(CUSTOM.classes_)
        fake_index = classes.index(1) if 1 in classes else int(np.argmax(classes))
        p = float(probabilities[fake_index])
        RAW = [{"label": "real", "score": 1.0 - p}, {"label": "fake", "score": p}]
        return float(np.clip(p, 0.0, 1.0))

    out = clf({"raw": wave, "sampling_rate": SR}, top_k=None)
    RAW = [{"label": str(o["label"]), "score": float(o["score"])} for o in out]
    fake = real = None
    configured_labels = getattr(clf.model.config, "id2label", {})
    for item in RAW:
        label = item["label"].lower()
        # Some Transformers versions return LABEL_0/LABEL_1 instead of the
        # human-readable names. Resolve those IDs from the model config.
        match = re.fullmatch(r"label[_-]?(\d+)", label)
        if match:
            label = str(configured_labels.get(int(match.group(1)), configured_labels.get(match.group(1), label))).lower()
        if re.search(r"fake|spoof|synth|deepfake|\bai\b", label):
            fake = item["score"]
        elif re.search(r"real|bona|human|genuine", label):
            real = item["score"]
    if fake is not None:
        return float(np.clip(fake, 0.0, 1.0))
    if real is not None:
        return float(np.clip(1.0 - real, 0.0, 1.0))
    return 0.5


@app.get("/health")
def health():
    return {"ok": True, "model": "custom" if CUSTOM is not None else MODEL_ID}


@app.post("/predict_pcm")
async def predict_pcm(request: Request):
    wave = np.frombuffer(await request.body(), dtype=np.int16).astype(np.float32) / 32768.0
    if len(wave) < SR:
        return {"ai": None, "raw": []}
    p = ai_prob(wave[-WIN:])
    return {"ai": p, "raw": RAW}


@app.post("/predict_file")
async def predict_file(file: UploadFile = File(...)):
    wave, _ = librosa.load(io.BytesIO(await file.read()), sr=SR, mono=True)
    if len(wave) < SR:
        return {"ai": None, "chunks": []}
    scores = []
    for start in range(0, len(wave), WIN):
        chunk = wave[start:start + WIN]
        if len(chunk) < SR:
            break
        scores.append(ai_prob(chunk))
    if not scores:
        return {"ai": None, "chunks": []}
    return {"ai": float(np.mean(scores)), "max": float(np.max(scores)), "chunks": scores, "raw": RAW}


@app.post("/save")
async def save(request: Request, label: str):
    """Save a clip to data/real or data/fake for local training."""
    wave = np.frombuffer(await request.body(), dtype=np.int16)
    folder = "data/fake" if label == "fake" else "data/real"
    os.makedirs(folder, exist_ok=True)
    sf.write(f"{folder}/{int(time.time() * 1000)}.wav", wave, SR, subtype="PCM_16")
    return {"saved": True, "label": "fake" if label == "fake" else "real"}


@app.get("/")
def index():
    return FileResponse(os.path.join(os.path.dirname(__file__), "index.html"))
