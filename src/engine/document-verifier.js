// Non-MCQ Document & Claim Verifier: applies the shared Layer 0 Aho-Corasick citation,
// negation-truncation, quantitative drift, and placeholder checks to arbitrary source/draft pairs
// (clinical notes, fintech compliance memos, legal summaries).
import { evaluateCitationsBatch } from './aho-corasick.js';
import { hasAtLeastWords, normalizeOptionForEquality } from './normalize.js';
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
  /\b(?:not|never|avoid|prohibit(?:s|ed|ing)?|contraindicat(?:ed|es|ing)?|forbid(?:s|den|ding)?|ban(?:s|ned|ning)?|without|refrain(?:s|ed|ing)?|cannot|can't|can’t|don't|don’t|doesn't|doesn’t|didn't|didn’t|mustn't|mustn’t|shouldn't|shouldn’t|won't|won’t|refus(?:e|es|ed|ing)|exclud(?:e|es|ed|ing)|omit(?:s|ted|ting)?|den(?:y|ies|ied|ying)|warn(?:s|ed|ing)?\s+against|caution(?:s|ed|ing)?\s+against|no\s+longer)\b/i;

// Extract all double-quoted spans from draft prose (O(n) linear scan, no regex backtracking).
function extractDraftQuotes(draft) {
  const s = String(draft ?? '');
  const quotes = [];
  const openers = new Map([
    ['"', '"'],
    ['\u201c', '\u201d'],
    ['\u00ab', '\u00bb'],
  ]);
  let i = 0;
  while (i < s.length) {
    const closer = openers.get(s[i]);
    if (!closer) {
      i += 1;
      continue;
    }
    const end = s.indexOf(closer, i + 1);
    if (end === -1) break;
    const rawText = s.slice(i + 1, end).trim();
    if (rawText.length >= 2 && rawText.length <= 1000 && (rawText.length >= 4 || /\d/.test(rawText))) {
      const beforeStart = Math.max(0, i - 72);
      const beforeChunk = s.slice(beforeStart, i);
      const lastBreak = Math.max(
        beforeChunk.lastIndexOf('.'),
        beforeChunk.lastIndexOf('!'),
        beforeChunk.lastIndexOf('?'),
        beforeChunk.lastIndexOf(';'),
        beforeChunk.lastIndexOf('\n')
      );
      const localLead = lastBreak === -1 ? beforeChunk : beforeChunk.slice(lastBreak + 1);
      quotes.push({
        rawText,
        startIdx: i,
        endIdx: end,
        contextNegated: DRAFT_NEGATED_LEAD_RE.test(localLead),
      });
    }
    i = end + 1;
  }
  return quotes;
}

// Extract quantitative claims (currency, percentages, measurements, durations) while skipping
// structural references like "Section 4.2", "Tier-2", "Clause 9.1", or gene/enzyme codes ("CYP3A4").
const QUANTITY_RE =
  /(?:[$€£¥]\s*-?\d+(?:,\d{3})*(?:\.\d+)?(?:\s*(?:thousand|million|billion|k|M|B)\b)?|-?\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|mg|Mg|mcg|ug|µg|g|kg|ng|mL|ml|L|dL|cm|mm|km|ms|min|mins|hr|hrs|hours?|business\s+days?|calendar\s+days?|days?|weeks?|months?|years?|bps|%|Hz|kHz|MHz|kW|MW|mV|kV|mol|mmol|Pa|kPa|MPa)\b)/g;

const IDENTIFIER_PREFIX_RE = /\b(?:section|sec\.|clause|article|art\.|tier|level|part|chapter|item|stage|step|phase|table|figure|fig\.|appendix|schedule|exhibit|form|rule|paragraph|line)\s*[-#]?$/i;

function normalizeQuantity(raw) {
  const cleaned = String(raw ?? '')
    .replace(/,/g, '')
    .replace(/([$€£¥])\s+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  // Preserve case for units like mg vs Mg, m vs M, while lowercasing plural duration words
  return normalizeOptionForEquality(cleaned).replace(/\b(business day|calendar day|day|week|month|year|hour|min)s\b/gi, '$1');
}

function extractQuantities(text) {
  const s = String(text ?? '');
  const found = [];
  QUANTITY_RE.lastIndex = 0;
  let m;
  while ((m = QUANTITY_RE.exec(s)) !== null) {
    const start = m.index;
    // Skip alphanumeric codes like CYP3A4 or V2
    if (start > 0 && /[A-Za-z0-9_-]/.test(s[start - 1])) continue;
    const prefix = s.slice(Math.max(0, start - 20), start);
    if (IDENTIFIER_PREFIX_RE.test(prefix)) continue;
    const raw = m[0].trim();
    const norm = normalizeQuantity(raw);
    if (norm) found.push({ raw, norm });
  }
  return found;
}

/**
 * Runs deterministic structural, quote-grounding, negation-preservation, quantitative-drift,
 * and placeholder verification on any (sourceText, draftText) document pair.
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
      summary: 'Not evaluated: no double-quoted phrases in draft (unquoted prose claims require semantic review).',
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
      draftQuotes.map((q) => q.rawText),
      source
    );
    const evaluated = draftQuotes.map((q, idx) => {
      const m = matches[idx];
      const truncated = Boolean(m.matched && m.negationTruncated && !q.contextNegated);
      return {
        q,
        match: truncated
          ? { matched: false, mode: 'none', negationTruncated: true, negationPrefix: m.negationPrefix }
          : m,
      };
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
            ? `${negFailures.length} quoted phrase${negFailures.length === 1 ? '' : 's'} omitted a governing negation in the source document (e.g. "${negFailures[0].match.negationPrefix} ...").`
            : `${failedQuotes.length} of ${draftQuotes.length} quoted phrases failed source grounding or negation checks.`,
        evidence: failedQuotes.map((e) =>
          e.match.negationTruncated
            ? `Negation-truncated quote: source says "${e.match.negationPrefix} ${e.q.rawText}", not "${e.q.rawText}".`
            : `Not found in source: "${e.q.rawText}"`
        ),
      });
    } else {
      checks.push({
        id: 'DOC-01',
        name: 'Quote Grounding & Negation Integrity',
        severity: 'critical',
        status: 'pass',
        summary: `All ${draftQuotes.length} quoted phrase${draftQuotes.length === 1 ? '' : 's'} matched in the source with intact negation polarity.`,
        evidence: [],
      });
    }
  }

  // DOC-02: Numeric, Currency & Timeframe Fidelity
  const draftQuants = extractQuantities(draft);
  const sourceQuants = extractQuantities(source);
  if (!draftQuants.length) {
    checks.push({
      id: 'DOC-02',
      name: 'Numeric, Currency & Unit Fidelity',
      severity: 'major',
      status: 'skip',
      summary: 'Not evaluated: draft contains no currency, dosage, percentage, or timeframe figures.',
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
        summary: `${unseen.length} quantitative figure${unseen.length === 1 ? '' : 's'} in the draft (${unseen.map((u) => u.raw).join(', ')}) do not appear in the source document.`,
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
        summary: `All ${draftQuants.length} quantitative figure${draftQuants.length === 1 ? '' : 's'} in the draft match source values and units.`,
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
