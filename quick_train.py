"""Train a REAL-vs-AI detector from YOUR recordings in a couple of minutes (no GPU needed).
Needs clips in data/real and data/fake (the app's Auto-collect buttons create them).
Run:  python quick_train.py     -> prints honest cross-validated accuracy, saves clf.joblib
Then restart the server; it uses clf.joblib automatically.
"""
import glob, joblib, numpy as np, librosa
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold, cross_val_score
from embed import embed

X, y, g = [], [], []
for label, folder in [(0, "data/real"), (1, "data/fake")]:
    files = sorted(glob.glob(f"{folder}/**/*.*", recursive=True))
    print(folder, len(files), "files")
    for p in files:
        w, _ = librosa.load(p, sr=16000, mono=True)
        for i in range(0, max(1, len(w) - 16000), 64000):
            c = w[i:i + 64000]
            if len(c) >= 16000:
                X.append(embed(c)); y.append(label); g.append(p)
X, y = np.array(X), np.array(y)
assert len(set(y)) == 2, "Need clips in BOTH data/real and data/fake"
print("clips:", len(y), " real:", int((y == 0).sum()), " fake:", int((y == 1).sum()))
pipe = make_pipeline(StandardScaler(), LogisticRegression(C=0.05, max_iter=3000, class_weight="balanced"))
n = min(5, len(set(g)))
if n >= 2:
    s = cross_val_score(pipe, X, y, groups=g, cv=GroupKFold(n_splits=n))
    print(f"Cross-validated accuracy: {s.mean():.1%}  (per fold: {np.round(s, 2)})")
pipe.fit(X, y)
joblib.dump(pipe, "clf.joblib")
print("Saved clf.joblib. Restart the server.")
