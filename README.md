# Ilma Cohadzic: AI Verification Systems & Portfolio

Live site: **https://ilmacohadzic.vercel.app**

Writing: **[The Verification Layer](https://theverificationlayer.substack.com)**

Zero-dependency static site and browser-side deterministic verification engine built to demonstrate automated quality gates for AI-generated content.

## What Is In This Repository

- **[`src/engine/qc-engine.js`](./src/engine/qc-engine.js)**: Deterministic verification engine (`DET-01` to `DET-09`) plus pool-level wording diversity analysis (`analyzePoolDiversity`). Includes a strict linear-time `O(n)` Aho-Corasick citation matcher (`verifyCitationMatch` / `evaluateCitationsBatch`) with signed-number, SI-unit, and ISO-currency boundary protection, cross-item contradiction detection (`DET-07`), and rationale-key alignment extraction (`DET-08`).
- **[`src/engine/hybrid-grader.js`](./src/engine/hybrid-grader.js)**: Deterministic grammar rule checker for comma-splice revisions that grades known valid fixes and misconceptions locally and emits a structured model-review escalation payload for unfamiliar phrasings (no live API calls from the browser).
- **[`tests/qc-engine.test.js`](./tests/qc-engine.test.js)**: Automated Node test suite covering all 9 deterministic checks, cross-domain attribution probes, adversarial linear-time scaling (`O(n)` across 1D and 2D passage × quote inputs), hybrid grader routing, safe-DOM enforcement, and static/JS asset parity.
- **[`src/ui/`](./src/ui/)**: Safe-DOM UI modules (zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`) powering the editable workbench, Sandbox (including a Compliance policy preset and custom sibling editor), enzyme-chart reveal, and hybrid rule checker.

## Deterministic Checks (`DET-01` to `DET-09`)

| Check | What it verifies |
|---|---|
| `DET-01` | Required schema fields and valid answer key (`A`–`D`) |
| `DET-02` | Duplicate or colliding options (preserving math operators, signs, and case-sensitive SI/chemistry symbols) |
| `DET-03` | Option-length cueing imbalance (with short-phrase exemption) |
| `DET-04` | Grounded source citations against attached text (verbatim, spacing/case normalized, and ordered ellipsis excerpts in `O(n)` time) |
| `DET-05` | Template placeholders and draft markers (`[INSERT ...]`, `{{...}}`, `TBD`, `FIXME`, `TODO ...`, allowing chemistry ions and fill-in blanks) |
| `DET-06` | Unattached visual figure, table, or passage references |
| `DET-07` | Cross-item sibling contradictions over shared quoted source spans |
| `DET-08` | Rationale-key alignment (handling concessive distractor notes and misconception clauses) |
| `DET-09` | Duplicate or stock boilerplate distractor feedback |

Deterministic checks verify structure and exact source-quote grounding only; semantic accuracy and visual pixel inspection require isolated model/VLM checks in production.

## Run Tests

Requires Node 20+:

```bash
node --test tests/qc-engine.test.js
```

## Run Locally

```bash
python3 serve.py
```

Open `http://127.0.0.1:5055` (`serve.py` serves with `Cache-Control: no-store`).

## Deploy

Static files only (`index.html`, `styles.css`, `assets/`, `src/`). Deployed to Vercel (`ilmacohadzic.vercel.app`) with no build step.
