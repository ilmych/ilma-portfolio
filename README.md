# Ilma Cohadzic: AI Verification Systems & Portfolio

Live site: **https://ilmacohadzic.vercel.app**

Role: **Head of Incept and Courses at Trilogy** (leading Incept, Trilogy's AI course-generation and automated verification team, plus exam and writing software across 42 courses and ~1,700 automated tasks/night).

Writing: **[The Verification Layer](https://theverificationlayer.substack.com)**

Companion Python eval & calibration harness: **[ilmych/verification-harness](https://github.com/ilmych/verification-harness)** (isolated 1-item x 1-criterion judge runner, held-out calibration with Wilson 95% CIs, and content-hashed prompt regression locks in CI).

> **How this was built:** I work AI-first. I design the architecture, specs, edge cases, and failure modes, direct AI coding agents to write the implementation, and enforce automated tests and live browser readback on every change.

Zero-dependency static site and modular browser-side deterministic verification engine built to demonstrate automated quality gates for AI-generated content across EdTech, clinical, fintech, and legal prose.

## What Is In This Repository

- **[`src/engine/`](./src/engine/)**: Modular deterministic verification engine split by responsibility:
  - [`normalize.js`](./src/engine/normalize.js): Unicode/prose normalization, case-preserving SI/chemistry unit canonicalization (`5 mg` <-> `5mg`, `5 m` != `5 M`), decimal folding (`.5` <-> `0.5`), and antonym groups.
  - [`quote-extraction.js`](./src/engine/quote-extraction.js): External visual/passage reference checks (`DET-06`), O(n) placeholder/draft leakage (`DET-05`), and source-attributed quote extraction.
  - [`aho-corasick.js`](./src/engine/aho-corasick.js): Strict linear-time `O(n)` Aho-Corasick multi-pattern citation matcher with signed-number, SI-unit, ISO-currency, and negation-truncation guards (`"co-administer"` vs. `"Do not co-administer"`).
  - [`checks.js`](./src/engine/checks.js): Assessment audit runner (`DET-01` to `DET-09`), cross-item contradiction detector (`DET-07`), rationale-key alignment and negation detector (`DET-08`), and pool-level diversity analysis (`analyzePoolDiversity`).
  - [`document-verifier.js`](./src/engine/document-verifier.js): Non-MCQ Document & Claim Verifier (`DOC-01` to `DOC-04`) for arbitrary source/draft pairs (clinical discharge notes, fintech compliance memos, legal MSA summaries).
  - [`qc-engine.js`](./src/engine/qc-engine.js): Public barrel export.
  - [`hybrid-grader.js`](./src/engine/hybrid-grader.js): Deterministic grammar rule checker with structured model-review escalation payload (zero live API calls from the browser).
- **[`tests/qc-engine.test.js`](./tests/qc-engine.test.js)**: Automated Node test suite running in [GitHub Actions CI](./.github/workflows/ci.yml) on every push and pull request.
- **[`src/ui/`](./src/ui/)**: Safe-DOM UI modules (zero `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write`) powering the QC workbench, Document & Claim verifier, enzyme-chart reveal, offline-queue exam simulator, and hybrid writing checker.

## Deterministic Checks

| Suite | What it verifies |
|---|---|
| `DET-01` to `DET-09` | Required fields, duplicate options (unit/sign/case aware), option-length balance, negation-aware grounded citations (`O(n)`), placeholder/draft leaks, unattached visual/passage references, sibling contradictions, rationale-key alignment & key rejection, duplicate/stock feedback |
| `DOC-01` to `DOC-04` | Non-MCQ quote grounding & negation integrity, numeric/currency/unit/timeframe fidelity, placeholder leakage, source document attachment |

Deterministic checks verify structure, quantitative parity, and exact source-quote grounding only; semantic accuracy and visual pixel inspection require isolated model/VLM checks in production.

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

## Deploy & License

Static files only (`index.html`, `styles.css`, `assets/`, `src/`). Deployed to Vercel (`ilmacohadzic.vercel.app`) with no build step. Licensed under the [MIT License](./LICENSE).
