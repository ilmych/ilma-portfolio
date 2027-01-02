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

// Always consume a complete number, even when its unit is missing. Sticky matches
// then read only at the cursor, so a failed suffix cannot retry every digit.
const ISO_CURRENCY = 'USD|EUR|GBP|CAD|AUD|CHF|JPY|CNY|INR|SGD|HKD|SEK|NOK|DKK|NZD|MXN|BRL|ZAR';
const ISO_CURRENCY_SET = new Set(ISO_CURRENCY.split('|'));
const DECIMAL = /\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/;
// A currency sign can follow a unary minus, but the hyphen in "sub-$500" belongs to the word.
const AMOUNT_RE = new RegExp(
  String.raw`(?:(\B[-−])?([$€£¥]|\b(?:${ISO_CURRENCY})\b)\s*)?([-−]?(?:${DECIMAL.source}))`,
  'g'
);
const NEXT_AMOUNT_RE = new RegExp(AMOUNT_RE.source, 'y');
// A minus attached only to the next value is its sign (e.g. "2025 -5.2%").
const INTERVAL_RE = /(?:-\s*|\s+-\s+|\s*[–/]\s*|\s+(to|and)\s+)/iy;
const BETWEEN_CONTEXT_RE =
  /\bbetween\s+(?:(?:about|approx\.?|approximately|around|roughly|nearly|almost|at\s+least|at\s+most|over|under|up\s+to)\s+)?$/i;
const SCHEDULE_LABEL_RE = /\b(?:day|week|month|quarter|year)\s+$/i;
const FREQUENCY_PHRASE_RE = /\b(?:a|per|each|every)\s+(?:day|week|month|quarter|year)\s+$/i;
const YEAR_CONTEXT_RE =
  /\b(?:in|during|since|until)\s+(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+)?$/i;
const MULTIPLIER_RE = /\s*(thousand|million|billion|[kKMB])\b/y;
const MULTIPLIER_POWER = { thousand: 3, k: 3, K: 3, million: 6, M: 6, billion: 9, B: 9 };

// Match prose separately so its capitalization never changes a scientific symbol.
const WORD_UNIT = /(?:(?:business|calendar)[\s-]+)?day|week|month|year|hour|hr|min|minute|unit|basis[\s-]+point|percent|(?:kilo|milli|micro)?gram|(?:milli|deci)?lit(?:er|re)/;
const MEASURE = /[mMkK][gG]|mcg|[uµμ]g|g|ng|[mM][lL]|[µμ]L|L|dL|cm|mm\s*Hg|mm|km|ms|units?|IU|[mM]Eq|bpm|bps|BPS|[mkM]?Hz|[mkM][WV]|[mM]?mol|[mkM]?Pa/;
// Give a following amount priority over a trailing ISO code ("Case 1 USD 50").
const ISO_SUFFIX = String.raw`(?:${ISO_CURRENCY})(?!\s+[-−]?(?:\d|\.\d))`;
const ISO_SUFFIX_RE = new RegExp(String.raw`(?:\s*|-)(${ISO_SUFFIX})(?!\w)`, 'y');
const SYMBOL_RE = new RegExp(String.raw`(?:\s*|-)(${MEASURE.source}|${ISO_SUFFIX}|%)(?!\w)`, 'y');
const WORD_RE = new RegExp(String.raw`[\s-]+(${WORD_UNIT.source})s?\b`, 'iy');
const RATE_RE = /(?:\s*\/\s*|\s+per\s+)/iy;
const RATE_FACTOR_RE = new RegExp(String.raw`(${DECIMAL.source})\s*`, 'y');
const RATE_SYMBOL_RE = new RegExp(String.raw`(${MEASURE.source}|h|s|d|m[2²])(?!\w)`, 'y');
const RECIPIENT = /(?:bank[\s-]+)?account|recipient|vendor|user|employee|customer|client|person|people/;
const RECIPIENT_RE = new RegExp(String.raw`\s+(?:${RECIPIENT.source})s?\b`, 'iy');
const RATE_PERIOD = /sec|second|wk|mo|yr|annum|quarter|calendar[\s-]+(?:week|month|quarter|year)/;
const RATE_COUNT = /dose|tablet|capsule|vial|infusion|spray|actuation|sachet|occurrence|claim|transaction|filing/;
const RATE_WORD_RE = new RegExp(
  String.raw`(${WORD_UNIT.source}|${RECIPIENT.source}|${RATE_PERIOD.source}|${RATE_COUNT.source})s?\b`,
  'iy'
);

const IDENTIFIER_PREFIX_RE =
  /(?:\b(?:sections?|subsections?|sec\.|clauses?|articles?|art\.|tier|level|part|chapter|item|stage|step|phase|table|figure|fig\.|appendix|schedule|exhibit|form|rule|paragraph|line)|§)\s*[-#]?$/i;

// Case-sensitive unit -> [base unit, power of ten]. Keep the denomination
// separate from the value, including each factor in a compound denominator.
const UNIT_SCALE = {
  kg: ['g', 3], mg: ['g', -3], mcg: ['g', -6], ug: ['g', -6],
  µg: ['g', -6], μg: ['g', -6], ng: ['g', -9],
  dL: ['L', -1], mL: ['L', -3], ml: ['L', -3],
  µL: ['L', -6], μL: ['L', -6],
  bps: ['%', -2], percent: ['%', 0],
};

const UNIT_ALIASES = {
  gram: 'g', kilogram: 'kg', milligram: 'mg', microgram: 'mcg',
  liter: 'L', litre: 'L', deciliter: 'dL', decilitre: 'dL', milliliter: 'mL', millilitre: 'mL',
  'basis point': 'bps', BPS: 'bps', h: 'hour', hr: 'hour', min: 'minute', s: 'second', sec: 'second',
  d: 'day', wk: 'week', mo: 'month', yr: 'year', annum: 'year', people: 'person',
  'm²': 'm2', 'mm Hg': 'mmHg', units: 'unit',
};

function canonicalUnit(unit) {
  return Object.hasOwn(UNIT_SCALE, unit) ? UNIT_SCALE[unit] : [unit, 0];
}

// Compare decimal digits and an exponent directly. Floating-point rounding can
// erase cents on large amounts or make exact metric conversions disagree.
function decimalParts(number) {
  const sign = /^[-−]/.test(number) ? '-' : '';
  const [whole, fraction = ''] = number.slice(sign.length).replace(/,/g, '').split('.');
  const digits = (whole + fraction).replace(/^0+/, '');
  if (!digits) return ['0', 0];
  let end = digits.length;
  while (digits[end - 1] === '0') end -= 1;
  return [sign + digits.slice(0, end), digits.length - end - fraction.length];
}

function normalizeQuantity({ number, unit, power, denominators }) {
  const [value, offset] = decimalParts(number);
  const [base, exponent] = canonicalUnit(unit);
  const units = [base];
  let scale = offset + power + exponent;
  for (const denominator of denominators) {
    const [name, shift] = canonicalUnit(denominator.unit);
    // Move only powers of ten into the scale. Keep explicit factors like /24 hours.
    const [digits, factorPower] = denominator.factor ? decimalParts(denominator.factor) : ['1', 0];
    units.push(digits === '1' ? name : `${digits}*${name}`);
    scale -= shift + factorPower;
  }
  return `${value}e${value === '0' ? 0 : scale} ${units.join('/')}`;
}

function matchAt(re, text, index) {
  re.lastIndex = index;
  return re.exec(text);
}

function readUnit(text, index, rate = '') {
  const symbol = matchAt(rate ? RATE_SYMBOL_RE : SYMBOL_RE, text, index);
  const match = symbol || matchAt(rate ? RATE_WORD_RE : WORD_RE, text, index);
  if (!match) {
    // Preserve an unfamiliar attached denominator verbatim. "Per" can also introduce prose.
    const token = rate === '/' && matchAt(/[A-Za-zµμ]+(?!\w)/y, text, index);
    return token ? { unit: token[0], end: index + token[0].length } : null;
  }
  const name = (symbol ? match[1] : match[1].toLowerCase()).replace(/[\s-]+/g, ' ');
  return { unit: UNIT_ALIASES[name] || name, end: index + match[0].length };
}

function isCurrencyUnit(unit) {
  return Boolean(unit && (/^[$€£¥]$/.test(unit) || ISO_CURRENCY_SET.has(unit)));
}

function readQuantity(text, amount, inheritedCurrency = '') {
  const [, sign, prefix, value] = amount;
  const number = sign ? sign + value : value;
  let end = amount.index + amount[0].length;
  const suffix = !prefix && readUnit(text, end);
  let unit = prefix || inheritedCurrency;
  let power = 0;
  let pendingPower = 0;
  let pendingEnd = 0;
  if (suffix) {
    unit = suffix.unit;
    end = suffix.end;
  } else if (unit) {
    const multiplier = matchAt(MULTIPLIER_RE, text, end);
    if (multiplier) {
      power = MULTIPLIER_POWER[multiplier[1]];
      end += multiplier[0].length;
    }
  } else {
    const multiplier = matchAt(MULTIPLIER_RE, text, end);
    if (multiplier) {
      const multEnd = end + multiplier[0].length;
      const iso = matchAt(ISO_SUFFIX_RE, text, multEnd);
      if (iso) {
        unit = iso[1];
        power = MULTIPLIER_POWER[multiplier[1]];
        end = iso.index + iso[0].length;
      } else {
        // Hold bare scale words (e.g. "10k" in "10k-20k USD") until an interval supplies currency.
        pendingPower = MULTIPLIER_POWER[multiplier[1]];
        pendingEnd = multEnd;
      }
    }
  }

  const denominators = [];
  let rate;
  while (unit && (rate = matchAt(RATE_RE, text, end))) {
    const start = end + rate[0].length;
    // Keep slash-separated currency prices such as "USD 100/EUR 90" and "100 USD/90 EUR" independent.
    const nextCurrencyAmount = matchAt(NEXT_AMOUNT_RE, text, start);
    if (nextCurrencyAmount?.[2]) break;
    const factor = matchAt(RATE_FACTOR_RE, text, start);
    const unitStart = start + (factor ? factor[0].length : 0);
    if (factor) {
      const mult = matchAt(MULTIPLIER_RE, text, unitStart);
      if (mult && matchAt(ISO_SUFFIX_RE, text, unitStart + mult[0].length)) break;
    }
    const part = readUnit(text, unitStart, rate[0]);
    // Keep lists of separate strengths ("5 mg/10 mg") and priced currencies ("100 USD/90 EUR") independent.
    if (
      !part ||
      (factor && (canonicalUnit(part.unit)[0] === canonicalUnit(unit)[0] || isCurrencyUnit(part.unit)))
    ) {
      break;
    }
    denominators.push({ unit: part.unit, factor: factor?.[1] });
    end = part.end;
  }
  return { number, unit, prefix, power, pendingPower, pendingEnd, denominators, end };
}

// A single trailing multiplier can apply to both bounds ($10-25k), but a
// larger first amount already has its own scale ($500-1k).
function largerMagnitude(left, right) {
  const [[a, x = ''], [b, y = '']] = [left, right].map((n) => n.replace(/[,−-]/g, '').replace(/^0+/, '').split('.'));
  if (a.length !== b.length) return a.length > b.length;
  return a !== b ? a > b : x.padEnd(y.length, '0') > y.padEnd(x.length, '0');
}

function isIsoDateTriplet(items, seps) {
  if (items.length !== 3 || seps.length !== 2) return false;
  if (seps.some((s) => s.trim() !== '-')) return false;
  if (items.some((it) => it.unit || it.pendingPower)) return false;
  return (
    /^(?:19|20)\d{2}$/.test(items[0].number) &&
    /^(?:0[1-9]|1[0-2])$/.test(items[1].number) &&
    /^(?:0[1-9]|[12]\d|3[01])$/.test(items[2].number)
  );
}

function matchIntervalSep(text, item) {
  const direct = matchAt(INTERVAL_RE, text, item.end);
  if (direct) return { sep: direct, usedPending: false };
  if (!item.unit && item.pendingEnd) {
    const afterPending = matchAt(INTERVAL_RE, text, item.pendingEnd);
    if (afterPending) return { sep: afterPending, usedPending: true };
  }
  return null;
}

function readInterval(text, first, context) {
  const firstLink = matchIntervalSep(text, first);
  if (!firstLink) return null;
  const separator = firstLink.sep;
  const firstWord = separator[1]?.toLowerCase();
  if (firstWord === 'and' && !BETWEEN_CONTEXT_RE.test(context)) return null;
  // In "week 2 – 10 mg" and "in June 2024 to 5%", leave the typed figure for the next scan.
  if (!first.unit && (firstWord === 'to' || /^\s+[-–]/.test(separator[0]))) {
    if (SCHEDULE_LABEL_RE.test(context) && !FREQUENCY_PHRASE_RE.test(context)) return null;
    if (/^(?:19|20)\d{2}$/.test(first.number) && YEAR_CONTEXT_RE.test(context)) return null;
  }

  const pressure = separator[0].trim() === '/';
  const isAnd = firstWord === 'and';
  const items = [first];
  const seps = [];
  const itemStarts = [];
  let lastTypedLen = first.unit ? 1 : 0;
  let usedPending = firstLink.usedPending;
  let curSep = separator;

  while (curSep) {
    const nextAmount = matchAt(NEXT_AMOUNT_RE, text, curSep.index + curSep[0].length);
    if (!nextAmount) break;
    const next = readQuantity(text, nextAmount, first.prefix);
    const word = curSep[1]?.toLowerCase();

    // Stop before a recipient count attached via "to" (e.g. "$500 to 5k vendors", "$10-25k to 5k vendors").
    if (
      first.prefix &&
      !next.prefix &&
      next.unit === first.prefix &&
      !next.denominators.length &&
      word === 'to' &&
      matchAt(RECIPIENT_RE, text, next.end)
    ) {
      break;
    }

    // Stop before a mismatched unit on a subsequent link (e.g. "10 mg - 20 mg - 5 days").
    if (
      items.length >= 2 &&
      next.unit &&
      items[items.length - 1].unit &&
      canonicalUnit(items[items.length - 1].unit)[0] !== canonicalUnit(next.unit)[0]
    ) {
      break;
    }

    items.push(next);
    seps.push(curSep[0]);
    itemStarts.push(nextAmount.index);
    if (next.unit) lastTypedLen = items.length;

    if (pressure || isAnd) break;
    // Never swallow an ISO date (2026-01-02) into a following "to 5 mg".
    if (isIsoDateTriplet(items, seps)) {
      return { skipTo: next.end };
    }

    const nextLink = matchIntervalSep(text, next);
    if (!nextLink) break;
    const nextWord = nextLink.sep[1]?.toLowerCase();
    const nextPressure = nextLink.sep[0].trim() === '/';
    if (nextPressure || nextWord === 'and') break;
    if (next.unit) {
      const peekAmt = matchAt(NEXT_AMOUNT_RE, text, nextLink.sep.index + nextLink.sep[0].length);
      if (!peekAmt) break;
      const peekQty = readQuantity(text, peekAmt, first.prefix);
      if (peekQty.unit && canonicalUnit(next.unit)[0] !== canonicalUnit(peekQty.unit)[0]) break;
    }
    usedPending = usedPending || nextLink.usedPending;
    curSep = nextLink.sep;
  }

  if (items.length >= 2 && !items[items.length - 1].unit) {
    if (lastTypedLen >= 2) {
      items.length = lastTypedLen;
    } else if (lastTypedLen === 1) {
      return null;
    } else {
      return { skipTo: items[items.length - 1].end };
    }
  }
  if (items.length < 2) return null;
  const last = items[items.length - 1];
  if (pressure && (first.unit || last.unit !== 'mmHg')) return null;
  if (usedPending && !isCurrencyUnit(last.unit)) {
    if (first.unit) return null;
    const firstTypedIdx = items.findIndex((it) => Boolean(it.unit));
    // Skip only the untyped scaled prefix so the following typed figure is still verified on its own.
    return { skipTo: firstTypedIdx > 0 ? itemStarts[firstTypedIdx - 1] : last.end };
  }
  // "Limit 5 mg to 2 days" contains two independent quantities.
  if (firstWord && first.unit && canonicalUnit(first.unit)[0] !== canonicalUnit(last.unit)[0]) return null;

  // Reject "$500 to 3 vendors", "$500 to 5k vendors", and "$500 to 5 thousand users" BEFORE scaling first.
  const allTailInherited =
    Boolean(first.prefix) &&
    items.slice(1).every((it) => !it.prefix && it.unit === first.prefix && !it.denominators.length);
  if (allTailInherited && firstWord === 'to' && matchAt(RECIPIENT_RE, text, last.end)) {
    return null;
  }

  // Apply shared trailing units, rates, and currency multipliers across earlier chain bounds.
  const currencyTail = isCurrencyUnit(last.unit);
  for (let i = 0; i < items.length - 1; i += 1) {
    const item = items[i];
    const shareScale = !last.prefix && currencyTail && (!item.unit || item.unit === last.unit);
    if (currencyTail) {
      if (!item.power && item.pendingPower) {
        item.power = item.pendingPower;
      } else if (shareScale && !item.power && last.power && !largerMagnitude(item.number, last.number)) {
        item.power = last.power;
      }
    }
    if (!item.unit || item.prefix) {
      item.unit ||= last.unit;
      if (!item.denominators.length) item.denominators = last.denominators;
    }
  }

  const norm = items.map(normalizeQuantity).join(pressure ? ' / ' : ' to ');
  return { norm, end: last.end, count: items.length };
}

function extractQuantities(text) {
  const s = String(text ?? '').replace(SPELLED_PAREN_NUM_RE, '$1');
  const found = [];
  AMOUNT_RE.lastIndex = 0;
  let amount;
  while ((amount = AMOUNT_RE.exec(s)) !== null) {
    const start = amount.index;
    if (start > 0 && /[A-Za-z0-9_.]/.test(s[start - 1])) continue;
    const context = s.slice(Math.max(0, start - 40), start);
    if (!amount[2] && IDENTIFIER_PREFIX_RE.test(context)) continue;

    const first = readQuantity(s, amount);
    const interval = readInterval(s, first, context);
    if (interval?.skipTo) {
      AMOUNT_RE.lastIndex = interval.skipTo;
      continue;
    }
    if (!interval && !first.unit) continue;
    const end = interval ? interval.end : first.end;
    AMOUNT_RE.lastIndex = end;
    found.push({
      raw: s.slice(start, end),
      norm: interval ? interval.norm : normalizeQuantity(first),
      count: interval ? interval.count : 1,
    });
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
  const quantityCount = draftQuants.reduce((total, q) => total + q.count, 0);
  if (!quantityCount) {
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
      summary: `Draft cites ${quantityCount} quantitative figure${quantityCount === 1 ? '' : 's'} with no source document attached.`,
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
          quantityCount === 1
            ? '1 extracted figure appears in the source (entity-to-value binding requires semantic review).'
            : `All ${quantityCount} extracted figures appear in the source (entity-to-value binding requires semantic review).`,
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
    quantityCount,
    elapsedMs,
    llmTokensUsed: 0,
    costUsd: 0,
    checks,
  };
}
