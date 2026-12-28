// Deterministic Layer 0 audit checks (DET-01 through DET-10) and pool diversity analysis.
import {
  ANTONYM_GROUPS,
  STOPWORDS,
  VALID_KEYS,
  countWords,
  hasAtLeastWords,
  hasStructuredTable,
  normalizeCitationText,
  normalizeOptionForEquality,
  normalizeText,
  stripTags,
  stripTrailingPeriods,
} from './normalize.js';
import { UNICODE_HSPACE_RE, extractQuotedSpans } from './quote-extraction.js';
import {
  evaluateCitationsBatch,
  extractQuotedSpansCached,
  findExternalAssetReferencesCached,
  findPlaceholderLeakCached,
  lookupDet04Cached,
  storeDet04Cached,
} from './aho-corasick.js';

const LARGE_CACHE_THRESHOLD = 256;
const LARGE_CACHE_SLOTS = 8;
function promoteLru(cache, idx) {
  if (idx <= 0) return;
  const entry = cache[idx];
  for (let i = idx; i > 0; i -= 1) cache[i] = cache[i - 1];
  cache[0] = entry;
}

const _assertedLettersCache = [];
function extractAssertedOptionLettersCached(text) {
  const raw = String(text ?? '');
  if (raw.length < LARGE_CACHE_THRESHOLD) return extractAssertedOptionLetters(raw);
  for (let i = _assertedLettersCache.length - 1; i >= 0; i -= 1) {
    const e = _assertedLettersCache[i];
    if (e.raw === raw) return promoteLru(_assertedLettersCache, i).out;
  }
  const out = extractAssertedOptionLetters(raw);
  if (_assertedLettersCache.length >= LARGE_CACHE_SLOTS) _assertedLettersCache.shift();
  _assertedLettersCache.push({ raw, out });
  return out;
}


function contentTokens(str) {
  return new Set(
    normalizeText(str)
      .split(' ')
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );
}

function tokenJaccard(a, b) {
  const setA = new Set(normalizeText(a).split(' ').filter((w) => w.length > 2));
  const setB = new Set(normalizeText(b).split(' ').filter((w) => w.length > 2));
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function tokenContainment(aSet, bSet) {
  if (!aSet.size || !bSet.size) return 0;
  let inter = 0;
  for (const w of aSet) {
    if (bSet.has(w)) inter += 1;
  }
  return inter / Math.min(aSet.size, bSet.size);
}

function hasNegationWord(text) {
  return /\b(?:not|never|no|none|neither|nor|cannot|can't|won't|without)\b/i.test(text);
}

function hasAntonymSwap(a, b) {
  const setA = new Set(normalizeText(a).split(' '));
  const setB = new Set(normalizeText(b).split(' '));
  for (const [side1, side2] of ANTONYM_GROUPS) {
    const a1 = side1.some((w) => setA.has(w));
    const a2 = side2.some((w) => setA.has(w));
    const b1 = side1.some((w) => setB.has(w));
    const b2 = side2.some((w) => setB.has(w));
    if ((a1 && !a2 && b2 && !b1) || (a2 && !a1 && b1 && !b2)) {
      return true;
    }
  }
  return false;
}

const COMPLEMENTARY_HIGH_STEM_RE =
  /\b(?:first|primary|top|highest|most|earliest|largest|greatest|above|maximum|longest|fastest|strongest|leading)\b/i;
const COMPLEMENTARY_LOW_STEM_RE =
  /\b(?:second|secondary|next|below|under|lower|lowest|least|later|last|final|smaller|smallest|less|fewer|fewest|minimum|shortest|slowest|weakest|trailing|remaining|other)\b/i;

const DISTINCT_SCOPE_PAIRS = [
  ['west', 'east'],
  ['western', 'eastern'],
  ['north', 'south'],
  ['northern', 'southern'],
  ['domestic', 'international'],
  ['retail', 'wholesale'],
  ['inpatient', 'outpatient'],
  ['urban', 'rural'],
  ['summer', 'winter'],
  ['spring', 'autumn'],
  ['adult', 'pediatric'],
  ['standard', 'premium'],
  ['basic', 'enterprise'],
  ['public', 'private'],
];

function haveDistinctStemScopes(stemA, stemB, keyTextA, keyTextB) {
  const a = String(stemA ?? '').trim();
  const b = String(stemB ?? '').trim();
  if (!a || !b) return false;
  const normA = normalizeText(a);
  const normB = normalizeText(b);
  const toksA = new Set(normA.split(' '));
  const toksB = new Set(normB.split(' '));
  for (const [s1, s2] of DISTINCT_SCOPE_PAIRS) {
    if ((toksA.has(s1) && !toksA.has(s2) && toksB.has(s2) && !toksB.has(s1)) || (toksA.has(s2) && !toksA.has(s1) && toksB.has(s1) && !toksB.has(s2))) {
      return true;
    }
  }
  // Distinct numbered/lettered scope labels in parallel stems (e.g. "Branch A" vs "Branch B", "Tier 1" vs "Tier 2", "Section 4.2" vs "Section 4.3")
  const labelRe = /\b(?:branch|region|tier|group|plan|trial|phase|part|section|clause|cohort|site|office|department|division|fund|account)\s+([a-z0-9]+(?:\.[0-9]+)*)\b/gi;
  const labelsOf = (str) => {
    const out = new Set();
    let m;
    while ((m = labelRe.exec(str)) !== null) out.add(m[0].toLowerCase());
    return out;
  };
  const la = labelsOf(a);
  const lb = labelsOf(b);
  if (la.size && lb.size) {
    let anyShared = false;
    for (const x of la) if (lb.has(x)) anyShared = true;
    if (!anyShared) return true;
  }
  // Fallback: if each stem has a unique scope word that also appears in its own keyed answer (and not in the sibling's)
  const keyToksA = contentTokens(keyTextA);
  const keyToksB = contentTokens(keyTextB);
  const uniqueStemA = [...contentTokens(a)].filter((w) => !toksB.has(w) && keyToksA.has(w) && !keyToksB.has(w));
  const uniqueStemB = [...contentTokens(b)].filter((w) => !toksA.has(w) && keyToksB.has(w) && !keyToksA.has(w));
  return uniqueStemA.length > 0 && uniqueStemB.length > 0;
}

function areStemsComplementary(stemA, stemB) {
  const a = String(stemA ?? '').trim();
  const b = String(stemB ?? '').trim();
  if (!a || !b) return false;
  if (hasNegationWord(a) !== hasNegationWord(b)) return true;
  if (hasAntonymSwap(a, b)) return true;
  const aHigh = COMPLEMENTARY_HIGH_STEM_RE.test(a) && !COMPLEMENTARY_LOW_STEM_RE.test(a);
  const bLow = COMPLEMENTARY_LOW_STEM_RE.test(b) && !COMPLEMENTARY_HIGH_STEM_RE.test(b);
  const bHigh = COMPLEMENTARY_HIGH_STEM_RE.test(b) && !COMPLEMENTARY_LOW_STEM_RE.test(b);
  const aLow = COMPLEMENTARY_LOW_STEM_RE.test(a) && !COMPLEMENTARY_HIGH_STEM_RE.test(a);
  return (aHigh && bLow) || (bHigh && aLow);
}

function extractNumericTokens(text) {
  return (String(text ?? '').match(/(?:[$€£¥]\s*)?-?\d+(?:,\d{3})*(?:\.\d+)?%?/g) || []).map((t) =>
    t.replace(/\s+/g, '').replace(/,/g, '')
  );
}

function stripNumericTokensToTemplate(text) {
  return contentTokens(String(text ?? '').replace(/(?:[$€£¥]\s*)?-?\d+(?:,\d{3})*(?:\.\d+)?%?/g, ' '));
}

/**
 * Structural cross-item contradiction detector for DET-07 (two items citing the same quoted passage span).
 * Flags conflict ONLY on concrete structural evidence (never blind low-Jaccard guessing):
 *   1. Direct polarity or antonym flip between keyed conclusions (exempt when stems ask complementary/opposite questions).
 *   2. Mutual-exclusion collision: one item's keyed answer directly matches a wrong distractor of the sibling item.
 *   3. Contrast-clause split: the shared span explicitly contrasts "X, not Y" / "X over Y" / "X versus Y", and the two items key opposite sides.
 *   4. Numeric obligation/value conflict on parallel keyed conclusions with identical surrounding phrasing (e.g. "7 years" vs "3 years").
 */
function detectSiblingKeyConflict(primaryItem, primaryKey, sibItem, sibKey, sharedSpan) {
  const primaryKeyText = String(primaryItem?.options?.[primaryKey] ?? '').trim();
  const sibKeyText = String(sibItem?.options?.[sibKey] ?? '').trim();

  if (!primaryKeyText || !sibKeyText) {
    return primaryKey !== sibKey;
  }

  if (normalizeOptionForEquality(primaryKeyText) === normalizeOptionForEquality(sibKeyText)) {
    return false;
  }

  const complementaryStems =
    areStemsComplementary(primaryItem?.stem, sibItem?.stem) ||
    haveDistinctStemScopes(primaryItem?.stem, sibItem?.stem, primaryKeyText, sibKeyText);

  // Signal 1: Direct negation or antonym flip between keyed conclusions (skip if stems ask complementary/inverted questions)
  if (
    !complementaryStems &&
    (hasNegationWord(primaryKeyText) !== hasNegationWord(sibKeyText) || hasAntonymSwap(primaryKeyText, sibKeyText))
  ) {
    return true;
  }

  const pToks = contentTokens(primaryKeyText);
  const sToks = contentTokens(sibKeyText);

  // Signal 2: One item's keyed answer collides with a distractor of the other item (on non-complementary stems)
  if (!complementaryStems) {
    const keyOverlap = tokenContainment(pToks, sToks);

    const sibDistractors = ['A', 'B', 'C', 'D']
      .filter((k) => k !== sibKey)
      .map((k) => String(sibItem?.options?.[k] ?? '').trim())
      .filter(Boolean);
    for (const d of sibDistractors) {
      const ov = tokenContainment(pToks, contentTokens(d));
      if (ov >= 0.6 && ov > keyOverlap + 0.15) {
        return true;
      }
    }

    const primaryDistractors = ['A', 'B', 'C', 'D']
      .filter((k) => k !== primaryKey)
      .map((k) => String(primaryItem?.options?.[k] ?? '').trim())
      .filter(Boolean);
    for (const d of primaryDistractors) {
      const ov = tokenContainment(sToks, contentTokens(d));
      if (ov >= 0.6 && ov > keyOverlap + 0.15) {
        return true;
      }
    }
  }

  // Signal 3: Shared quoted span contrasts two poles ("X, not Y" / "X over Y" / "X versus Y")
  // and the two items key opposite sides of that contrast.
  const contrastMatch = String(sharedSpan ?? '').match(/^(.+?)\b(?:,?\s*not|over|versus|vs\.?)\s+([^,.;]+)$/i);
  if (contrastMatch && !complementaryStems) {
    const posToks = contentTokens(contrastMatch[1]);
    const negToks = contentTokens(contrastMatch[2]);
    const overlapCount = (a, b) => {
      let c = 0;
      for (const w of a) if (b.has(w)) c += 1;
      return c;
    };
    const pPos = overlapCount(pToks, posToks);
    const pNeg = overlapCount(pToks, negToks);
    const sPos = overlapCount(sToks, posToks);
    const sNeg = overlapCount(sToks, negToks);

    const pOnPos = pPos >= 2 && pNeg === 0;
    const pOnNeg = pNeg >= 2 && pNeg > pPos;
    const sOnPos = sPos >= 2 && sNeg === 0;
    const sOnNeg = sNeg >= 2 && sNeg > sPos;
    if ((pOnPos && sOnNeg) || (pOnNeg && sOnPos)) {
      return true;
    }
  }

  // Signal 4: Parallel numeric obligation/value conflict (e.g. "For 7 years under Section 4.2" vs "For 3 years under Section 4.2")
  if (!complementaryStems) {
    const pNums = extractNumericTokens(primaryKeyText);
    const sNums = extractNumericTokens(sibKeyText);
    if (pNums.length > 0 && sNums.length > 0 && pNums.join('|') !== sNums.join('|')) {
      const pTpl = stripNumericTokensToTemplate(primaryKeyText);
      const sTpl = stripNumericTokensToTemplate(sibKeyText);
      const tplOverlap = tokenContainment(pTpl, sTpl);
      if (pTpl.size >= 1 && sTpl.size >= 1 && tplOverlap >= 0.75) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Extracts explicitly asserted option letters (A/B/C/D) from an assessment rationale (DET-08).
 * Handles concessive distractor notes ("Although B..., the answer is C"), partial-credit distractor rejections
 * ("Choice C correctly identifies X but misses Y; choice B is correct"), misconception framing, bold/colon headers,
 * and ignores English article "A" and musical keys ("C major").
 */
export function extractAssertedOptionLetters(rationale) {
  const raw = String(rationale ?? '')
    .replace(/’/g, "'")
    .replace(UNICODE_HSPACE_RE, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(/[*`]+/g, '');
  if (!raw.trim()) return [];

  const sentences = raw.split(/(?<=[.!?\n])\s+/);
  const asserted = [];

  const isBareArticleA = (text, letterEndIdx, letter) => {
    if (letter !== 'A') return false;
    const after = text.slice(letterEndIdx).trimStart();
    if (!after) return false;
    const nextWord = (after.match(/^([a-zA-Z]+)/) || [])[1];
    if (!nextWord) return false;
    if (/^[a-z]/.test(nextWord)) {
      const okFollow = new Set([
        'is', 'was', 'and', 'or', 'because', 'since', 'which', 'that', 'correctly', 'best',
        'accurately', 'directly', 'clearly', 'properly', 'here', 'due', 'given', 'as', 'matches',
      ]);
      return !okFollow.has(nextWord);
    }
    return false;
  };

  const isMusicOrDomainLabel = (text, letterIdx, letterEndIdx) => {
    const before = text.slice(Math.max(0, letterIdx - 14), letterIdx);
    const after = text.slice(letterEndIdx, letterEndIdx + 14);
    if (/\b(?:vitamin|type|group|grade|blood|phase|part|section|figure|source|appendix|table)\s+$/i.test(before)) {
      return true;
    }
    if (/^\s+(?:major|minor|flat|sharp)\b/i.test(after)) {
      return true;
    }
    return false;
  };

  const patterns = [
    {
      re: /\b(?:correct\s+)?(?:answer|choice|option|response|key)\s+is\s+not\s+(?:(?:choice|option)\s+)?\(?([A-Da-d])\)?,?\s+but\s+(?:(?:choice|option)\s+)?\(?([A-Da-d])\)?(?![a-zA-Z])/gi,
      group: 2,
      allowLower: true,
    },
    {
      re: /\b(?:(?:the\s+)?(?:correct|right|best)\s+(?:answer|choice|option|response)|(?:the\s+)?(?:answer|key)|correct)(?:\s+here)?(?:\s+is(?:[ \t]{0,4}:)?|[ \t]{0,4}[:=])\s*(?:(?:choice|option)\s+)?\(?([A-Da-d])\)?(?![a-zA-Z])/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /\b(?:this|which)\s+makes\s+(?:(?:choice|option)\s+)?\(?([A-Da-d])\)?\s+the\s+(?:correct|right|best)\s+(?:answer|choice|option|response)\b/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /\b(?:choice|option)\s+\(?([A-Da-d])\)?\s+(?:correctly|best|accurately|directly)\s+(?:identifies|describes|explains|states|answers|reflects|captures|summarizes|matches|shows|supports)\b/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /\b(?:choice|option)\s+\(?([A-Da-d])\)?\s+(?:best\s+fits|fits\s+best)\b/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /\b(?:choice|option)\s+\(?([A-Da-d])\)?\s+is\s+(?:(?:actually|directly|clearly|also)\s+)?(?:the\s+)?(?:correct|right|best|supported)(?:\s+(?:answer|choice|option|response))?\b/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /\b(?:the\s+)?(?:passage|excerpt|text|evidence|data|policy|source|record)\s+(?:directly\s+|clearly\s+)?supports?\s+(?:(?:choice|option)\s+)?\(?([A-D])\)?(?![a-zA-Z])/g,
      group: 1,
      allowLower: false,
    },
    {
      re: /(?:^|[,;]\s*|\b(?:therefore|thus|so|hence|only)(?:,\s*|\s+))\(([A-Da-d])\)\s+(?:is\s+(?:(?:actually|directly|clearly|also)\s+)?(?:the\s+)?(?:correct|right|best|supported)(?:\s+(?:answer|choice|option|response))?|best\s+fits|fits\s+best)\b/gi,
      group: 1,
      allowLower: true,
    },
    {
      re: /(?:^|[,;]\s*|\b(?:therefore|thus|so|hence|only)(?:,\s*|\s+))([A-D])\s+is\s+(?:(?:actually|directly|clearly|also)\s+)?(?:the\s+)?(?:correct|right|best|supported)(?:\s+(?:answer|choice|option|response))?\b/gi,
      group: 1,
      allowLower: false,
    },
    {
      re: /\b(?:therefore|thus|hence|so|it\s+is)(?:,\s*|\s+)(?:choice|option)\s+\(?([A-Da-d])\)?(?![a-zA-Z])/gi,
      group: 1,
      allowLower: true,
    },
  ];

  for (const rawSent of sentences) {
    const clauses = rawSent.split(/;\s*(?:however(?:,\s*|\s+))?|,\s+(?:but|however|yet)\s+/i);
    for (const rawClause of clauses) {
      let clause = rawClause.trim();
      if (!clause) continue;

      clause = clause.replace(/^\s*(?:Although|Though|Even\s+though|While)\b[^,]{1,90},\s*/i, '');

      // Skip misconception, reported-belief, refuted-claim, and partial-credit distractor rejection clauses
      if (
        /\b(?:many\s+students|students?\s+(?:often|frequently|commonly|might|may|could|sometimes)|a\s+common\s+(?:error|mistake|misconception)|some\s+(?:may\s+)?think|tempting\s+to\s+think|is\s+the\s+best\s+distractor|distractor|(?:incorrectly|mistakenly|erroneously|falsely|wrongly)\s+(?:choose|pick|select|believe|think|assume)|(?:the\s+)?(?:claim|statement|idea|assertion|suggestion|argument|belief|notion)\s+that\b[^.;!?\n]{1,80}\bis\s+(?:false|incorrect|wrong|untrue|invalid|unsupported|mistaken)\b|(?:it\s+is\s+)?(?:false|incorrect|wrong|untrue|mistaken)\s+to\s+(?:say|claim|state|argue)\b|only\s+in\s+[a-z]+|\bbut\s+(?:misses|fails|lacks|ignores|overlooks|omits|does\s+not|doesn't|contradicts|misstates|leaves\s+out))\b/i.test(
          clause
        )
      ) {
        continue;
      }

      for (const { re, group, allowLower } of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(clause)) !== null) {
          const rawLetter = m[group];
          if (!rawLetter) continue;
          const isUpper = rawLetter === rawLetter.toUpperCase();
          if (!isUpper) {
            if (!allowLower) continue;
            // For bare lowercase 'a' without 'choice/option' or parentheses (e.g. "the answer is a..."), require explicit choice/option/parens
            const hasExplicitMarker = /\b(?:choice|option)\s+\(?[a-d]\)?|\([a-d]\)/i.test(m[0]);
            if (rawLetter.toLowerCase() === 'a' && !hasExplicitMarker) continue;
          }
          const letter = rawLetter.toUpperCase();
          const letterPosInMatch = m[0].lastIndexOf(rawLetter);
          const letterStart = m.index + letterPosInMatch;
          const letterEnd = letterStart + rawLetter.length;
          if (isMusicOrDomainLabel(clause, letterStart, letterEnd)) continue;
          if (isBareArticleA(clause, letterEnd, letter)) continue;
          asserted.push({ letter, phrase: m[0].trim() });
        }
      }
    }
  }

  return asserted;
}

/**
 * Extracts explicitly negated/rejected option letters from a rationale (e.g. "Choice A is incorrect", "Option B is wrong")
 * so DET-08 catches rationales that directly reject the active correctKey even without asserting another letter.
 */
export function extractNegatedOptionLetters(rationale) {
  const raw = String(rationale ?? '')
    .replace(/’/g, "'")
    .replace(UNICODE_HSPACE_RE, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(/[*`]+/g, '');
  if (!raw.trim()) return [];

  const sentences = raw.split(/(?<=[.!?\n])\s+/);
  const negated = [];
  const patterns = [
    {
      re: /\b(?:choice|option|answer)\s+\(?([A-Da-d])\)?\s+(?:is|was)\s+(?:not\s+(?:the\s+)?(?:correct|right|best|supported|valid)|incorrect|wrong|false|unsupported)\b/gi,
      allowLower: true,
    },
    {
      re: /(?:^|[.;,\n]\s*)\(([A-Da-d])\)\s+(?:is|was)\s+(?:not\s+(?:the\s+)?(?:correct|right|best|supported|valid)|incorrect|wrong|false|unsupported)\b/gi,
      allowLower: true,
    },
    {
      re: /(?:^|[.;,\n]\s*)([A-D])\s+(?:is|was)\s+(?:not\s+(?:the\s+)?(?:correct|right|best|supported|valid)|incorrect|wrong|false|unsupported)\b/g,
      allowLower: false,
    },
  ];

  for (const rawSent of sentences) {
    const clauses = rawSent.split(/;\s*|,\s+(?:but|however|yet)\s+/i);
    for (const rawClause of clauses) {
      let clause = rawClause.trim();
      if (!clause) continue;
      if (/\b(?:many\s+students|students?\s+(?:might|may|could|often|wrongly|incorrectly)|mistakenly\s+(?:think|believe|assume)|false\s+to\s+say)\b/i.test(clause)) {
        continue;
      }
      for (const { re, allowLower } of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(clause)) !== null) {
          const rawLetter = m[1];
          if (!rawLetter) continue;
          if (!allowLower && rawLetter !== rawLetter.toUpperCase()) continue;
          negated.push({ letter: rawLetter.toUpperCase(), phrase: m[0].trim() });
        }
      }
    }
  }
  return negated;
}

const CANNED_FEEDBACK_RE =
  /^(?:(?:(?:option|choice)\s+[a-d]|that|this)\s+is\s+)?(?:incorrect|wrong(?:\s+answer)?|not\s+(?:quite|correct|the\s+correct\s+answer)|no|try\s+again)[.!,]?(?:\s+(?:please\s+)?(?:review\s+the\s+(?:passage|text|question|graph|figure)|re-?read\s+the\s+(?:passage|text)|try\s+again|this\s+is\s+not\s+the\s+correct\s+answer|that\s+is\s+not\s+correct|choose\s+another\s+answer|and\s+try\s+again)[.!]?){0,2}$/i;

/**
 * Run all 9 deterministic Layer 0 EdTech assessment verification checks on an item
 * (and optional sibling items from the same passage/bank).
 */
export function runDeterministicAudit(item, { bypassCache = false } = {}) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let cacheHit = false;
  const stem = String(item?.stem ?? '').trim();
  const options = item?.options && typeof item.options === 'object' ? item.options : {};
  const correctKey = String(item?.correctKey ?? '').trim().toUpperCase();
  const passage = String(item?.passage ?? '').trim();
  const hasVisualAsset = Boolean(item?.hasVisualAsset);
  const rationale = String(item?.rationale ?? '').trim();
  const feedback = item?.feedback && typeof item.feedback === 'object' ? item.feedback : {};
  const siblings = Array.isArray(item?.siblings) ? item.siblings : [];

  const keys = ['A', 'B', 'C', 'D'];
  const optionEntries = keys.map((k) => [k, String(options[k] ?? '').trim()]);

  const checks = [];

  // DET-01: Schema & Answer Key Contract
  {
    const issues = [];
    const fieldIssues = [];
    if (stem.length < 15) {
      const msg = 'Question stem is missing or shorter than 15 characters.';
      issues.push(msg);
      fieldIssues.push({ field: 'stem', message: msg });
    }
    const missingKeys = optionEntries.filter(([, text]) => !text).map(([k]) => k);
    if (missingKeys.length) {
      issues.push(`Missing option text for: ${missingKeys.join(', ')}.`);
      for (const mk of missingKeys) {
        fieldIssues.push({ field: `opt-${mk}`, message: `Option ${mk} is blank.` });
      }
    }
    if (!correctKey || !VALID_KEYS.has(correctKey)) {
      const msg = `Answer key "${correctKey || '(blank)'}" must be one of A, B, C, or D.`;
      issues.push(msg);
      fieldIssues.push({ field: 'key', message: msg });
    }
    if (rationale.length < 20) {
      const msg = 'Answer rationale is missing or shorter than 20 characters.';
      issues.push(msg);
      fieldIssues.push({ field: 'rationale', message: msg });
    }
    checks.push({
      id: 'DET-01',
      name: 'Schema & Answer Key Contract',
      severity: 'critical',
      status: issues.length ? 'fail' : 'pass',
      summary: issues.length
        ? issues.join(' ')
        : `Required fields present for 4-option item keyed to ${correctKey}.`,
      evidence: issues,
      fieldIssues,
    });
  }

function isAllCapsProseText(str) {
  const words = String(str ?? '')
    .split(/\s+/)
    .map((t) => t.replace(/[^A-Za-z]/g, ''))
    .filter((w) => w.length >= 2);
  return words.length >= 2 && words.every((w) => w === w.toUpperCase());
}

/**
 * Groups items (options or distractor feedback) that are duplicates after normalization,
 * including mechanical ALL-CAPS prose ("READ THE VALUE OF A FROM THE CHART.") matched
 * against mixed-case ("Read the value of A from the chart." or "Read the value of a from the graph.")
 * while keeping mixed-case label/unit pairs ("wire A" vs "wire a", "5 A" vs "5 a", "5 m" vs "5 M") distinct.
 */
function groupNormalizedDuplicates(entries) {
  const foldStandaloneA = (s) => s.replace(/(?<!\d )(?<![A-Za-z0-9])A(?![A-Za-z0-9])/g, 'a');
  const groups = [];
  for (const entry of entries) {
    if (!entry.norm) continue;
    const entryAllCaps = isAllCapsProseText(entry.raw);
    let matched = null;
    for (const grp of groups) {
      const hit = grp.some((prev) => {
        if (prev.norm === entry.norm) return true;
        if (prev.allCaps !== entryAllCaps && foldStandaloneA(prev.norm) === foldStandaloneA(entry.norm)) {
          return true;
        }
        return false;
      });
      if (hit) {
        matched = grp;
        break;
      }
    }
    if (matched) {
      matched.push({ ...entry, allCaps: entryAllCaps });
    } else {
      groups.push([{ ...entry, allCaps: entryAllCaps }]);
    }
  }
  return groups.filter((grp) => grp.length >= 2);
}

  // DET-02: Duplicate & Colliding Options (science/SI/operator-safe equality)
  {
    const supplied = optionEntries.filter(([, text]) => text.length > 0);
    if (supplied.length < 2) {
      checks.push({
        id: 'DET-02',
        name: 'Duplicate & Colliding Options',
        severity: 'critical',
        status: 'skip',
        summary: `Not evaluated: ${supplied.length} of 4 answer options supplied (needs at least 2).`,
        evidence: [],
        fieldIssues: [],
      });
    } else {
      const collisions = groupNormalizedDuplicates(
        supplied.map(([k, text]) => ({ k, raw: text, norm: normalizeOptionForEquality(text) }))
      ).map((grp) => grp.map((x) => x.k));
      const failed = collisions.length > 0;
      const evidence = collisions.map(
        (g) => `Options ${g.join(' & ')} normalize to "${normalizeOptionForEquality(options[g[0]])}"`
      );
      const fieldIssues = [];
      collisions.forEach((g, idx) => {
        for (const k of g) fieldIssues.push({ field: `opt-${k}`, message: evidence[idx] });
      });
      const blankCount = 4 - supplied.length;
      checks.push({
        id: 'DET-02',
        name: 'Duplicate & Colliding Options',
        severity: 'critical',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `Duplicate options detected: ${collisions.map((g) => `${g.join(' and ')} collapse to identical text`).join('; ')}.`
          : blankCount > 0
            ? `No duplicates among ${supplied.length} supplied options (${blankCount} blank).`
            : 'All 4 answer options are distinct after whitespace, sign, and prose-case normalization.',
        evidence,
        fieldIssues,
      });
    }
  }

  // DET-03: Option-Length Balance
  {
    const counts = optionEntries.map(([k, text]) => ({ k, n: countWords(text) }));
    const maxW = Math.max(0, ...counts.map((c) => c.n));
    const hasAll4 = counts.every((c) => c.n > 0);
    if (!hasAll4 || !VALID_KEYS.has(correctKey) || maxW <= 5) {
      checks.push({
        id: 'DET-03',
        name: 'Option-Length Balance',
        severity: 'major',
        status: 'skip',
        summary:
          maxW <= 5 && hasAll4
            ? `Not evaluated: short-phrase options (max ${maxW} word${maxW === 1 ? '' : 's'}) are exempt from length-cueing ratios.`
            : 'Not evaluated: requires 4 non-empty options and a valid key.',
        evidence: [],
        fieldIssues: [],
      });
    } else {
      const keyEntry = counts.find((c) => c.k === correctKey);
      const distEntries = counts.filter((c) => c.k !== correctKey);
      const meanDist = distEntries.reduce((acc, d) => acc + d.n, 0) / distEntries.length;
      const longestDist = distEntries.reduce((best, d) => (d.n > best.n ? d : best), distEntries[0]);

      const keyRatio = meanDist > 0 ? keyEntry.n / meanDist : 1;
      const distRatio = keyEntry.n > 0 ? longestDist.n / keyEntry.n : 1;

      const issues = [];
      const fieldIssues = [];
      const wLabel = (n) => `${n} word${n === 1 ? '' : 's'}`;
      if (keyRatio > 1.35 && keyEntry.n - meanDist >= 4) {
        const msg = `Keyed option ${correctKey} (${wLabel(keyEntry.n)}) is ${keyRatio.toFixed(2)}× the mean distractor length (${meanDist.toFixed(1)} words): length-cueing violation (limit ≤ 1.35×).`;
        issues.push(msg);
        fieldIssues.push({ field: `opt-${correctKey}`, message: msg });
      }
      if (distRatio > 1.5 && longestDist.n - keyEntry.n >= 5) {
        const msg = `Distractor ${longestDist.k} (${wLabel(longestDist.n)}) is ${distRatio.toFixed(2)}× the keyed answer (${wLabel(keyEntry.n)}): non-parallel option length (limit ≤ 1.50×).`;
        issues.push(msg);
        fieldIssues.push({ field: `opt-${longestDist.k}`, message: msg });
      }
      const failed = issues.length > 0;
      checks.push({
        id: 'DET-03',
        name: 'Option-Length Balance',
        severity: 'major',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `Option-length asymmetry detected (key ${correctKey}: ${wLabel(keyEntry.n)} vs. ${meanDist.toFixed(1)}-word distractor average).`
          : `Balanced option lengths: key ${correctKey} is ${wLabel(keyEntry.n)} vs. ${meanDist.toFixed(1)}-word distractor average (${keyRatio.toFixed(2)}×).`,
        evidence: issues,
        fieldIssues,
      });
    }
  }

  // DET-04: Grounded Passage Citations
  {
    const stemQuotes = bypassCache
      ? extractQuotedSpans(stem, 14, { withMeta: true, field: 'stem' })
      : extractQuotedSpansCached(stem, 'stem');
    const ratQuotes = bypassCache
      ? extractQuotedSpans(rationale, 14, { withMeta: true, field: 'rationale' })
      : extractQuotedSpansCached(rationale, 'rationale');
    const cachedDet04 =
      !bypassCache && (passage.length >= LARGE_CACHE_THRESHOLD || stemQuotes.length + ratQuotes.length >= 16)
        ? lookupDet04Cached(stemQuotes, ratQuotes, passage)
        : null;
    if (cachedDet04) {
      cacheHit = true;
      checks.push(cachedDet04);
    } else {
      const rawQuotes =
        stemQuotes.length === 0
          ? ratQuotes
          : ratQuotes.length === 0
            ? stemQuotes
            : [...stemQuotes, ...ratQuotes];
      const attributedQuotes = rawQuotes.filter((q) => q.attributed);
      const verifiableQuotes = attributedQuotes.filter((q) => !q.tooShort);
      const skippedShort = attributedQuotes.filter((q) => q.tooShort);

      let det04Check;
      if (!verifiableQuotes.length) {
        det04Check = {
          id: 'DET-04',
          name: 'Grounded Passage Citations',
          severity: 'major',
          status: 'skip',
          summary: skippedShort.length
            ? `Not evaluated: ${skippedShort.length} attributed citation${skippedShort.length === 1 ? ' is' : 's are'} a single non-numeric character.`
            : passage
              ? 'Not evaluated: no attributed source quote found in stem or rationale (unquoted factual claims require semantic review).'
              : 'Not evaluated: stem and rationale contain no attributed passage citations.',
          evidence: [],
          fieldIssues: [],
        };
      } else if (!passage) {
        const fieldIssues = [];
        const summary = `Item cites ${verifiableQuotes.length} attributed passage quote${verifiableQuotes.length === 1 ? '' : 's'} with no attached passage to verify against.`;
        fieldIssues.push({ field: 'passage', message: summary });
        for (const q of verifiableQuotes) {
          fieldIssues.push({ field: q.field || 'rationale', message: `Unverified quote: "${q.rawText}"` });
        }
        det04Check = {
          id: 'DET-04',
          name: 'Grounded Passage Citations',
          severity: 'major',
          status: 'fail',
          summary,
          evidence: verifiableQuotes.map((q) => `Unverified quote (${q.field || 'item'}): "${q.rawText}"`),
          fieldIssues,
        };
      } else {
        const batchMatches = evaluateCitationsBatch(
          verifiableQuotes.map((q) => q.rawText),
          passage
        );
        const evaluated = verifiableQuotes.map((q, idx) => {
          const m = batchMatches[idx];
          const truncatedNegation = Boolean(m.matched && m.negationTruncated && !q.contextNegated);
          return {
            q,
            match: truncatedNegation
              ? { matched: false, mode: 'none', negationTruncated: true, negationPrefix: m.negationPrefix }
              : m,
          };
        });
        const ungrounded = evaluated.filter((e) => !e.match.matched);
        const negTruncated = ungrounded.filter((e) => e.match.negationTruncated);
        const failed = ungrounded.length > 0;

        let summary;
        const fieldIssues = [];
        if (failed) {
          if (negTruncated.length === ungrounded.length) {
            summary = `${negTruncated.length} attributed quote${negTruncated.length === 1 ? '' : 's'} omitted a governing negation in the attached passage (e.g. "${negTruncated[0].match.negationPrefix} ...").`;
          } else {
            summary = `${ungrounded.length} attributed quote${ungrounded.length === 1 ? ' was' : 's were'} not found in the attached passage.`;
          }
          fieldIssues.push({ field: 'passage', message: summary });
          for (const e of ungrounded) {
            fieldIssues.push({
              field: e.q.field || 'rationale',
              message: e.match.negationTruncated
                ? `Quote omits governing negation ("${e.match.negationPrefix}") in passage: "${e.q.rawText}"`
                : `Not found in passage: "${e.q.rawText}"`,
            });
          }
        } else {
          const exactCount = evaluated.filter((e) => e.match.mode === 'exact').length;
          const normCount = evaluated.filter((e) => e.match.mode === 'normalized').length;
          const excerptCount = evaluated.filter((e) => e.match.mode === 'excerpt').length;
          const total = evaluated.length;

          if (exactCount === total) {
            summary =
              total === 1
                ? '1 attributed quote matches verbatim in the attached passage.'
                : `All ${total} attributed quotes match verbatim in the attached passage.`;
          } else if (normCount === total) {
            summary =
              total === 1
                ? '1 attributed quote matches after spacing, case, or edge punctuation changes.'
                : `All ${total} attributed quotes match after spacing, case, or edge punctuation changes.`;
          } else if (excerptCount === total) {
            summary =
              total === 1
                ? '1 attributed quote matches as an ellipsis excerpt in the attached passage.'
                : `All ${total} attributed quotes match as ellipsis excerpts in the attached passage.`;
          } else {
            const parts = [];
            if (exactCount) parts.push(`${exactCount} verbatim`);
            if (normCount) parts.push(`${normCount} after spacing/case normalization`);
            if (excerptCount) parts.push(`${excerptCount} as excerpt`);
            summary = `${total} attributed quotes matched in the attached passage (${parts.join(', ')}).`;
          }
          if (skippedShort.length) {
            summary += ` (${skippedShort.length} single-character citation skipped.)`;
          }
        }

        det04Check = {
          id: 'DET-04',
          name: 'Grounded Passage Citations',
          severity: 'major',
          status: failed ? 'fail' : 'pass',
          summary,
          evidence: ungrounded.map((e) =>
            e.match.negationTruncated
              ? `Negation-truncated quote (${e.q.field || 'item'}): source says "${e.match.negationPrefix} ${e.q.rawText}", not "${e.q.rawText}"`
              : `Not found in passage (${e.q.field || 'item'}): "${e.q.rawText}"`
          ),
          fieldIssues,
        };
      }
      if (!bypassCache && (passage.length >= LARGE_CACHE_THRESHOLD || stemQuotes.length + ratQuotes.length >= 16)) {
        storeDet04Cached(stemQuotes, ratQuotes, passage, det04Check);
      }
      checks.push(det04Check);
    }
  }

  // DET-05: Placeholder & Draft Leakage (active learner-facing fields only; excludes hidden feedback for the keyed answer)
  {
    const hits = [];
    const fieldIssues = [];
    const stemLeak = findPlaceholderLeakCached(stem, { allowBlankUnderscores: true });
    if (stemLeak) {
      hits.push(`Stem: ${stemLeak}`);
      fieldIssues.push({ field: 'stem', message: `Placeholder leaked: ${stemLeak}` });
    }
    if (passage) {
      const passageLeak = findPlaceholderLeakCached(passage, { allowBlankUnderscores: true });
      if (passageLeak) {
        hits.push(`Passage: ${passageLeak}`);
        fieldIssues.push({ field: 'passage', message: `Placeholder leaked: ${passageLeak}` });
      }
    }
    for (const [k, text] of optionEntries) {
      const optLeak = findPlaceholderLeakCached(text);
      if (optLeak) {
        hits.push(`Option ${k}: ${optLeak}`);
        fieldIssues.push({ field: `opt-${k}`, message: `Placeholder leaked: ${optLeak}` });
      }
    }
    const ratLeak = findPlaceholderLeakCached(rationale);
    if (ratLeak) {
      hits.push(`Rationale: ${ratLeak}`);
      fieldIssues.push({ field: 'rationale', message: `Placeholder leaked: ${ratLeak}` });
    }
    const activeFbKeys = VALID_KEYS.has(correctKey) ? keys.filter((k) => k !== correctKey) : keys;
    for (const k of activeFbKeys) {
      const fbText = String(feedback[k] ?? '').trim();
      if (!fbText) continue;
      const fbLeak = findPlaceholderLeakCached(fbText);
      if (fbLeak) {
        hits.push(`Feedback ${k}: ${fbLeak}`);
        fieldIssues.push({ field: `fb-${k}`, message: `Placeholder leaked: ${fbLeak}` });
      }
    }
    const failed = hits.length > 0;
    checks.push({
      id: 'DET-05',
      name: 'Placeholder & Draft Leakage',
      severity: 'critical',
      status: failed ? 'fail' : 'pass',
      summary: failed
        ? `Unfilled template placeholder or draft marker leaked into learner-facing item (${hits[0]}).`
        : 'No unfilled template tokens, format specifiers, or draft markers matched.',
      evidence: hits,
      fieldIssues,
    });
  }

  // DET-06: Unattached Visual / Passage Stimulus Reference (tracks originating field for accurate UI binding)
  {
    const inlineTable = hasStructuredTable(passage) || hasStructuredTable(stem);
    const stemRefs = findExternalAssetReferencesCached(stem, { hasInlineTable: inlineTable });
    const ratRefs = findExternalAssetReferencesCached(rationale, { hasInlineTable: inlineTable });
    const visualRef = stemRefs.visual || ratRefs.visual;
    const visualField = stemRefs.visual ? 'stem' : ratRefs.visual ? 'rationale' : 'stem';
    const passageRef = stemRefs.passage || ratRefs.passage;
    const passageField = stemRefs.passage ? 'stem' : ratRefs.passage ? 'rationale' : 'stem';
    const hasSubstantivePassage = passage.length >= 30 && hasAtLeastWords(passage, 5);
    const isTableRef = Boolean(passageRef && /\btable\b/i.test(passageRef));
    const missingTableData = isTableRef && !inlineTable && !hasVisualAsset;
    const missingPassageStimulus = Boolean(passageRef) && (isTableRef ? missingTableData : !hasSubstantivePassage);

    const evidence = [];
    const fieldIssues = [];
    if (visualRef && !hasVisualAsset) {
      const msg = `Visual reference without asset: "${visualRef}"`;
      evidence.push(msg);
      fieldIssues.push({ field: 'visual', fallbackField: visualField, message: msg });
    }
    if (missingPassageStimulus) {
      const msg = isTableRef
        ? `Table reference without tabular data or visual asset: "${passageRef}"`
        : `Passage reference without substantive stimulus: "${passageRef}"`;
      evidence.push(msg);
      fieldIssues.push({ field: isTableRef ? 'passage' : 'passage', fallbackField: passageField, message: msg });
    }

    const failed = evidence.length > 0;
    let summary = 'Self-contained item: no unattached figure, graph, or passage reference matched.';
    if (failed) {
      if (visualRef && !hasVisualAsset && missingPassageStimulus) {
        summary = 'Item references both an unattached visual figure and an unattached passage or table stimulus.';
      } else if (visualRef && !hasVisualAsset) {
        summary =
          'Item references a visual figure, graph, or diagram with no visual asset attached (plain text passage alone does not satisfy visual inspection).';
      } else if (isTableRef) {
        summary =
          'Item references a table with no structured table data or visual asset attached (plain prose alone does not satisfy a table reference).';
      } else {
        summary = 'Item references a passage, excerpt, or table with no substantive passage stimulus attached.';
      }
    } else if (visualRef && passageRef) {
      summary = 'Referenced passage is attached; visual figure is marked attached (self-reported; image pixels are not inspected in browser-only mode).';
    } else if (visualRef) {
      summary = 'Referenced visual figure is marked attached (self-reported; image pixels are not inspected in browser-only mode).';
    } else if (passageRef) {
      summary = isTableRef
        ? 'Referenced table stimulus is present.'
        : 'Referenced passage or excerpt stimulus is attached.';
    }

    checks.push({
      id: 'DET-06',
      name: 'Visual / Passage Attachment',
      severity: 'major',
      status: failed ? 'fail' : 'pass',
      summary,
      evidence,
      fieldIssues,
    });
  }

  // DET-07: Cross-Item Sibling Bank Contradiction
  {
    if (!siblings.length) {
      checks.push({
        id: 'DET-07',
        name: 'Cross-Item Sibling Contradiction',
        severity: 'critical',
        status: 'skip',
        summary: 'Not evaluated: no sibling items attached from the same passage or bank.',
        evidence: [],
        collisions: [],
      });
    } else {
      const dedupeSpans = (text) => {
        const byNorm = new Map();
        for (const s of extractQuotedSpans(text, 14)) {
          const n = normalizeText(s);
          if (n && !byNorm.has(n)) byNorm.set(n, s);
        }
        return [...byNorm.entries()];
      };

      const primaryKeyText = String(options[correctKey] ?? '').trim();
      const primarySpans = dedupeSpans(`${stem}\n${rationale}`);
      const collisions = [];
      const seenKeys = new Set();
      let comparedPairs = 0;

      for (const sib of siblings) {
        const sibKey = String(sib?.correctKey ?? '').trim().toUpperCase();
        if (!sibKey || !VALID_KEYS.has(sibKey)) continue;
        const sibKeyText = String(sib?.options?.[sibKey] ?? '').trim();
        const sibSpans = dedupeSpans(`${sib?.stem ?? ''}\n${sib?.rationale ?? ''}`);

        for (const [pNorm, pSpan] of primarySpans) {
          for (const [sNorm, sSpan] of sibSpans) {
            if (hasNegationWord(pSpan) !== hasNegationWord(sSpan)) continue;
            if (hasAntonymSwap(pSpan, sSpan)) continue;
            const sameSpan = pNorm === sNorm || tokenJaccard(pSpan, sSpan) >= 0.8;
            if (!sameSpan) continue;

            comparedPairs += 1;

            if (!detectSiblingKeyConflict(item, correctKey, sib, sibKey, pSpan)) continue;

            const colKey = `${sib.id || 'sibling'}::${pNorm}`;
            if (seenKeys.has(colKey)) continue;
            seenKeys.add(colKey);
            collisions.push({
              siblingId: sib.id || 'sibling',
              span: pSpan,
              primaryKey: correctKey,
              primaryKeyText,
              siblingKey: sibKey,
              siblingKeyText: sibKeyText,
            });
          }
        }
      }

      if (comparedPairs === 0) {
        checks.push({
          id: 'DET-07',
          name: 'Cross-Item Sibling Contradiction',
          severity: 'critical',
          status: 'skip',
          summary: 'Not evaluated: no shared quoted passage span found between primary and sibling items.',
          evidence: [],
          collisions: [],
          fieldIssues: [],
        });
      } else {
        const failed = collisions.length > 0;
        const summary = failed
          ? `Two bank items cite the same passage span with conflicting keyed conclusions (${item?.id || 'Item A'} key ${collisions[0].primaryKey} vs. ${collisions[0].siblingId} key ${collisions[0].siblingKey}).`
          : `Checked against ${siblings.length} sibling item(s): keyed conclusions do not conflict on shared passage spans.`;
        checks.push({
          id: 'DET-07',
          name: 'Cross-Item Sibling Contradiction',
          severity: 'critical',
          status: failed ? 'fail' : 'pass',
          summary,
          evidence: collisions.map(
            (c) =>
              `Span "${c.span}" → ${item?.id || 'primary'} keys ${c.primaryKey} ("${c.primaryKeyText}") vs. ${c.siblingId} keys ${c.siblingKey} ("${c.siblingKeyText}").`
          ),
          collisions,
          fieldIssues: failed ? [{ field: 'key', message: summary }] : [],
        });
      }
    }
  }

  // DET-08: Rationale-Key Alignment
  {
    if (!VALID_KEYS.has(correctKey) || !rationale) {
      checks.push({
        id: 'DET-08',
        name: 'Rationale-Key Alignment',
        severity: 'critical',
        status: 'skip',
        summary: 'Not evaluated: requires both a valid answer key and rationale.',
        evidence: [],
        fieldIssues: [],
      });
    } else {
      const assertions = bypassCache
        ? extractAssertedOptionLetters(rationale)
        : extractAssertedOptionLettersCached(rationale);
      const negations = extractNegatedOptionLetters(rationale);
      const confirmsKey = assertions.some((a) => a.letter === correctKey);
      const mismatch = assertions.find((a) => a.letter !== correctKey) || null;
      const rejectsKey = !confirmsKey ? negations.find((n) => n.letter === correctKey) || null : null;
      const failed = Boolean(mismatch || rejectsKey);
      const summary = mismatch
        ? `Answer key is ${correctKey}, while rationale asserts Choice ${mismatch.letter} ("${mismatch.phrase}").`
        : rejectsKey
          ? `Answer key is ${correctKey}, while rationale explicitly rejects Choice ${correctKey} ("${rejectsKey.phrase}").`
          : confirmsKey
            ? `Rationale explicitly confirms answer key ${correctKey}.`
            : `No conflicting option letter asserted against answer key ${correctKey}.`;
      const evidence = mismatch
        ? [`Keyed answer: ${correctKey}`, `Rationale asserts: "${mismatch.phrase}"`]
        : rejectsKey
          ? [`Keyed answer: ${correctKey}`, `Rationale rejects key: "${rejectsKey.phrase}"`]
          : [];
      checks.push({
        id: 'DET-08',
        name: 'Rationale-Key Alignment',
        severity: 'critical',
        status: failed ? 'fail' : 'pass',
        summary,
        evidence,
        fieldIssues: failed
          ? [
              { field: 'key', message: summary },
              { field: 'rationale', message: summary },
            ]
          : [],
      });
    }
  }

  // DET-09: Canned / Duplicate Distractor Feedback (symbol-preserving equality)
  {
    const distractorKeys = VALID_KEYS.has(correctKey) ? keys.filter((k) => k !== correctKey) : keys;
    const totalDistractors = distractorKeys.length;
    const distractorFb = distractorKeys
      .map((k) => {
        const exactRaw = String(feedback[k] ?? '');
        const raw = exactRaw.trim();
        return {
          k,
          exactRaw,
          raw,
          norm: stripTrailingPeriods(normalizeCitationText(raw)),
        };
      })
      .filter((x) => x.raw.length > 0);
    const blankKeys = distractorKeys.filter((k) => !String(feedback[k] ?? '').trim());

    if (distractorFb.length < 2) {
      checks.push({
        id: 'DET-09',
        name: 'Distractor Feedback',
        severity: 'major',
        status: 'skip',
        summary: `Not evaluated: ${distractorFb.length} of ${totalDistractors} distractor feedback fields filled (needs at least 2).`,
        evidence: blankKeys.length ? [`Blank distractor feedback: Option ${blankKeys.join(', ')}`] : [],
        fieldIssues: [],
      });
    } else {
      const dupes = groupNormalizedDuplicates(distractorFb);
      const canned = distractorFb.filter((f) => countWords(f.raw) <= 12 && CANNED_FEEDBACK_RE.test(f.raw));

      const issues = [];
      const fieldIssues = [];
      if (dupes.length) {
        for (const grp of dupes) {
          const ks = grp.map((g) => g.k);
          const exactSame = grp.every((g) => g.exactRaw === grp[0].exactRaw);
          const label = exactSame ? 'Identical feedback' : 'Duplicate feedback';
          const msg = `${label} reused across options ${ks.join(' & ')}: "${grp[0].raw}"`;
          issues.push(msg);
          for (const k of ks) fieldIssues.push({ field: `fb-${k}`, message: msg });
        }
      }
      if (canned.length) {
        const msg = `Stock boilerplate feedback on option${canned.length > 1 ? 's' : ''} ${canned.map((c) => c.k).join(', ')} (matched stock phrase list).`;
        issues.push(msg);
        for (const c of canned) fieldIssues.push({ field: `fb-${c.k}`, message: msg });
      }
      const failed = issues.length > 0;
      const blankNote = blankKeys.length ? ` (Option ${blankKeys.join(', ')} blank)` : '';
      const evidence = [...issues];
      if (blankKeys.length) {
        evidence.push(`Omitted coverage: Option ${blankKeys.join(', ')} feedback is blank.`);
      }
      checks.push({
        id: 'DET-09',
        name: 'Distractor Feedback',
        severity: 'major',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `${issues.length} feedback issue${issues.length === 1 ? '' : 's'} detected (${distractorFb.length} of ${totalDistractors} distractor fields filled${blankNote}).`
          : `No duplicate or stock feedback detected. ${distractorFb.length} of ${totalDistractors} distractor fields filled${blankNote}.`,
        evidence,
        fieldIssues,
      });
    }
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
    cacheHit,
    totalChecks: checks.length,
    evaluatedCount: checks.length - skipped.length,
    passedCount: passed.length,
    failedCount: failures.length,
    skippedCount: skipped.length,
    criticalCount: failures.filter((c) => c.severity === 'critical').length,
    majorCount: failures.filter((c) => c.severity === 'major').length,
    minorCount: failures.filter((c) => c.severity === 'minor').length,
    elapsedMs,
    llmTokensUsed: 0,
    costUsd: 0,
    checks,
  };
}

/**
 * Pool-level diversity analysis computed strictly from learner-facing stem and option text.
 * Requires at least 2 items to evaluate pairwise similarity and opening-frame reuse.
 */
export function analyzePoolDiversity(items) {
  const list = Array.isArray(items) ? items : [];
  const openingCounts = new Map();
  for (const item of list) {
    const opening = normalizeText(item?.stem).split(' ').slice(0, 6).join(' ');
    if (!opening) continue;
    openingCounts.set(opening, (openingCounts.get(opening) || 0) + 1);
  }

  if (list.length < 2) {
    return {
      itemCount: list.length,
      meanPairwise: 0,
      maxOpeningReusePct: 0,
      uniqueOpenings: openingCounts.size,
      matrix: list.map(() => [1]),
      verdict: 'skip',
    };
  }

  const bigramsOf = (text) => {
    const words = normalizeText(text).split(' ').filter((w) => w.length > 2);
    const set = new Set();
    for (let i = 0; i < words.length - 1; i += 1) {
      set.add(`${words[i]} ${words[i + 1]}`);
    }
    return set;
  };

  const signatures = list.map((item) => {
    const optStr = item?.options ? Object.values(item.options).join(' ') : '';
    return bigramsOf(`${item?.stem || ''} ${optStr}`);
  });

  const matrix = list.map((_, i) =>
    list.map((__, j) => {
      if (i === j) return 1;
      const a = signatures[i];
      const b = signatures[j];
      if (!a.size || !b.size) return 0;
      let inter = 0;
      for (const g of a) if (b.has(g)) inter += 1;
      return Number((inter / (a.size + b.size - inter)).toFixed(2));
    })
  );

  let pairSum = 0;
  let pairCount = 0;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      pairSum += matrix[i][j];
      pairCount += 1;
    }
  }
  const meanPairwise = pairCount ? Number((pairSum / pairCount).toFixed(2)) : 0;
  const maxOpeningCount = Math.max(0, ...openingCounts.values());
  const maxOpeningReuse = maxOpeningCount / list.length;
  let repeatedOpening = '';
  for (const [op, count] of openingCounts.entries()) {
    if (count === maxOpeningCount && count > 1) {
      repeatedOpening = op;
      break;
    }
  }

  const highOverlap = meanPairwise >= 0.32;
  const highOpeningReuse = maxOpeningReuse >= 0.75;
  const isMonoculture = highOverlap || highOpeningReuse;
  return {
    itemCount: list.length,
    meanPairwise,
    maxOpeningReusePct: Math.round(maxOpeningReuse * 100),
    uniqueOpenings: openingCounts.size,
    repeatedOpening,
    thresholds: { meanPairwise: 0.32, openingReusePct: 75 },
    triggers: { highOverlap, highOpeningReuse },
    matrix,
    verdict: isMonoculture ? 'fail' : 'pass',
  };
}
