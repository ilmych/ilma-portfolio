# Ilma Cohadzic — AI Verification & EdTech Systems

Static client-side portfolio featuring a browser-native deterministic EdTech assessment verification engine (`DET-01`..`DET-09`), scripted multimodal and key-hidden blind-solve replays, an illustrative judge calibration simulator, and abstracted design-system visual mockups of three educational web applications with a live deterministic-first hybrid grader.

## Run Locally (No-Cache Dev Server)

```bash
python3 serve.py
```

Open `http://127.0.0.1:5055` (`serve.py` sends `Cache-Control: no-store` so browser ES module edits always load fresh).

## Configure Public Links

Edit `src/data/site-config.js` to set optional contact links (`email`, `githubUrl`, `linkedinUrl`, `substackUrl`). Optional links default to `null` until explicitly enabled.

## Tests

```bash
node --test tests/*.test.js
```

## Deploy

Static files only (`index.html`, `styles.css`, `assets/`, `src/`). Deploy directly to Vercel or GitHub Pages with no build step.
