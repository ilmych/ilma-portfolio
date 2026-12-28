// Non-MCQ Document & Claim Verifier: applies the shared Layer 0 Aho-Corasick citation,
// negation/carve-out preservation, quantitative fidelity, and placeholder checks to arbitrary
// source/draft pairs (clinical notes, fintech compliance memos, legal summaries).
import { evaluateCitationsBatch } from './aho-corasick.js';
import { hasAtLeastWords, normalizeCitationText } from './normalize.js';
import { findExternalAssetReferences, findPlaceholderLeak } from './quote-extraction.js';

export const DOCUMENT_VERIFIER_PRESETS = {
  clinical: {
    id: 'clinical',
    label: 'Clinical discharge note',
    domain: 'Healthcare',
    source:
      'Discharge Orders (Cardiology): Continue metoprolol succinate 25 mg once daily. Do not co-administer apixaban with strong CYP3A4 inhibitors such as ketoconazole. Schedule renal panel follow-up within 7 days of discharge.',
    draft:
      'Patient discharge summary: Continue metoprolol succinate 50 mg once daily. As documented: "co-administer apixaban with strong CYP3A4 inhibitors". Follow up with cardiology within 14 days [TODO: add clinic phone].',
    fixedDraft:
      'Patient discharge summary: Continue metoprolol succinate 25 mg once daily. As documented: "Do not co-administer apixaban with strong CYP3A4 inhibitors". Schedule renal panel follow-up within 7 days of discharge.',
  },
  fintech: {
    id: 'fintech',
    label: 'Fintech compliance memo',
    domain: 'Fintech',
    source:
      'Escalation Policy Section 4.2: All Tier-2 payment disputes exceeding $10,000 must be escalated to Compliance within 3 business days of initial intake. Audit trails must be retained for 7 years. Policy prohibits waiving KYC verification for accounts above $25,000.',
    draft:
      'Compliance brief: Escalate Tier-2 disputes exceeding $10,000 within 10 business days and retain audit trails for 3 years. Section 4.2 states "waiving KYC verification for accounts above $25,000".',
    fixedDraft:
      'Compliance brief: Escalate Tier-2 disputes exceeding $10,000 within 3 business days and retain audit trails for 7 years. Section 4.2 states "prohibits waiving KYC verification for accounts above $25,000".',
  },
  legal: {
    id: 'legal',
    label: 'Legal MSA summary',
    domain: 'Legal',
    source:
      'Master Services Agreement Section 9.1: Vendor liability shall not exceed 12 months of fees paid under the applicable order form. Either party may terminate for convenience upon 30 days written notice. Customer retains sole ownership of all Customer Data.',
    draft:
      'Deal desk summary: Vendor liability cap is 24 months of fees, with 60 days written notice for termination. Section 9.1 states "exceed 12 months of fees paid".',
    fixedDraft:
      'Deal desk summary: Vendor liability cap shall not exceed 12 months of fees paid, with 30 days written notice for termination. Section 9.1 states "Customer retains sole ownership of all Customer Data".',
  },
};

const DRAFT_NEGATED_LEAD_RE =
  /\b(?:not|never|avoid|prohibit(?:s|ed|ing)?|contraindicat(?:ed|es|ing)?|forbid(?:s|den|ding)?|ban(?:s|ned|ning)?|without|refrain(?:s|ed|ing)?|cannot|can't|can’t|don't|don’t|doesn't|doesn’t|didn't|didn’t|mustn't|mustn’t|shouldn't|shouldn’t|won't|won’t|refus(?:e|es|ed|ing)|exclud(?:e|es|ed|ing)|omit(?:s|ted|ting)?|den(?:y|ies|ied|ying)|warn(?:s|ed|ing)?\s+against|caution(?:s|ed|ing)?\s+against|no\s+longer|neither|except|unless)\b/i;

// Double-negation patterns in the draft lead-in cancel out negation (e.g., "do not prohibit doctors to '...'")
const DRAFT_DOUBLE_NEGATION_RE =
  /\b(?:(?:do|does|did|will|would|should|may|can)\s+not|don't|don’t|doesn't|doesn’t|didn't|didn’t|never)\s+(?:prohibit|forbid|ban|prevent|bar|stop|warn\s+against|contraindicate|disallow|restrict)\b|\b(?:not|never)\s+(?:prohibited|forbidden|banned|contraindicated|disallowed|barred|restricted)\b/i;

const QUOTE_STARTS_WITH_QUALIFIER_RE =
  /^(?:do\s+not|don't|don’t|does\s+not|doesn't|doesn’t|did\s+not|didn't|didn’t|must\s+not|mustn't|mustn’t|should\s+not|shouldn't|shouldn’t|shall\s+not|may\s+not|cannot|can't|can’t|will\s+not|won't|won’t|never|not|no|avoid|stop\s+taking|discontinue|prohibit|contraindicat|forbid|ban|refrain|neither|under\s+no\s+circumstances|except|unless|without)\b/i;

const LEGAL_BRACKET_EDIT_RE = /\[[A-Za-z][A-Za-z0-9 _.-]{0,31}\]/g;
const PLACEHOLDER_WORD_RE = /^\[(?:TODO|TBD|FIXME|INSERT|ADD|FILL|REPLACE|PLACEHOLDER|TK|XXX)\b/i;

function normalizeQuoteForLegalMatching(rawText) {
  // Replace non-placeholder editorial brackets like "[Provider]" with ellipsis so surrounding verbatim clauses still verify.
  return String(rawText ?? '').replace(LEGAL_BRACKET_EDIT_RE, (m) => (PLACEHOLDER_WORD_RE.test(m) ? m : ' ... '));
}

function isWordChar(ch) {
  return Boolean(ch && /[A-Za-z0-9]/.test(ch));
}

// Extract double-quoted, guillemet-quoted, and bounded single-quoted citations in O(n) time.
function extractDraftQuotes(draft) {
  const s = String(draft ?? '');
  const quotes = [];
  const doubleOpeners = new Map([
    ['"', '"'],
    ['\u201c', '\u201d'],
    ['\u00ab', '\u00bb'],
  ]);

  const recordQuote = (rawText, startIdx, endIdx) => {
    const beforeStart = Math.max(0, startIdx - 90);
    const beforeChunk = s.slice(beforeStart, startIdx);
    const lastBreak = Math.max(
      beforeChunk.lastIndexOf('.'),
      beforeChunk.lastIndexOf('!'),
      beforeChunk.lastIndexOf('?'),
      beforeChunk.lastIndexOf(';'),
      beforeChunk.lastIndexOf('\n')
    );
    const localLead = lastBreak === -1 ? beforeChunk : beforeChunk.slice(lastBreak + 1);
    const contextNegated = DRAFT_NEGATED_LEAD_RE.test(localLead) && !DRAFT_DOUBLE_NEGATION_RE.test(localLead);
    quotes.push({
      rawText,
      matchText: normalizeQuoteForLegalMatching(rawText).trim(),
      startIdx,
      endIdx,
      contextNegated,
    });
  };

  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const dblCloser = doubleOpeners.get(ch);
    if (dblCloser) {
      const end = s.indexOf(dblCloser, i + 1);
      if (end === -1) break;
      const rawText = s.slice(i + 1, end).trim();
      if (rawText.length >= 2 && rawText.length <= 1000 && (rawText.length >= 4 || /\d/.test(rawText))) {
        recordQuote(rawText, i, end);
      }
      i = end + 1;
      continue;
    }

    // Single-quoted citations ('...' or ‘...’): require non-word boundary before opener and >= 10 chars so apostrophes never match.
    if ((ch === "'" || ch === '\u2018') && !isWordChar(s[i - 1])) {
      const sCloser = ch === "'" ? "'" : '\u2019';
      let searchFrom = i + 1;
      let end = -1;
      while (searchFrom < s.length && searchFrom - i <= 500) {
        const candidate = s.indexOf(sCloser, searchFrom);
        if (candidate === -1) break;
        if (!isWordChar(s[candidate + 1])) {
          end = candidate;
          break;
        }
        searchFrom = candidate + 1;
      }
      if (end !== -1) {
        const rawText = s.slice(i + 1, end).trim();
        if (rawText.length >= 10 && rawText.includes(' ')) {
          recordQuote(rawText, i, end);
          i = end + 1;
          continue;
        }
      }
    }

    i += 1;
  }
  return quotes;
}

// Check sentence-level negation/carve-out governing a matched quote in the source (handles distant legal negations,
// "neither", "under no circumstances", "except/unless/without", "no <noun>", and trailing "is contraindicated/prohibited").
const SOURCE_CLAUSE_QUALIFIER_BEFORE_RE =
  /(?:^|[\s([{"'“‘;,:-])(under\s+no\s+circumstances\b[^.!?;]{0,60}|neither\b[^.!?;]{0,48}|(?:must|shall|should|may|will)\s+not(?:\s+under\s+any\s+circumstances)?(?:\s+be)?\b[^.!?;]{0,40}|(?:do|does|did)\s+not\b[^.!?;]{0,36}|(?:is|are)\s+not\s+to(?:\s+be)?\b[^.!?;]{0,24}|stop\s+taking\b[^.!?;]{0,24}|no\s+(?=(?:grapefruit|alcohol|nsaid|refund|waiver|fee|sublicense|assignment|liability|warranty|discount|exception|credit|coverage|payment|use|co-?administration|combination)\b)|except(?:\s+to\s+the\s+extent|\s+as|\s+where|\s+for|\s+when)?\s*$|unless\s*$|without\s*$)/i;

const SOURCE_TRAILING_PROHIBITION_RE =
  /^\s*(?:[,;)]?\s*)(?:is|are|was|were)\s+(?:strictly\s+)?(?:contraindicated|prohibited|forbidden|not\s+(?:permitted|allowed|authorized|advised|recommended))\b/i;

function inspectSourceSentenceQualifier(source, matchText) {
  if (!source || !matchText || QUOTE_STARTS_WITH_QUALIFIER_RE.test(matchText)) return '';
  const normSource = normalizeCitationText(source, { preserveIsoCurrency: true });
  const parts = matchText
    .split(/(?:\[\s*(?:\.\.\.|…)\s*\]|\.\.\.|…)/)
    .map((p) => normalizeCitationText(p.trim(), { preserveIsoCurrency: true }))
    .filter(Boolean);
  if (!parts.length) return '';

  const firstPart = parts[0];
  const lastPart = parts[parts.length - 1];
  let idx = normSource.indexOf(firstPart);
  if (idx === -1) return '';

  let qualifier = '';
  let checked = 0;
  while (idx !== -1 && checked < 6) {
    checked += 1;
    const lookbackStart = Math.max(0, idx - 120);
    const beforeChunk = normSource.slice(lookbackStart, idx);
    const lastBreak = Math.max(
      beforeChunk.lastIndexOf('.'),
      beforeChunk.lastIndexOf('!'),
      beforeChunk.lastIndexOf('?'),
      beforeChunk.lastIndexOf(';')
    );
    const sentBefore = lastBreak === -1 ? beforeChunk : beforeChunk.slice(lastBreak + 1);
    const mBefore = sentBefore.match(SOURCE_CLAUSE_QUALIFIER_BEFORE_RE);

    let endIdx = idx + firstPart.length;
    if (parts.length > 1) {
      const lastPos = normSource.indexOf(lastPart, endIdx);
      if (lastPos !== -1) endIdx = lastPos + lastPart.length;
    }
    const afterChunk = normSource.slice(endIdx, Math.min(normSource.length, endIdx + 48));
    const mAfter = afterChunk.match(SOURCE_TRAILING_PROHIBITION_RE);

    if (!mBefore && !mAfter) {
      // Found an unqualified occurrence in source!
      return '';
    }
    if (!qualifier) {
      qualifier = mBefore ? mBefore[1].trim().split(/\s+/).slice(0, 5).join(' ') : mAfter[0].trim();
    }
    idx = normSource.indexOf(firstPart, idx + firstPart.length);
  }
  return qualifier;
}

// Normalize legal spelled-out parenthetical numbers like "thirty (30) days" -> "30 days" before quantity extraction.
const SPELLED_PAREN_NUM_RE =
  /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|forty-five|fifty|sixty|seventy|eighty|ninety|one\s+hundred(?:\s+and\s+(?:twenty|eighty))?)\s*\(\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*\)/gi;

// Quantitative extraction:
//   1. Percentages: "2.5%", "-5.2%", ".5%", "5 percent" (NO \b after % because % is non-word!)
//   2. Symbol currencies: "$10,000", "$1M", "$1 million", "$10k", "€500"
//   3. ISO-4217 currencies: "USD 250,000", "EUR 50,000", "USD 1.5M"
//   4. Measurements, clinical units, and durations (supporting leading decimals like ".5 mg" and hyphens like "30-day")
const QUANTITY_RE =
  /(?:[$€£¥]\s*-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:\s*(?:thousand|million|billion|[kKMB])\b)?|\b(?:USD|EUR|GBP|CAD|AUD|CHF|JPY|CNY|INR|SGD|HKD|SEK|NOK|DKK|NZD|MXN|BRL|ZAR)\s+-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:\s*(?:thousand|million|billion|[kKMB])\b)?|-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)\s*%(?![A-Za-z0-9])|-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)\s+percent\b|-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)(?:[\s-]+(?:business[\s-]+days?|calendar[\s-]+days?|days?|weeks?|months?|years?|hours?|hrs?|mins?|minutes?)\b|\s*(?:mg|Mg|mcg|ug|µg|g|kg|ng|mL|ml|L|dL|cm|mm|km|ms|units?|IU|mEq|bpm|mmHg|bps|Hz|kHz|MHz|kW|MW|mV|kV|mol|mmol|Pa|kPa|MPa)\b))/g;

const IDENTIFIER_PREFIX_RE =
  /\b(?:section|sec\.|clause|article|art\.|tier|level|part|chapter|item|stage|step|phase|table|figure|fig\.|appendix|schedule|exhibit|form|rule|paragraph|line)\s*[-#]?$/i;

function formatCanonicalNumber(numStr, multiplier = 1) {
  const n = Number(numStr.replace(/,/g, ''));
  if (!Number.isFinite(n)) return numStr;
  const scaled = n * multiplier;
  // Eliminate floating noise & trailing .0 (100.0 -> "100", 0.5 -> "0.5", 1000000 -> "1000000")
  return Number(scaled.toPrecision(12)).toString();
}

function normalizeQuantity(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ');

  // 1. Percentages
  const pct = s.match(/^(-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+))\s*(?:%|percent)$/i);
  if (pct) {
    return `${formatCanonicalNumber(pct[1])}%`;
  }

  // 2. Symbol or ISO currencies with optional k/M/B/thousand/million/billion multipliers
  const cur = s.match(
    /^([$€£¥]|USD|EUR|GBP|CAD|AUD|CHF|JPY|CNY|INR|SGD|HKD|SEK|NOK|DKK|NZD|MXN|BRL|ZAR)\s*(-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+))(?:\s*(thousand|million|billion|k|m|b))?$/i
  );
  if (cur) {
    const prefix = cur[1].length === 1 ? cur[1] : `${cur[1].toUpperCase()} `;
    const multWord = (cur[3] || '').toLowerCase();
    const mult =
      multWord === 'k' || multWord === 'thousand'
        ? 1e3
        : multWord === 'm' || multWord === 'million'
          ? 1e6
          : multWord === 'b' || multWord === 'billion'
            ? 1e9
            : 1;
    return `${prefix}${formatCanonicalNumber(cur[2], mult)}`;
  }

  // 3. Number + unit/duration (preserve case on scientific units like mg vs Mg; canonicalize µg/ug/mcg -> mcg and plural durations)
  const meas = s.match(/^(-?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+))[\s-]*(.+)$/);
  if (meas) {
    const num = formatCanonicalNumber(meas[1]);
    let unit = meas[2].trim().replace(/-/g, ' ').replace(/\s+/g, ' ');
    if (/^(?:µg|ug|mcg)$/i.test(unit)) {
      unit = 'mcg';
    } else if (/^(?:business days?|calendar days?|days?|weeks?|months?|years?|hours?|hrs?|mins?|minutes?|units?)$/i.test(unit)) {
      unit = unit
        .toLowerCase()
        .replace(/^hrs?$/, 'hour')
        .replace(/^mins?$/, 'minute')
        .replace(/^minutes$/, 'minute')
        .replace(/s$/, '');
    }
    return `${num} ${unit}`;
  }

  return s;
}

function extractQuantities(text) {
  const s = String(text ?? '').replace(SPELLED_PAREN_NUM_RE, '$1');
  const found = [];
  QUANTITY_RE.lastIndex = 0;
  let m;
  while ((m = QUANTITY_RE.exec(s)) !== null) {
    const start = m.index;
    // Skip alphanumeric codes (CYP3A4, V2) and avoid slicing mid-decimal (.5 mg matches starting at '.')
    if (start > 0 && /[A-Za-z0-9_.]/.test(s[start - 1])) continue;
    const prefix = s.slice(Math.max(0, start - 20), start);
    if (IDENTIFIER_PREFIX_RE.test(prefix)) continue;
    const raw = m[0].trim();
    const norm = normalizeQuantity(raw);
    if (norm) found.push({ raw, norm });
  }
  return found;
}

/**
 * Runs deterministic structural, quote-grounding, negation/carve-out preservation,
 * quantitative-fidelity, and placeholder verification on any (sourceText, draftText) pair.
 */
export function verifyDocumentClaims(sourceText, draftText) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const source = String(sourceText ?? '').trim();
  const draft = String(draftText ?? '').trim();
  const checks = [];

  // DOC-01: Grounded Quotes & Negation Preservation
  const draftQuotes = extractDraftQuotes(draft);
  if (!draftQuotes.length) {
    checks.push({
      id: 'DOC-01',
      name: 'Quote Grounding & Negation Integrity',
      severity: 'critical',
      status: 'skip',
      summary: 'Not evaluated: no quoted phrases in draft (unquoted prose claims require semantic review).',
      evidence: [],
    });
  } else if (!source) {
    checks.push({
      id: 'DOC-01',
      name: 'Quote Grounding & Negation Integrity',
      severity: 'critical',
      status: 'fail',
      summary: `Draft contains ${draftQuotes.length} quoted phrase${draftQuotes.length === 1 ? '' : 's'} with no source document attached.`,
      evidence: draftQuotes.map((q) => `Unverified quote: "${q.rawText}"`),
    });
  } else {
    const matches = evaluateCitationsBatch(
      draftQuotes.map((q) => q.matchText),
      source
    );
    const evaluated = draftQuotes.map((q, idx) => {
      const m = matches[idx];
      if (m.matched && m.negationTruncated && !q.contextNegated) {
        return {
          q,
          match: { matched: false, mode: 'none', negationTruncated: true, negationPrefix: m.negationPrefix },
        };
      }
      if (m.matched && !q.contextNegated) {
        const clauseQual = inspectSourceSentenceQualifier(source, q.matchText);
        if (clauseQual) {
          return {
            q,
            match: { matched: false, mode: 'none', negationTruncated: true, negationPrefix: clauseQual },
          };
        }
      }
      return { q, match: m };
    });
    const failedQuotes = evaluated.filter((e) => !e.match.matched);
    const negFailures = failedQuotes.filter((e) => e.match.negationTruncated);
    if (failedQuotes.length) {
      checks.push({
        id: 'DOC-01',
        name: 'Quote Grounding & Negation Integrity',
        severity: 'critical',
        status: 'fail',
        summary:
          negFailures.length === failedQuotes.length
            ? `${negFailures.length} quoted phrase${negFailures.length === 1 ? '' : 's'} omitted a governing negation or carve-out in the source document (e.g. "${negFailures[0].match.negationPrefix} ...").`
            : `${failedQuotes.length} of ${draftQuotes.length} quoted phrases failed source grounding or negation checks.`,
        evidence: failedQuotes.map((e) =>
          e.match.negationTruncated
            ? `Negation/carve-out truncated: source qualifies with "${e.match.negationPrefix}", omitted from "${e.q.rawText}".`
            : `Not found in source: "${e.q.rawText}"`
        ),
      });
    } else {
      checks.push({
        id: 'DOC-01',
        name: 'Quote Grounding & Negation Integrity',
        severity: 'critical',
        status: 'pass',
        summary:
          draftQuotes.length === 1
            ? '1 quoted phrase matched in the source with intact negation/carve-out polarity.'
            : `All ${draftQuotes.length} quoted phrases matched in the source with intact negation/carve-out polarity.`,
        evidence: [],
      });
    }
  }

  // DOC-02: Numeric, Currency, Percentage & Unit Fidelity
  const draftQuants = extractQuantities(draft);
  const sourceQuants = extractQuantities(source);
  if (!draftQuants.length) {
    checks.push({
      id: 'DOC-02',
      name: 'Numeric, Currency & Unit Fidelity',
      severity: 'major',
      status: 'skip',
      summary: 'Not evaluated: draft contains no currency, percentage, dosage, clinical-unit, or duration figures.',
      evidence: [],
    });
  } else if (!source) {
    checks.push({
      id: 'DOC-02',
      name: 'Numeric, Currency & Unit Fidelity',
      severity: 'major',
      status: 'fail',
      summary: `Draft cites ${draftQuants.length} quantitative figure${draftQuants.length === 1 ? '' : 's'} with no source document attached.`,
      evidence: draftQuants.map((q) => `Unverified figure: ${q.raw}`),
    });
  } else {
    const sourceNormSet = new Set(sourceQuants.map((q) => q.norm));
    const unseen = [];
    const seenKeys = new Set();
    for (const q of draftQuants) {
      if (!sourceNormSet.has(q.norm) && !seenKeys.has(q.norm)) {
        seenKeys.add(q.norm);
        unseen.push(q);
      }
    }
    if (unseen.length) {
      checks.push({
        id: 'DOC-02',
        name: 'Numeric, Currency & Unit Fidelity',
        severity: 'major',
        status: 'fail',
        summary: `${unseen.length} quantitative figure${unseen.length === 1 ? '' : 's'} in the draft (${unseen.map((u) => u.raw).join(', ')}) ${unseen.length === 1 ? 'does' : 'do'} not appear in the source document.`,
        evidence: [
          ...unseen.map((u) => `Draft figure not in source: ${u.raw}`),
          ...(sourceQuants.length ? [`Source figures found: ${[...new Set(sourceQuants.map((q) => q.raw))].join(', ')}`] : []),
        ],
      });
    } else {
      checks.push({
        id: 'DOC-02',
        name: 'Numeric, Currency & Unit Fidelity',
        severity: 'major',
        status: 'pass',
        summary:
          draftQuants.length === 1
            ? '1 extracted figure appears in the source (entity-to-value binding requires semantic review).'
            : `All ${draftQuants.length} extracted figures appear in the source (entity-to-value binding requires semantic review).`,
        evidence: [],
      });
    }
  }

  // DOC-03: Placeholder & Draft Token Leakage
  const draftLeak = findPlaceholderLeak(draft);
  const sourceLeak = findPlaceholderLeak(source);
  const leakHits = [];
  if (draftLeak) leakHits.push(`Draft: ${draftLeak}`);
  if (sourceLeak) leakHits.push(`Source: ${sourceLeak}`);
  checks.push({
    id: 'DOC-03',
    name: 'Placeholder & Draft Leakage',
    severity: 'critical',
    status: leakHits.length ? 'fail' : 'pass',
    summary: leakHits.length
      ? `Unfilled template token or draft marker leaked (${leakHits[0]}).`
      : 'No unfilled template tokens, TODO markers, or draft placeholders matched.',
    evidence: leakHits,
  });

  // DOC-04: Source Attachment & Completeness
  const refs = findExternalAssetReferences(draft);
  const hasSubstantiveSource = source.length >= 30 && hasAtLeastWords(source, 5);
  if (!draft) {
    checks.push({
      id: 'DOC-04',
      name: 'Source Document Attachment',
      severity: 'major',
      status: 'fail',
      summary: 'Draft text is empty.',
      evidence: ['Enter a draft summary, memo, or note to verify against the source document.'],
    });
  } else if (!hasSubstantiveSource) {
    checks.push({
      id: 'DOC-04',
      name: 'Source Document Attachment',
      severity: 'major',
      status: 'fail',
      summary: refs.passage || refs.visual
        ? `Draft references "${refs.passage || refs.visual}" without a substantive source document attached.`
        : 'Source document is missing or too short (needs at least 5 words and 30 characters).',
      evidence: ['Attach the source excerpt, policy, or order text before running verification.'],
    });
  } else if (refs.visual) {
    checks.push({
      id: 'DOC-04',
      name: 'Source Document Attachment',
      severity: 'major',
      status: 'fail',
      summary: `Draft references an unattached visual figure ("${refs.visual}") that text-only verification cannot inspect.`,
      evidence: [`Visual reference without asset: "${refs.visual}"`],
    });
  } else {
    checks.push({
      id: 'DOC-04',
      name: 'Source Document Attachment',
      severity: 'major',
      status: 'pass',
      summary: 'Substantive source document attached with no unattached visual references.',
      evidence: [],
    });
  }

  const rawElapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start;
  const elapsedMs = Number(Math.max(0, rawElapsed).toFixed(2));
  const failures = checks.filter((c) => c.status === 'fail');
  const skipped = checks.filter((c) => c.status === 'skip');
  const passed = checks.filter((c) => c.status === 'pass');

  return {
    verdict: failures.length ? 'fail' : 'pass',
    scope: 'structural_and_quote_only',
    semanticAccuracyVerified: false,
    cacheHit: false,
    totalChecks: checks.length,
    evaluatedCount: checks.length - skipped.length,
    passedCount: passed.length,
    failedCount: failures.length,
    skippedCount: skipped.length,
    criticalCount: failures.filter((c) => c.severity === 'critical').length,
    majorCount: failures.filter((c) => c.severity === 'major').length,
    quotedCount: draftQuotes.length,
    quantityCount: draftQuants.length,
    elapsedMs,
    llmTokensUsed: 0,
    costUsd: 0,
    checks,
  };
}
