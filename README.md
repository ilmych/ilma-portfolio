# Ilma Cohadzic

Static personal site featuring a browser-side deterministic EdTech QC checker (`DET-01` to `DET-09`), multimodal and blind-solve replay traces, previews of three EdTech web applications with a live hybrid grader, and short working notes.

## Run Locally

```bash
python3 serve.py
```

Open `http://127.0.0.1:5055` (`serve.py` sends `Cache-Control: no-store`).

## Configure Public Links

Edit `src/data/site-config.js` and the matching static no-JS fallback links in `index.html` to update contact links (`email`, `githubUrl`, `linkedinUrl`, `xUrl`, `substackUrl`). `tests/qc-engine.test.js` pins both in sync.

## Tests

```bash
node --test tests/*.test.js
```

## Deploy

Static files only (`index.html`, `styles.css`, `assets/`, `src/`). Deployed to Vercel (`ilmacohadzic.vercel.app`) with no build step.
