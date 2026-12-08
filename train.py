"""Fine-tune wav2vec2 to tell REAL from AI voices, with phone-call augmentation.
Folder layout:   data/real/*.wav   data/fake/*.wav   (wav/flac/mp3, any length)
Run:  python train.py        ->  saves ./model   then:  MODEL_ID=./model uvicorn server:app
"""
import glob, random, numpy as np, librosa, torch
from transformers import (AutoFeatureExtractor, AutoModelForAudioClassification,
                          Trainer, TrainingArguments)
SR, LEN, BASE = 16000, 16000 * 4, "facebook/wav2vec2-base"

items = [(p, 0) for p in glob.glob("data/real/**/*.*", recursive=True)] + \
        [(p, 1) for p in glob.glob("data/fake/**/*.*", recursive=True)]
random.seed(0); random.shuffle(items)
cut = int(len(items) * 0.8)
fe = AutoFeatureExtractor.from_pretrained(BASE)

def phone(w):
    """Simulate a phone call: 8 kHz narrowband + noise, so the model works on real calls."""
    if random.random() < 0.6:
        w = librosa.resample(librosa.resample(w, orig_sr=SR, target_sr=8000), orig_sr=8000, target_sr=SR)
    if random.random() < 0.6:
        w = w + np.random.randn(len(w)) * random.uniform(0.001, 0.01)
    return w.astype(np.float32)

class DS(torch.utils.data.Dataset):
    def __init__(s, items, aug): s.items, s.aug = items, aug
    def __len__(s): return len(s.items)
    def __getitem__(s, i):
        path, y = s.items[i]
        w, _ = librosa.load(path, sr=SR, mono=True)
        if len(w) > LEN:
            st = random.randint(0, len(w) - LEN); w = w[st:st + LEN]
        else:
            w = np.pad(w, (0, LEN - len(w)))
        if s.aug: w = phone(w)
        x = fe(w, sampling_rate=SR, return_tensors="pt").input_values[0]
        return {"input_values": x, "labels": y}

model = AutoModelForAudioClassification.from_pretrained(
    BASE, num_labels=2, id2label={0: "real", 1: "fake"}, label2id={"real": 0, "fake": 1})
model.freeze_feature_encoder()

def acc(p): return {"accuracy": float((p.predictions.argmax(-1) == p.label_ids).mean())}

args = TrainingArguments("out", per_device_train_batch_size=8, per_device_eval_batch_size=8,
                         num_train_epochs=4, learning_rate=3e-5, eval_strategy="epoch",
                         save_strategy="no", logging_steps=20, report_to=[])
Trainer(model=model, args=args, train_dataset=DS(items[:cut], True),
        eval_dataset=DS(items[cut:], False), compute_metrics=acc).train()
model.save_pretrained("model"); fe.save_pretrained("model")
print("Saved to ./model")
