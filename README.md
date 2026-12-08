# VoiceGuard

VoiceGuard has two parts:

- `index.html` is the browser interface and can be published with GitHub Pages.
- `server.py` is the Python inference API. GitHub Pages cannot run this file, so the model will not work from a Pages URL unless the API is hosted separately.

## Run everything locally

```bash
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8000
```

Open <http://localhost:8000>. The backend now exposes `GET /health`, which the page uses to verify that predictions are actually available.

## Use GitHub Pages with a hosted backend

Deploy `server.py` on a Python host that can run FastAPI and download the Hugging Face model. Set its start command to:

```bash
uvicorn server:app --host 0.0.0.0 --port $PORT
```

Then open the Pages site with the backend URL in the query string:

```text
https://pamitha22.github.io/VoiceGuard_AI/?api=https://YOUR-BACKEND.example.com
```

The URL is saved in the browser, so later visits do not need the `api` parameter. If no backend is configured, the page deliberately shows **BACKEND OFFLINE** instead of displaying a misleading safe result.

## Train it on your own data

1. Run the local backend and open the app.
2. Press **Start listening**, then **Auto-collect REAL** while real human voices play near the microphone for 3–4 minutes. Press **Stop collecting**.
3. Repeat with **Auto-collect AI** using several AI voices. Use the same microphone, distance, and playback setup for both classes. Aim for at least 60 clips per class.
4. Stop the server and run:

   ```bash
   python quick_train.py
   ```

5. Restart the server. It will automatically use `clf.joblib` when that file is present. Test with voices that were not used during training.

The detector is a warning aid, not proof. Its accuracy depends on the model and representative training data.
