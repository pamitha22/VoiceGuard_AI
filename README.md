# VoiceGuard
1. `pip install -r requirements.txt`
2. `uvicorn server:app --port 8000`, open http://localhost:8000

## Train it on YOUR data (this is what makes it work)
1. Open the app, press **Start listening**.
2. Press **Auto-collect REAL**, then let real human voices play near the mic for 3-4 minutes
   (different people, YouTube/phone recordings, call recordings, teammates speaking). Press **Stop collecting**.
3. Press **Auto-collect AI**, then play AI voices for 3-4 minutes (ElevenLabs, XTTS, other TTS, voice cloners,
   several different voices and languages). Stop.
   IMPORTANT: play BOTH kinds the same way (same speaker, same distance, same mic), or the model learns the
   setup instead of the voice. Aim for 60+ clips of each.
4. Stop the server, run `python quick_train.py`. It prints the real cross-validated accuracy.
5. Start the server again. It now uses clf.joblib. Test with voices that were NOT in training.
More data (more people, more AI tools) = better accuracy. Re-run quick_train.py any time.
