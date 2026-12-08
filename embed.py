"""Turns a 16 kHz waveform into a feature vector using generic wav2vec2 speech embeddings."""
import numpy as np, torch
from transformers import AutoFeatureExtractor, AutoModel
_fe = _m = None

def embed(wave, sr=16000):
    global _fe, _m
    if _m is None:
        _fe = AutoFeatureExtractor.from_pretrained("facebook/wav2vec2-base")
        _m = AutoModel.from_pretrained("facebook/wav2vec2-base").eval()
    x = _fe(np.asarray(wave, dtype=np.float32), sampling_rate=sr, return_tensors="pt")
    with torch.no_grad():
        hs = _m(**x, output_hidden_states=True).hidden_states
    feats = []
    for h in hs[3:10]:                      # middle layers carry the most artifact information
        h = h[0]
        feats += [h.mean(0), h.std(0)]
    return torch.cat(feats).numpy()
