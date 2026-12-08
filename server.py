"""VoiceGuard backend: real vs AI voice using a wav2vec2 deepfake-audio classifier.
Run:  uvicorn server:app --port 8000      then open http://localhost:8000
Use your own fine-tuned model:  MODEL_ID=./model uvicorn server:app --port 8000
"""
import os, re, io, time
import numpy as np, librosa, soundfile as sf, torch
from fastapi import FastAPI, UploadFile, File, Request
from fastapi.responses import FileResponse
from transformers import pipeline

MODEL_ID = os.environ.get("MODEL_ID", "MelodyMachine/Deepfake-audio-detection-V2")
NORMALIZE = os.environ.get("NORMALIZE", "0") == "1"
SR = 16000
import joblib
CUSTOM = joblib.load("clf.joblib") if os.path.exists("clf.joblib") else None
if CUSTOM is not None:
    from embed import embed
    print("Using YOUR trained detector (clf.joblib)")
else:
    clf = pipeline("audio-classification", model=MODEL_ID, device=0 if torch.cuda.is_available() else -1)
    print("Using pretrained model. Labels:", clf.model.config.id2label)
app = FastAPI()
RAW = []

def ai_prob(wave: np.ndarray) -> float:
    """Probability (0..1) that the audio is AI-generated. Raw labels are kept in RAW for debugging."""
    global RAW
    wave = wave.astype(np.float32)
    if NORMALIZE and np.abs(wave).max() > 0:
        wave = wave / np.abs(wave).max() * 0.9
    if CUSTOM is not None:
        p = float(CUSTOM.predict_proba([embed(wave)])[0][1])
        RAW = [{"label": "real", "score": 1 - p}, {"label": "fake", "score": p}]
        return p
    out = clf({"raw": wave, "sampling_rate": SR}, top_k=None)
    RAW = [{"label": o["label"], "score": float(o["score"])} for o in out]
    fake, real = None, None
    for o in out:
        lab = o["label"].lower()
        if re.search(r"fake|spoof|synth|deepfake|\bai\b", lab):
            fake = o["score"]
        elif re.search(r"real|bona|human|genuine", lab):
            real = o["score"]
    if fake is not None:
        return float(fake)
    return float(1 - real) if real is not None else 0.5

@app.post("/predict_pcm")
async def predict_pcm(request: Request):
    wave = np.frombuffer(await request.body(), dtype=np.int16).astype(np.float32) / 32768.0
    if len(wave) < SR:
        return {"ai": None}
    p = ai_prob(wave[-SR * 4:])
    return {"ai": p, "raw": RAW}

@app.post("/predict_file")
async def predict_file(file: UploadFile = File(...)):
    wave, _ = librosa.load(io.BytesIO(await file.read()), sr=SR, mono=True)
    win = SR * 4
    scores = [ai_prob(wave[i:i + win]) for i in range(0, max(1, len(wave) - SR), win) if len(wave[i:i + win]) >= SR]
    if not scores:
        return {"ai": None}
    return {"ai": float(np.mean(scores)), "max": float(np.max(scores)), "chunks": scores}

@app.post("/save")
async def save(request: Request, label: str):
    """Save a 4 s clip to data/real or data/fake so you can fine-tune with train.py."""
    wave = np.frombuffer(await request.body(), dtype=np.int16)
    d = "data/fake" if label == "fake" else "data/real"
    os.makedirs(d, exist_ok=True)
    sf.write(f"{d}/{int(time.time() * 1000)}.wav", wave, SR, subtype="PCM_16")
    return {"saved": True}

@app.get("/")
def index():
    return FileResponse(os.path.join(os.path.dirname(__file__), "index.html"))
