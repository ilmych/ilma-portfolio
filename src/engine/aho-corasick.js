// Linear-time Aho-Corasick citation verification, numeric boundary guards, and bounded LRU caches.
import {
  AMBIGUOUS_ISO_CURRENCY_CODES,
  AMBIGUOUS_ISO_ENGLISH_PREV_RE,
  CURRENCY_CHAR_RE,
  ISO_CURRENCY_AFTER_NUM_OK_RE,
  ISO_CURRENCY_CODES,
  isAmbiguousIsoCurrencyGrammar,
  isAsciiDigit,
  isAsciiLetter,
  isSpaceChar,
  isVulgarFractionChar,
  normalizeCitationText,
} from './normalize.js';
import {
  ALLOWED_HTML_ANGLE_TAGS,
  extractQuotedSpans,
  findExternalAssetReferences,
  findPlaceholderLeak,
  readWordAfterSpaces,
} from './quote-extraction.js';

function isAsciiUpper(ch) {
  return ch >= 'A' && ch <= 'Z';
}

function isAsciiAlnum(ch) {
  return (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isCurrencyChar(ch) {
  if (!ch) return false;
  if (ch === '$') return true;
  return ch.charCodeAt(0) > 127 && CURRENCY_CHAR_RE.test(ch);
}

function isSignChar(ch) {
  return ch === '-' || ch === '\u2212' || ch === '\u2013' || ch === '+' || ch === '\u00b1' || ch === '\u2213';
}

function isComparisonPrefixChar(ch) {
  return (
    ch === '<' ||
    ch === '>' ||
    ch === '~' ||
    ch === '\u2264' ||
    ch === '\u2265' ||
    ch === '\u2248' ||
    ch === '\u2249' ||
    ch === '\u2260' ||
    ch === '\u2243' ||
    ch === '\u2245' ||
    ch === '\u226a' ||
    ch === '\u226b' ||
    ch === '\u2272' ||
    ch === '\u2273'
  );
}

function isHtmlTagClose(text, gtIdx) {
  const start = Math.max(0, gtIdx - 60);
  for (let k = gtIdx - 1; k >= start; k -= 1) {
    const c = text[k];
    if (c === '<') {
      if (k > 0 && isAsciiAlnum(text[k - 1])) return false;
      const inside = text.slice(k + 1, gtIdx);
      const m = inside.match(/^\/?([a-zA-Z][a-zA-Z0-9]*)([\s\S]*)$/);
      if (!m || !ALLOWED_HTML_ANGLE_TAGS.has(m[1].toLowerCase())) return false;
      const rest = m[2];
      if (!rest || /^\s*\/?$/.test(rest)) return true;
      return /^(?:\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*\s*=\s*(?:"[^"]*"|'[^']*'))+\s*\/?$/.test(rest);
    }
    if (c === '>' || c === '\n') return false;
  }
  return false;
}

function isSuperscriptChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    code === 0xb2 ||
    code === 0xb3 ||
    code === 0xb9 ||
    (code >= 0x2070 && code <= 0x207b) ||
    code === 0x207d ||
    code === 0x207e
  );
}

function isInfixNumOp(ch) {
  return (
    ch === '/' ||
    ch === '\u2044' ||
    ch === '\u2215' ||
    ch === '\u00f7' ||
    ch === '^' ||
    ch === '\u00d7' ||
    ch === '*' ||
    ch === '\u2217' ||
    ch === '\u00b7' ||
    ch === '\u22c5'
  );
}

function isExplicitNumSep(ch) {
  return (
    ch === ',' ||
    ch === '_' ||
    ch === "'" ||
    ch === '\u2019' ||
    ch === '\u00a0' ||
    ch === '\u202f' ||
    ch === '\u2009' ||
    ch === '\u2007' ||
    ch === '\u200a'
  );
}

/**
 * Strictly O(M) single-pass maximal numeric expression span tokenizer.
 * Identifies complete numeric expressions (comparison/approximation/sign/currency/ISO prefixes,
 * digit groupings with comma/apostrophe/underscore/Unicode spaces/same-paragraph 3-digit groups,
 * decimals, mixed/vulgar fractions, scientific e/E/x10^n and Unicode superscript exponents,
 * chained fractions/ratios/powers/products including parenthesized exponents, and %/‰/°/°C/currency
 * suffixes) so citation matching can check numeric boundaries in O(1) per hit.
 */
function buildNumericSpanBounds(text, { skipStartAmbiguousIso = false, skipEndAmbiguousIso = false } = {}) {
  const n = text.length;
  const spanStart = new Int32Array(n).fill(-1);
  const spanEnd = new Int32Array(n).fill(-1);
  if (n === 0) return { spanStart, spanEnd };

  // Precompute next non-whitespace index within the same paragraph in O(n) (breaks on blank lines \n\n)
  const nextNonSpaceSamePara = new Int32Array(n + 1);
  nextNonSpaceSamePara[n] = -1;
  let nlRun = 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    const ch = text[i];
    if (isSpaceChar(ch)) {
      if (ch === '\n') nlRun += 1;
      nextNonSpaceSamePara[i] = nlRun >= 2 ? -1 : nextNonSpaceSamePara[i + 1];
    } else {
      nlRun = 0;
      nextNonSpaceSamePara[i] = i;
    }
  }

  const nextSP = (idx) => (idx < 0 || idx >= n ? -1 : nextNonSpaceSamePara[idx]);

  const readPrevWordBefore = (pos) => {
    let k = pos - 1;
    const minK = Math.max(0, pos - 24);
    while (k >= minK && isSpaceChar(text[k])) k -= 1;
    const wEnd = k + 1;
    while (k >= minK && isAsciiLetter(text[k])) k -= 1;
    return text.slice(k + 1, wEnd);
  };

  const matchCurrencyPrefixAt = (pos) => {
    if (pos < 0 || pos >= n) return -1;
    if (isCurrencyChar(text[pos])) return pos + 1;
    const prev = pos > 0 ? text[pos - 1] : '';
    if (pos > 0 && isAsciiAlnum(prev)) return -1;

    // 1-2 uppercase country letters glued to currency symbol (US$, CA$, A$, R$, CN¥)
    if (isAsciiUpper(text[pos])) {
      if (pos + 1 < n && isCurrencyChar(text[pos + 1])) return pos + 2;
      if (pos + 2 < n && isAsciiUpper(text[pos + 1]) && isCurrencyChar(text[pos + 2])) return pos + 3;
    }

    // Rupee abbreviation Rs. / Rs at word boundary followed by space or number
    if (
      pos + 2 < n &&
      text[pos] === 'R' &&
      text[pos + 1] === 's' &&
      (text[pos + 2] === '.' ? pos + 3 < n && (isSpaceChar(text[pos + 3]) || isAsciiDigit(text[pos + 3])) : isSpaceChar(text[pos + 2]))
    ) {
      return text[pos + 2] === '.' ? pos + 3 : pos + 2;
    }

    // 3-letter uppercase ISO-4217 currency code at word boundary followed by space, sign, or digit
    // (English-word codes like ALL/TRY/TOP disambiguated grammatically by surrounding word context)
    if (
      pos + 3 < n &&
      isAsciiUpper(text[pos]) &&
      isAsciiUpper(text[pos + 1]) &&
      isAsciiUpper(text[pos + 2]) &&
      (isSpaceChar(text[pos + 3]) || isSignChar(text[pos + 3]) || isAsciiDigit(text[pos + 3]))
    ) {
      const code = text.slice(pos, pos + 3);
      if (ISO_CURRENCY_CODES.has(code)) {
        if (!AMBIGUOUS_ISO_CURRENCY_CODES.has(code)) return pos + 3;
        let numStart = nextSP(pos + 3);
        if (numStart !== -1 && isSignChar(text[numStart])) numStart = nextSP(numStart + 1);
        const numEnd = scanCoreNumber(numStart);
        if (numEnd !== -1) {
          if (skipStartAmbiguousIso && !/[A-Za-z0-9]/.test(text.slice(0, pos))) return -1;
          if (skipEndAmbiguousIso && !/[A-Za-z0-9]/.test(text.slice(numEnd))) return -1;
          const prevWord = readPrevWordBefore(pos);
          const afterWord = readWordAfterSpaces(text, numEnd);
          if (isAmbiguousIsoCurrencyGrammar(code, prevWord, afterWord)) return pos + 3;
        }
      }
    }
    return -1;
  };

  const scanCoreNumber = (pos) => {
    if (pos < 0 || pos >= n) return -1;
    let p = pos;

    if (isVulgarFractionChar(text[p])) {
      p += 1;
    } else if (text[p] === '.' && p + 1 < n && isAsciiDigit(text[p + 1])) {
      p += 1;
      while (p < n && isAsciiDigit(text[p])) p += 1;
    } else if (isAsciiDigit(text[p])) {
      const dStart = p;
      while (p < n && isAsciiDigit(text[p])) p += 1;
      let lastGroupLen = p - dStart;

      while (p < n) {
        if (isExplicitNumSep(text[p]) && p + 1 < n && isAsciiDigit(text[p + 1])) {
          const gStart = p + 1;
          p = gStart;
          while (p < n && isAsciiDigit(text[p])) p += 1;
          lastGroupLen = p - gStart;
        } else if (isSpaceChar(text[p]) && lastGroupLen >= 1 && lastGroupLen <= 3) {
          const q = nextSP(p);
          if (
            q !== -1 &&
            q + 2 < n &&
            isAsciiDigit(text[q]) &&
            isAsciiDigit(text[q + 1]) &&
            isAsciiDigit(text[q + 2]) &&
            (q + 3 >= n || !isAsciiDigit(text[q + 3]))
          ) {
            p = q + 3;
            lastGroupLen = 3;
          } else {
            break;
          }
        } else {
          break;
        }
      }

      let isWholeInteger = false;
      if (p < n && text[p] === '.' && p + 1 < n && isAsciiDigit(text[p + 1])) {
        p += 1;
        while (p < n && isAsciiDigit(text[p])) p += 1;
      } else {
        isWholeInteger = true;
      }

      // Attached vulgar fraction (e.g. 3½, 1,250½)
      if (p < n && isVulgarFractionChar(text[p])) {
        p += 1;
        isWholeInteger = false;
      }

      // Mixed fraction (e.g. 3 1/2, 4\n3/8, 1,250\n5/16, 15000\n5/16, 3 1⁄2, 3 ½) with O(1) bounded numerator lookahead
      if (isWholeInteger && p < n && isSpaceChar(text[p])) {
        const q = nextSP(p);
        if (q !== -1) {
          if (isVulgarFractionChar(text[q])) {
            p = q + 1;
          } else if (isAsciiDigit(text[q])) {
            let m = q;
            while (m < n && m - q < 5 && isAsciiDigit(text[m])) m += 1;
            if (m < n && !isAsciiDigit(text[m])) {
              const slashPos = nextSP(m);
              if (slashPos !== -1 && (text[slashPos] === '/' || text[slashPos] === '\u2044' || text[slashPos] === '\u2215')) {
                const denStart = nextSP(slashPos + 1);
                if (denStart !== -1 && isAsciiDigit(text[denStart])) {
                  let d = denStart;
                  while (d < n && d - denStart < 5 && isAsciiDigit(text[d])) d += 1;
                  if (d === n || !isAsciiDigit(text[d])) {
                    p = d;
                  }
                }
              }
            }
          }
        }
      }
    } else {
      return -1;
    }

    // Scientific e/E exponent (e.g. 7.1e-4, 1E+6)
    if (p < n && (text[p] === 'e' || text[p] === 'E')) {
      let q = p + 1;
      if (q < n && isSignChar(text[q])) q += 1;
      if (q < n && isAsciiDigit(text[q])) {
        while (q < n && isAsciiDigit(text[q])) q += 1;
        p = q;
      }
    }

    // Unicode superscript exponent (e.g. 10², 10⁴, 10⁻⁴, 10⁽⁻⁴⁾)
    while (p < n && isSuperscriptChar(text[p])) {
      p += 1;
    }

    return p;
  };

  const scanOperand = (pos) => {
    if (pos < 0 || pos >= n) return -1;
    // Parenthesized exponent/operand (e.g. 10^(-4), 2^(3/2)) with bounded O(1) lookahead
    if (text[pos] === '(') {
      let q = nextSP(pos + 1);
      if (q === -1 || q - pos > 32) return -1;
      if (isSignChar(text[q])) q = nextSP(q + 1);
      const innerEnd = scanCoreNumber(q);
      if (innerEnd === -1 || innerEnd - pos > 32) return -1;
      let cur = innerEnd;
      const midOp = nextSP(cur);
      if (midOp !== -1 && midOp - pos <= 32 && (text[midOp] === '/' || text[midOp] === '\u2044')) {
        let rPos = nextSP(midOp + 1);
        if (rPos !== -1 && isSignChar(text[rPos])) rPos = nextSP(rPos + 1);
        const rEnd = scanCoreNumber(rPos);
        if (rEnd !== -1 && rEnd - pos <= 32) cur = rEnd;
      }
      const closePos = nextSP(cur);
      if (closePos !== -1 && closePos - pos <= 32 && text[closePos] === ')') {
        return closePos + 1;
      }
      return -1;
    }
    let q = pos;
    if (isSignChar(text[q])) {
      q = nextSP(q + 1);
    }
    return scanCoreNumber(q);
  };

  const startsNumberAfter = (pos) => {
    const q = nextSP(pos);
    if (q === -1) return false;
    if (scanCoreNumber(q) !== -1) return true;
    if (isSignChar(text[q])) {
      return scanCoreNumber(nextSP(q + 1)) !== -1;
    }
    return false;
  };

  let i = 0;
  while (i < n) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : '';
    const canStartUnary = i === 0 || (!isAsciiAlnum(prev) && prev !== ')' && prev !== ']');
    const canStartNum = i === 0 || !isAsciiAlnum(prev);

    let p = i;
    let hasPrefix = false;

    // Step 1: Optional comparison / approximation prefix (<, <=, <>, >, >=, ≤, ≥, ≈, ~, !=, ≠)
    // Applies both spaced ("p < 0.025") and tight ("p<0.025", "p<=0.025"), excluding HTML tag closes like "<b>0.025".
    if (
      ((ch === '<' || ch === '>' || ch === '!' || ch === '~') && i + 1 < n && text[i + 1] === '=') ||
      (ch === '<' && i + 1 < n && text[i + 1] === '>')
    ) {
      p = nextSP(i + 2);
      hasPrefix = true;
    } else if (isComparisonPrefixChar(ch) && !(ch === '>' && isHtmlTagClose(text, i))) {
      p = nextSP(i + 1);
      hasPrefix = true;
    }

    // Step 2: Up to 2 sign / currency prefix layers (e.g. -$, $-, -US$, US$ -, ≈ -12, ~ USD 825)
    let layerCount = 0;
    while (p !== -1 && p < n && layerCount < 2) {
      const curEnd = matchCurrencyPrefixAt(p);
      if (curEnd !== -1) {
        p = nextSP(curEnd);
        hasPrefix = true;
        layerCount += 1;
        continue;
      }
      if ((hasPrefix || canStartUnary) && isSignChar(text[p])) {
        p = nextSP(p + 1);
        hasPrefix = true;
        layerCount += 1;
        continue;
      }
      break;
    }

    if (!hasPrefix) {
      if (
        !canStartNum ||
        !(isAsciiDigit(ch) || isVulgarFractionChar(ch) || (ch === '.' && i + 1 < n && isAsciiDigit(text[i + 1])))
      ) {
        i += 1;
        continue;
      }
    }

    const coreEnd = scanCoreNumber(p);
    if (coreEnd === -1) {
      i += 1;
      continue;
    }

    let end = coreEnd;

    // Step 3: Chained infix numeric expressions (3 / 8, 3⁄8, 3 ÷ 8, 3:8, 3 : 8, 10 ^ 4, 10**-4, 10^(-4), 7.1 × 10⁴, 7.1 x 10^4)
    while (end < n) {
      const opPos = nextSP(end);
      if (opPos === -1) break;
      const op = text[opPos];

      if (isInfixNumOp(op)) {
        const opLen = op === '*' && opPos + 1 < n && text[opPos + 1] === '*' ? 2 : 1;
        const rhsEnd = scanOperand(nextSP(opPos + opLen));
        if (rhsEnd === -1) break;
        end = rhsEnd;
        continue;
      }

      // Colon ratio/time: 3:8, 3:08, or symmetric spaced 3 : 8 (NEVER "Step 3: 8 units")
      if (op === ':') {
        const tightColon = opPos === end && opPos + 1 < n && isAsciiDigit(text[opPos + 1]);
        const spacedColon = opPos > end && opPos + 1 < n && isSpaceChar(text[opPos + 1]);
        if (tightColon || spacedColon) {
          const rhsEnd = scanCoreNumber(nextSP(opPos + 1));
          if (rhsEnd !== -1) {
            end = rhsEnd;
            continue;
          }
        }
        break;
      }

      // ASCII scientific notation "6.4x10^7", "7.1 x 10^4", "7.1 x 10⁴", "7.1 X 10^(-4)" (spaced OR compact)
      if (op === 'x' || op === 'X') {
        const tenPos = nextSP(opPos + 1);
        if (tenPos !== -1 && text[tenPos] === '1' && tenPos + 1 < n && text[tenPos + 1] === '0') {
          const afterTen = nextSP(tenPos + 2);
          const hasPow =
            (tenPos + 2 < n && isSuperscriptChar(text[tenPos + 2])) ||
            (afterTen !== -1 &&
              (text[afterTen] === '^' || (text[afterTen] === '*' && afterTen + 1 < n && text[afterTen + 1] === '*')));
          if (hasPow) {
            const rhsEnd = scanCoreNumber(tenPos);
            if (rhsEnd !== -1) {
              end = rhsEnd;
              continue;
            }
          }
        }
        break;
      }

      break;
    }

    // Step 4: Trailing suffixes (%, ‰, °, °C/°F/°K, or trailing currency symbol/ISO code NOT prefixing a next number)
    const sufPos = nextSP(end);
    if (sufPos !== -1) {
      const sch = text[sufPos];
      if (sch === '%' || sch === '\u2030') {
        end = sufPos + 1;
      } else if (sch === '\u00b0') {
        end = sufPos + 1;
        if (
          end < n &&
          (text[end] === 'C' || text[end] === 'F' || text[end] === 'K') &&
          (end + 1 >= n || !isAsciiAlnum(text[end + 1]))
        ) {
          end += 1;
        }
      } else if (isCurrencyChar(sch) && !startsNumberAfter(sufPos + 1)) {
        end = sufPos + 1;
      } else if (
        sufPos + 2 < n &&
        isAsciiUpper(text[sufPos]) &&
        isAsciiUpper(text[sufPos + 1]) &&
        isAsciiUpper(text[sufPos + 2]) &&
        (sufPos + 3 >= n || !isAsciiAlnum(text[sufPos + 3])) &&
        ISO_CURRENCY_CODES.has(text.slice(sufPos, sufPos + 3)) &&
        !startsNumberAfter(sufPos + 3)
      ) {
        end = sufPos + 3;
      }
    }

    for (let k = i; k < end; k += 1) {
      spanStart[k] = i;
      spanEnd[k] = end;
    }
    i = end;
  }

  return { spanStart, spanEnd };
}

/**
 * O(1) boundary validator backed by precomputed maximal numeric expression spans:
 * guarantees haystack[idx .. idx + len) never splits an alphanumeric word or a numeric expression.
 */
function hasSafeCitationBoundaries(haystack, idx, len, bounds) {
  if (len <= 0) return false;
  const end = idx + len;

  if (bounds) {
    const startSpan = bounds.spanStart[idx];
    if (startSpan !== -1 && idx > startSpan) return false;
    const endSpan = bounds.spanEnd[end - 1];
    if (endSpan !== -1 && end < endSpan) return false;
  }

  const first = haystack[idx];
  const last = haystack[end - 1];
  const prev = idx > 0 ? haystack[idx - 1] : '';
  const next = end < haystack.length ? haystack[end] : '';

  if (/[0-9a-zA-Z]/.test(first) && /[0-9a-zA-Z]/.test(prev)) return false;
  if (/[0-9a-zA-Z]/.test(last) && /[0-9a-zA-Z]/.test(next)) return false;

  return true;
}

function stripOuterSentencePunctuation(s) {
  let start = 0;
  let end = s.length;
  while (start < end && ',;:!?'.includes(s[start])) start += 1;
  while (end > start && '.,;:!?'.includes(s[end - 1])) end -= 1;
  return s.slice(start, end).trim();
}

const ELLIPSIS_SPLIT_RE = /(?:\[\s*(?:\.\.\.|…)\s*\]|\.\.\.|…)/;

const AC_SAFE_START_TOKEN = 65536;
const AMBIGUOUS_ISO_PAT_RE = /\b(?:ALL|TRY|TOP|CUP|PEN|BOB|MAD|GEL|MOP)\b/;

/**
 * Compiles a reusable strictly linear Aho-Corasick automaton with:
 *   1. Compact single-edge trie storage (avoids allocating a Map per trie node for 99% of states).
 *   2. Exact left boundary sentinel encoding (AC_SAFE_START_TOKEN + numeric-interior bit 0x20000),
 *      preventing interior word/numeric matches ("5 go" in "$5 go", "5 per visit" in "TRY 5 per visit")
 *      while inserting a secondary edgeContextFree encoding for patterns with boundary ambiguous ISO
 *      English words ("TOP 5 in the class", "We chose ALL 5") so valid quotes never false-reject.
 *   3. Compact Output Suffix Tree (Euler tour + binary lifting) for O(log P) dynamic active-set traversal.
 */
function compileAhoCorasick(patterns) {
  if (!patterns.length) return null;
  const firstTok = [-1]; // -1 = leaf, -2 = promoted to childMap, >=0 = single outgoing token
  const firstDst = [0];
  const childMap = new Map(); // state -> Map<tok, dst>
  const fail = [0];
  const outIdx = [-1];

  const getEdge = (state, tok) => {
    const ft = firstTok[state];
    if (ft === tok) return firstDst[state];
    if (ft !== -2) return -1;
    return childMap.get(state).get(tok) ?? -1;
  };

  const insertToken = (state, tok) => {
    const existing = getEdge(state, tok);
    if (existing !== -1) return existing;
    const nxt = firstTok.length;
    firstTok.push(-1);
    firstDst.push(0);
    fail.push(0);
    outIdx.push(-1);
    const ft = firstTok[state];
    if (ft === -1) {
      firstTok[state] = tok;
      firstDst[state] = nxt;
    } else if (ft !== -2) {
      const m = new Map();
      m.set(ft, firstDst[state]);
      m.set(tok, nxt);
      childMap.set(state, m);
      firstTok[state] = -2;
    } else {
      childMap.get(state).set(tok, nxt);
    }
    return nxt;
  };

  const insertEncodedPattern = (pat, pBounds, pIdx) => {
    let state = 0;
    let prevAlnum = false;
    for (let i = 0; i < pat.length; i += 1) {
      const ch = pat[i];
      const alnum = isAsciiAlnum(ch);
      const sStart = pBounds.spanStart[i];
      const inNumSpan = sStart !== -1 && i > sStart;
      const startsNumSpan = sStart === i;
      if ((alnum && !prevAlnum && !inNumSpan) || (!alnum && startsNumSpan)) {
        state = insertToken(state, AC_SAFE_START_TOKEN);
      }
      const code = pat.charCodeAt(i);
      state = insertToken(state, inNumSpan ? code | 0x20000 : code);
      prevAlnum = alnum;
    }
    outIdx[state] = pIdx;
    return state;
  };

  const EDGE_AMBIG_COMBOS = [
    [true, false],
    [false, true],
    [true, true],
  ];
  const sameBoundsStart = (a, b) => {
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  };

  for (let pIdx = 0; pIdx < patterns.length; pIdx += 1) {
    const pat = patterns[pIdx];
    if (!pat) continue;
    const pBoundsFull = buildNumericSpanBounds(pat);
    insertEncodedPattern(pat, pBoundsFull, pIdx);
    if (AMBIGUOUS_ISO_PAT_RE.test(pat)) {
      const seenBounds = [pBoundsFull.spanStart];
      for (const [skipStart, skipEnd] of EDGE_AMBIG_COMBOS) {
        const altBounds = buildNumericSpanBounds(pat, {
          skipStartAmbiguousIso: skipStart,
          skipEndAmbiguousIso: skipEnd,
        });
        if (!seenBounds.some((prev) => sameBoundsStart(prev, altBounds.spanStart))) {
          seenBounds.push(altBounds.spanStart);
          insertEncodedPattern(pat, altBounds, pIdx);
        }
      }
    }
  }

  // Assign compact 1..numOut-1 IDs to output trie states (a pattern may have up to 4 edge-variant output states)
  const numStates = firstTok.length;
  const trieToOut = new Int32Array(numStates);
  const patToOuts = new Int32Array(patterns.length * 4);
  let numOut = 1;
  for (let s = 1; s < numStates; s += 1) {
    if (outIdx[s] !== -1) {
      const pIdx = outIdx[s];
      trieToOut[s] = numOut;
      const baseOff = pIdx * 4;
      for (let slot = 0; slot < 4; slot += 1) {
        if (patToOuts[baseOff + slot] === 0) {
          patToOuts[baseOff + slot] = numOut;
          break;
        }
      }
      numOut += 1;
    }
  }
  if (numOut === 1) return null;

  const outToPat = new Int32Array(numOut).fill(-1);
  for (let s = 1; s < numStates; s += 1) {
    if (trieToOut[s] !== 0) {
      outToPat[trieToOut[s]] = outIdx[s];
    }
  }

  const outRoot = new Int32Array(numStates);
  const outParent = new Int32Array(numOut);
  const queue = new Int32Array(numStates);
  let qHead = 0;
  let qTail = 0;

  const enqueueRootChild = (child) => {
    fail[child] = 0;
    outRoot[child] = trieToOut[child];
    queue[qTail] = child;
    qTail += 1;
  };
  if (firstTok[0] === -2) {
    for (const child of childMap.get(0).values()) enqueueRootChild(child);
  } else if (firstTok[0] >= 0) {
    enqueueRootChild(firstDst[0]);
  }

  const stepChild = (r, tok, u) => {
    queue[qTail] = u;
    qTail += 1;
    let f = fail[r];
    let fu = getEdge(f, tok);
    while (f !== 0 && fu === -1) {
      f = fail[f];
      fu = getEdge(f, tok);
    }
    if (fu === -1) fu = 0;
    fail[u] = fu;
    const selfOut = trieToOut[u];
    const failOut = outRoot[fu];
    if (selfOut !== 0) {
      outRoot[u] = selfOut;
      outParent[selfOut] = failOut;
    } else {
      outRoot[u] = failOut;
    }
  };

  while (qHead < qTail) {
    const r = queue[qHead];
    qHead += 1;
    const ft = firstTok[r];
    if (ft === -1) continue;
    if (ft !== -2) {
      stepChild(r, ft, firstDst[r]);
    } else {
      for (const [tok, u] of childMap.get(r).entries()) {
        stepChild(r, tok, u);
      }
    }
  }

  // Build Output Suffix Tree adjacency list and compute Euler tour [tin, tout] iteratively
  const firstChild = new Int32Array(numOut);
  const nextSibling = new Int32Array(numOut);
  for (let v = 1; v < numOut; v += 1) {
    const p = outParent[v];
    nextSibling[v] = firstChild[p];
    firstChild[p] = v;
  }

  const tin = new Int32Array(numOut);
  const tout = new Int32Array(numOut);
  const dfsNode = new Int32Array(numOut);
  const dfsChild = new Int32Array(numOut);
  let sp = 0;
  let timer = 0;
  for (let root = firstChild[0]; root !== 0; root = nextSibling[root]) {
    dfsNode[sp] = root;
    dfsChild[sp] = firstChild[root];
    sp += 1;
    timer += 1;
    tin[root] = timer;
    while (sp > 0) {
      const top = sp - 1;
      const c = dfsChild[top];
      if (c !== 0) {
        dfsChild[top] = nextSibling[c];
        dfsNode[sp] = c;
        dfsChild[sp] = firstChild[c];
        sp += 1;
        timer += 1;
        tin[c] = timer;
      } else {
        tout[dfsNode[top]] = timer;
        sp -= 1;
      }
    }
  }

  // Binary lifting table over the Output Suffix Tree
  let logN = 1;
  while (1 << logN <= numOut) logN += 1;
  const up = new Int32Array(logN * numOut);
  for (let v = 1; v < numOut; v += 1) {
    up[v] = outParent[v];
  }
  for (let b = 1; b < logN; b += 1) {
    const row = b * numOut;
    const prevRow = (b - 1) * numOut;
    for (let v = 1; v < numOut; v += 1) {
      const mid = up[prevRow + v];
      up[row + v] = mid !== 0 ? up[prevRow + mid] : 0;
    }
  }

  return {
    firstTok,
    firstDst,
    childMap,
    fail,
    outRoot,
    outParent,
    outToPat,
    patToOuts,
    numOut,
    tin,
    tout,
    logN,
    up,
    patterns,
  };
}

const _compiledAcCache = [];
function compileAhoCorasickCached(patterns) {
  if (!patterns.length) return null;
  if (patterns.length >= 4 || patterns[0].length >= 64) {
    for (let i = 0; i < _compiledAcCache.length; i += 1) {
      const e = _compiledAcCache[i];
      if (e.patterns.length === patterns.length) {
        let same = true;
        for (let k = 0; k < patterns.length; k += 1) {
          if (e.patterns[k] !== patterns[k]) {
            same = false;
            break;
          }
        }
        if (same) return e.compiled;
      }
    }
  }
  const compiled = compileAhoCorasick(patterns);
  if (patterns.length >= 4 || patterns[0].length >= 64) {
    if (_compiledAcCache.length >= LARGE_CACHE_SLOTS) _compiledAcCache.shift();
    _compiledAcCache.push({ patterns: patterns.slice(), compiled });
  }
  return compiled;
}

function runCompiledAhoCorasick(compiled, haystack, fullBounds, initialActive, onBeforeIndex, onMatch) {
  if (!compiled || !haystack) return;
  const {
    firstTok,
    firstDst,
    childMap,
    fail,
    outRoot,
    outParent,
    outToPat,
    patToOuts,
    numOut,
    tin,
    tout,
    logN,
    up,
    patterns,
  } = compiled;

  const getEdge = (state, tok) => {
    const ft = firstTok[state];
    if (ft === tok) return firstDst[state];
    if (ft !== -2) return -1;
    return childMap.get(state).get(tok) ?? -1;
  };

  // Fenwick tree over Euler tour: bitSum(tin[v]) == number of currently active ancestors of v (inclusive)
  const bitSize = numOut + 1;
  const bit = new Int32Array(bitSize + 1);
  const bitAdd = (idx, delta) => {
    for (let x = idx; x <= bitSize; x += x & -x) {
      bit[x] += delta;
    }
  };
  const bitSum = (idx) => {
    let sum = 0;
    for (let x = idx; x > 0; x -= x & -x) {
      sum += bit[x];
    }
    return sum;
  };

  const activeOut = new Uint8Array(numOut);
  const toggleOutNode = (v, wantActive) => {
    if (v === 0) return;
    const wasActive = activeOut[v] === 1;
    if (wantActive === wasActive) return;
    activeOut[v] = wantActive ? 1 : 0;
    const delta = wantActive ? 1 : -1;
    bitAdd(tin[v], delta);
    bitAdd(tout[v] + 1, -delta);
  };
  const setPatternActive = (pIdx, wantActive) => {
    const baseOff = pIdx * 4;
    for (let slot = 0; slot < 4; slot += 1) {
      const v = patToOuts[baseOff + slot];
      if (v === 0) break;
      toggleOutNode(v, wantActive);
    }
  };

  for (let pIdx = 0; pIdx < patterns.length; pIdx += 1) {
    if (!initialActive || initialActive[pIdx]) {
      setPatternActive(pIdx, true);
    }
  }

  let state = 0;
  let prevAlnum = false;
  const hLen = haystack.length;
  for (let i = 0; i < hLen; i += 1) {
    if (onBeforeIndex) onBeforeIndex(i, setPatternActive);

    const ch = haystack[i];
    const alnum = isAsciiAlnum(ch);
    const sStart = fullBounds ? fullBounds.spanStart[i] : -1;
    const inNumSpan = sStart !== -1 && i > sStart;
    const startsNumSpan = sStart === i;
    if ((alnum && !prevAlnum && !inNumSpan) || (!alnum && startsNumSpan)) {
      let nxt = getEdge(state, AC_SAFE_START_TOKEN);
      while (state !== 0 && nxt === -1) {
        state = fail[state];
        nxt = getEdge(state, AC_SAFE_START_TOKEN);
      }
      state = nxt === -1 ? 0 : nxt;
    }
    const rawCode = haystack.charCodeAt(i);
    const code = inNumSpan ? rawCode | 0x20000 : rawCode;
    let nxt = getEdge(state, code);
    while (state !== 0 && nxt === -1) {
      state = fail[state];
      nxt = getEdge(state, code);
    }
    state = nxt === -1 ? 0 : nxt;
    prevAlnum = alnum;

    // O(1) right-boundary gate: no valid citation of any length can end inside a word or numeric span
    const end = i + 1;
    if (alnum && end < hLen && isAsciiAlnum(haystack[end])) continue;
    if (fullBounds) {
      const endSpan = fullBounds.spanEnd[i];
      if (endSpan !== -1 && end < endSpan) continue;
    }

    const rootOut = outRoot[state];
    if (rootOut === 0) continue;
    let count = bitSum(tin[rootOut]);
    if (count === 0) continue;

    let cur = rootOut;
    while (count > 0) {
      if (!activeOut[cur]) {
        for (let b = logN - 1; b >= 0; b -= 1) {
          const anc = up[b * numOut + cur];
          if (anc !== 0 && bitSum(tin[anc]) === count) {
            cur = anc;
          }
        }
      }
      const pIdx = outToPat[cur];
      const len = patterns[pIdx].length;
      onMatch(pIdx, end - len, len, setPatternActive);
      cur = outParent[cur];
      count = cur !== 0 ? bitSum(tin[cur]) : 0;
    }
  }
}

// Small bounded LRU caches for pure deterministic operations on large fields (keeps edits <5ms)
const LARGE_CACHE_THRESHOLD = 256;
const LARGE_CACHE_SLOTS = 8;

function promoteLru(cache, idx) {
  const entry = cache[idx];
  if (idx !== cache.length - 1) {
    cache.splice(idx, 1);
    cache.push(entry);
  }
  return entry;
}

const EMPTY_QUOTES = Object.freeze([]);
const _quoteExtractCache = [];
export function extractQuotedSpansCached(text, field) {
  const raw = String(text ?? '');
  if (raw.length < LARGE_CACHE_THRESHOLD) {
    const out = extractQuotedSpans(raw, 14, { withMeta: true, field });
    return out.length ? out : EMPTY_QUOTES;
  }
  for (let i = _quoteExtractCache.length - 1; i >= 0; i -= 1) {
    const e = _quoteExtractCache[i];
    if (e.field === field && e.raw === raw) return promoteLru(_quoteExtractCache, i).out;
  }
  const res = extractQuotedSpans(raw, 14, { withMeta: true, field });
  const out = res.length ? res : EMPTY_QUOTES;
  if (_quoteExtractCache.length >= LARGE_CACHE_SLOTS) _quoteExtractCache.shift();
  _quoteExtractCache.push({ field, raw, out });
  return out;
}

const _det04CheckCache = [];
export function lookupDet04Cached(stemQuotes, ratQuotes, passage) {
  for (let i = _det04CheckCache.length - 1; i >= 0; i -= 1) {
    const e = _det04CheckCache[i];
    if (e.stemQuotes === stemQuotes && e.ratQuotes === ratQuotes && e.passage === passage) {
      return promoteLru(_det04CheckCache, i).check;
    }
  }
  return null;
}
export function storeDet04Cached(stemQuotes, ratQuotes, passage, check) {
  if (_det04CheckCache.length >= LARGE_CACHE_SLOTS) _det04CheckCache.shift();
  _det04CheckCache.push({ stemQuotes, ratQuotes, passage, check });
}

const _placeholderCache = [];
export function findPlaceholderLeakCached(text, opts = {}) {
  const raw = String(text ?? '');
  const allowBlank = Boolean(opts.allowBlankUnderscores);
  if (raw.length < LARGE_CACHE_THRESHOLD) return findPlaceholderLeak(raw, opts);
  for (let i = _placeholderCache.length - 1; i >= 0; i -= 1) {
    const e = _placeholderCache[i];
    if (e.allowBlank === allowBlank && e.raw === raw) return promoteLru(_placeholderCache, i).out;
  }
  const out = findPlaceholderLeak(raw, opts);
  if (_placeholderCache.length >= LARGE_CACHE_SLOTS) _placeholderCache.shift();
  _placeholderCache.push({ allowBlank, raw, out });
  return out;
}

const _externalRefCache = [];
export function findExternalAssetReferencesCached(text, opts = {}) {
  const raw = String(text ?? '');
  const hasInlineTable = Boolean(opts.hasInlineTable);
  if (raw.length < LARGE_CACHE_THRESHOLD) return findExternalAssetReferences(raw, opts);
  for (let i = _externalRefCache.length - 1; i >= 0; i -= 1) {
    const e = _externalRefCache[i];
    if (e.hasInlineTable === hasInlineTable && e.raw === raw) return promoteLru(_externalRefCache, i).out;
  }
  const out = findExternalAssetReferences(raw, opts);
  if (_externalRefCache.length >= LARGE_CACHE_SLOTS) _externalRefCache.shift();
  _externalRefCache.push({ hasInlineTable, raw, out });
  return out;
}

const _preparedQuotePlanCache = [];
function prepareQuotePlan(rawQuotes) {
  if (rawQuotes.length >= 4) {
    for (let i = _preparedQuotePlanCache.length - 1; i >= 0; i -= 1) {
      const e = _preparedQuotePlanCache[i];
      if (e.rawQuotes.length === rawQuotes.length) {
        let same = true;
        for (let k = 0; k < rawQuotes.length; k += 1) {
          if (e.rawQuotes[k] !== rawQuotes[k]) {
            same = false;
            break;
          }
        }
        if (same) return promoteLru(_preparedQuotePlanCache, i).plan;
      }
    }
  }

  const uniqueRaw = [];
  const rawToUid = new Map();
  const quoteToUid = rawQuotes.map((q) => {
    const trimmed = String(q ?? '').trim();
    if (!rawToUid.has(trimmed)) {
      rawToUid.set(trimmed, uniqueRaw.length);
      uniqueRaw.push(trimmed);
    }
    return rawToUid.get(trimmed);
  });

  const AMBIG_NORM_COMBOS = [
    [true, false],
    [false, true],
    [true, true],
  ];
  const isExcerpt = uniqueRaw.map((q) => ELLIPSIS_SPLIT_RE.test(q));
  const normPrepared = uniqueRaw.map((rawQ, uid) => {
    if (!rawQ) return null;
    if (isExcerpt[uid]) {
      const rawParts = rawQ.split(ELLIPSIS_SPLIT_RE);
      const partForms = [];
      let minTotalLen = 0;
      for (let k = 0; k < rawParts.length; k += 1) {
        const seg = rawParts[k];
        const f1 = stripOuterSentencePunctuation(normalizeCitationText(seg, { preserveIsoCurrency: true }));
        if (!f1) continue;
        const forms = [f1];
        if (AMBIGUOUS_ISO_PAT_RE.test(seg)) {
          for (const [foldStart, foldEnd] of AMBIG_NORM_COMBOS) {
            const alt = stripOuterSentencePunctuation(
              normalizeCitationText(seg, {
                preserveIsoCurrency: true,
                foldStartAmbiguousIso: foldStart,
                foldEndAmbiguousIso: foldEnd,
              })
            );
            if (alt && !forms.includes(alt)) forms.push(alt);
          }
        }
        partForms.push(forms);
        minTotalLen += forms[0].length;
      }
      return partForms.length ? { kind: 'excerpt', partForms, minTotalLen } : null;
    }
    const normQ = normalizeCitationText(rawQ, { preserveIsoCurrency: true });
    const trimmedQ = stripOuterSentencePunctuation(normQ);
    const cands = [];
    if (normQ) cands.push(normQ);
    if (trimmedQ && trimmedQ !== normQ) cands.push(trimmedQ);
    if (AMBIGUOUS_ISO_PAT_RE.test(rawQ)) {
      for (const [foldStart, foldEnd] of AMBIG_NORM_COMBOS) {
        const foldedQ = normalizeCitationText(rawQ, {
          preserveIsoCurrency: true,
          foldStartAmbiguousIso: foldStart,
          foldEndAmbiguousIso: foldEnd,
        });
        const foldedTrim = stripOuterSentencePunctuation(foldedQ);
        if (foldedQ && !cands.includes(foldedQ)) cands.push(foldedQ);
        if (foldedTrim && !cands.includes(foldedTrim)) cands.push(foldedTrim);
      }
    }
    return cands.length ? { kind: 'single', cands } : null;
  });

  const plan = { uniqueRaw, quoteToUid, isExcerpt, normPrepared };
  if (rawQuotes.length >= 4) {
    if (_preparedQuotePlanCache.length >= LARGE_CACHE_SLOTS) _preparedQuotePlanCache.shift();
    _preparedQuotePlanCache.push({ rawQuotes: rawQuotes.slice(), plan });
  }
  return plan;
}

const _batchCitationCache = [];

const SOURCE_NEGATION_BEFORE_MATCH_RE =
  /(?:^|[\s([{"'“‘;,:-])(do\s+not|don't|don’t|does\s+not|doesn't|doesn’t|did\s+not|didn't|didn’t|must\s+not(?:\s+under\s+any\s+circumstances)?(?:\s+be)?|mustn't|mustn’t|must\s+never(?:\s+be)?|should\s+not(?:\s+be)?|shouldn't|shouldn’t|should\s+never(?:\s+be)?|shall\s+not(?:\s+under\s+any\s+circumstances)?(?:\s+be)?|may\s+not(?:\s+be)?|cannot(?:\s+be)?|can't|can’t|will\s+not(?:\s+be)?|won't|won’t|is\s+not\s+to(?:\s+be)?|are\s+not\s+to(?:\s+be)?|not\s+to(?:\s+be)?|never(?:\s+be)?|avoid|stop\s+taking|discontinue|prohibited\s+from|contraindicated\s+(?:to|for|in|with)|forbidden\s+(?:to|from)|forbids?|prohibits?|banned\s+from|refrain\s+from|warn(?:s|ed|ing)?\s+against|no\s+longer|not\s+(?:permitted|allowed|authorized|advised|recommended)\s+to)\s*$/i;

const QUOTE_STARTS_NEGATED_RE =
  /^(?:do\s+not|don't|don’t|does\s+not|doesn't|doesn’t|did\s+not|didn't|didn’t|must\s+not|mustn't|mustn’t|should\s+not|shouldn't|shouldn’t|shall\s+not|may\s+not|cannot|can't|can’t|will\s+not|won't|won’t|never|not|no|avoid|stop\s+taking|discontinue|prohibit|contraindicat|forbid|ban|refrain|neither|under\s+no\s+circumstances)\b/i;

function getImmediateSourceNegation(haystack, start) {
  if (start <= 0) return '';
  const lookbackStart = Math.max(0, start - 68);
  const chunk = haystack.slice(lookbackStart, start);
  const lastParaBreak = chunk.lastIndexOf('\n\n');
  const lastBreak = Math.max(
    chunk.lastIndexOf('.'),
    chunk.lastIndexOf('!'),
    chunk.lastIndexOf('?'),
    chunk.lastIndexOf(';'),
    lastParaBreak === -1 ? -1 : lastParaBreak + 1
  );
  const local = (lastBreak === -1 ? chunk : chunk.slice(lastBreak + 1)).replace(/\s+/g, ' ');
  const m = local.match(SOURCE_NEGATION_BEFORE_MATCH_RE);
  return m ? m[1].trim() : '';
}

/**
 * Evaluates an array of attributed quotes against rawPassage in linear time
 * O(|passage| + sum(|quotes|) * log P), preserving exact raw spacing, signed numbers,
 * grouped digits, operators, case-sensitive units, and every non-empty ellipsis segment.
 * Also flags matches that only appear immediately governed by a negation/prohibition in the source.
 */
export function evaluateCitationsBatch(rawQuotes, rawPassage) {
  const passage = String(rawPassage ?? '');
  if (!passage || !rawQuotes.length) {
    return rawQuotes.map(() => ({ matched: false, mode: 'none', negationTruncated: false }));
  }

  if (passage.length >= LARGE_CACHE_THRESHOLD || rawQuotes.length >= 16) {
    for (let i = _batchCitationCache.length - 1; i >= 0; i -= 1) {
      const e = _batchCitationCache[i];
      if (e.passage === passage && e.quotes.length === rawQuotes.length) {
        let same = true;
        for (let k = 0; k < rawQuotes.length; k += 1) {
          if (e.quotes[k] !== rawQuotes[k]) {
            same = false;
            break;
          }
        }
        if (same) return promoteLru(_batchCitationCache, i).out;
      }
    }
  }

  const { uniqueRaw, quoteToUid, isExcerpt, normPrepared } = prepareQuotePlan(rawQuotes);
  const results = uniqueRaw.map(() => ({ matched: false, mode: 'none', negationTruncated: false }));
  const negatedFallback = new Array(uniqueRaw.length).fill(null);
  const rawTestedUids = new Uint8Array(uniqueRaw.length);
  let rawBounds = null;

  // Pass 1: Exact raw substring matching for all non-ellipsis quotes (single Aho-Corasick scan)
  {
    const exactPatterns = [];
    const exactPatToUids = [];
    const exactPatMap = new Map();
    for (let uid = 0; uid < uniqueRaw.length; uid += 1) {
      const pat = uniqueRaw[uid];
      if (isExcerpt[uid] || !pat || pat.length > passage.length) continue;
      rawTestedUids[uid] = 1;
      if (!exactPatMap.has(pat)) {
        exactPatMap.set(pat, exactPatterns.length);
        exactPatterns.push(pat);
        exactPatToUids.push([uid]);
      } else {
        exactPatToUids[exactPatMap.get(pat)].push(uid);
      }
    }

    if (exactPatterns.length) {
      rawBounds = buildNumericSpanBounds(passage);
      const compiledExact = compileAhoCorasickCached(exactPatterns);
      const donePat = new Uint8Array(exactPatterns.length);
      const negSkips = new Uint8Array(exactPatterns.length);
      runCompiledAhoCorasick(compiledExact, passage, rawBounds, null, null, (pIdx, start, len, setActive) => {
        if (donePat[pIdx]) {
          setActive(pIdx, false);
          return;
        }
        if (!hasSafeCitationBoundaries(passage, start, len, rawBounds)) return;
        const pat = exactPatterns[pIdx];
        const negPrefix = QUOTE_STARTS_NEGATED_RE.test(pat) ? '' : getImmediateSourceNegation(passage, start);
        if (negPrefix) {
          for (const uid of exactPatToUids[pIdx]) {
            if (!negatedFallback[uid]) negatedFallback[uid] = { mode: 'exact', negationPrefix: negPrefix };
          }
          negSkips[pIdx] += 1;
          if (negSkips[pIdx] >= 8) setActive(pIdx, false);
          return;
        }
        donePat[pIdx] = 1;
        for (const uid of exactPatToUids[pIdx]) {
          results[uid] = { matched: true, mode: 'exact', negationTruncated: false };
        }
        setActive(pIdx, false);
      });
    }
  }

  // Pass 2: Normalized + ordered multi-segment excerpt matching (passage normalized ONCE!)
  const needNormUids = [];
  for (let uid = 0; uid < uniqueRaw.length; uid += 1) {
    if (!results[uid].matched && uniqueRaw[uid]) needNormUids.push(uid);
  }

  if (needNormUids.length) {
    const normPassage = normalizeCitationText(passage, { preserveIsoCurrency: true });
    const normSameAsRaw = normPassage === passage;
    const normPatterns = [];
    const normPatMap = new Map();
    const registerNormPat = (pat) => {
      if (!pat) return -1;
      let id = normPatMap.get(pat);
      if (id === undefined) {
        id = normPatterns.length;
        normPatMap.set(pat, id);
        normPatterns.push(pat);
      }
      return id;
    };

    const singleWaiters = new Map(); // pIdx -> uid[]
    const excerptWaiters = new Map(); // pIdx -> Array<{ st, step }>

    for (const uid of needNormUids) {
      const prep = normPrepared[uid];
      if (!prep) continue;
      if (prep.kind === 'excerpt') {
        if (prep.minTotalLen > normPassage.length) continue;
        const partChoices = prep.partForms.map((forms) => forms.map(registerNormPat));
        const st = { uid, partChoices, cursor: 0, minStart: 0 };
        for (const firstPid of partChoices[0]) {
          if (!excerptWaiters.has(firstPid)) excerptWaiters.set(firstPid, []);
          excerptWaiters.get(firstPid).push({ st, step: 0 });
        }
      } else {
        const rawQ = uniqueRaw[uid];
        for (const cand of prep.cands) {
          if (cand.length > normPassage.length) continue;
          if (normSameAsRaw && rawTestedUids[uid] && cand === rawQ) continue;
          const pid = registerNormPat(cand);
          if (!singleWaiters.has(pid)) singleWaiters.set(pid, []);
          singleWaiters.get(pid).push(uid);
        }
      }
    }

    if (normPatterns.length) {
      const normBounds = normSameAsRaw && rawBounds ? rawBounds : buildNumericSpanBounds(normPassage);
      const compiledNorm = compileAhoCorasickCached(normPatterns);
      const initialActive = new Uint8Array(normPatterns.length);
      const normNegSkips = new Uint8Array(normPatterns.length);
      for (const pid of singleWaiters.keys()) initialActive[pid] = 1;
      for (const pid of excerptWaiters.keys()) initialActive[pid] = 1;

      // Sparse wake schedule: wakeBuckets.get(i) holds [{ pid, st, step }] whose earliest valid end is i = minStart + len - 1
      const wakeBuckets = new Map();
      const onBeforeIndex = (i, setActive) => {
        if (wakeBuckets.size === 0) return;
        const due = wakeBuckets.get(i);
        if (!due) return;
        wakeBuckets.delete(i);
        for (let k = 0; k < due.length; k += 1) {
          const entry = due[k];
          if (entry.st.cursor !== entry.step) continue;
          const { pid } = entry;
          if (!excerptWaiters.has(pid)) excerptWaiters.set(pid, []);
          excerptWaiters.get(pid).push(entry);
          setActive(pid, true);
        }
      };

      runCompiledAhoCorasick(
        compiledNorm,
        normPassage,
        normBounds,
        initialActive,
        onBeforeIndex,
        (pIdx, start, len, setActive) => {
          const sList = singleWaiters.get(pIdx);
          const eList = excerptWaiters.get(pIdx);
          if (!sList && !eList) {
            setActive(pIdx, false);
            return;
          }
          if (!hasSafeCitationBoundaries(normPassage, start, len, normBounds)) return;

          if (sList) {
            const pat = normPatterns[pIdx];
            const negPrefix = QUOTE_STARTS_NEGATED_RE.test(pat) ? '' : getImmediateSourceNegation(normPassage, start);
            if (negPrefix) {
              for (let k = 0; k < sList.length; k += 1) {
                const uid = sList[k];
                if (!negatedFallback[uid]) negatedFallback[uid] = { mode: 'normalized', negationPrefix: negPrefix };
              }
              normNegSkips[pIdx] += 1;
              if (normNegSkips[pIdx] >= 8) singleWaiters.delete(pIdx);
            } else {
              for (let k = 0; k < sList.length; k += 1) {
                const uid = sList[k];
                if (!results[uid].matched) {
                  results[uid] = { matched: true, mode: 'normalized', negationTruncated: false };
                }
              }
              singleWaiters.delete(pIdx);
            }
          }

          if (eList) {
            const end = start + len;
            const remaining = [];
            for (let k = 0; k < eList.length; k += 1) {
              const entry = eList[k];
              const { st, step } = entry;
              if (st.cursor !== step) continue;
              if (start >= st.minStart) {
                if (step === 0) {
                  const pat = normPatterns[pIdx];
                  const negPrefix = QUOTE_STARTS_NEGATED_RE.test(pat)
                    ? ''
                    : getImmediateSourceNegation(normPassage, start);
                  if (negPrefix) {
                    if (!negatedFallback[st.uid]) {
                      negatedFallback[st.uid] = { mode: 'excerpt', negationPrefix: negPrefix };
                    }
                    remaining.push(entry);
                    continue;
                  }
                }
                st.cursor += 1;
                st.minStart = end;
                if (st.cursor >= st.partChoices.length) {
                  results[st.uid] = { matched: true, mode: 'excerpt', negationTruncated: false };
                } else {
                  const nextStep = st.cursor;
                  for (const nextPid of st.partChoices[nextStep]) {
                    const nextLen = normPatterns[nextPid].length;
                    const wakeIdx = end + nextLen - 1;
                    if (wakeIdx < normPassage.length) {
                      if (!wakeBuckets.has(wakeIdx)) wakeBuckets.set(wakeIdx, []);
                      wakeBuckets.get(wakeIdx).push({ pid: nextPid, st, step: nextStep });
                    }
                  }
                }
              } else {
                remaining.push(entry);
              }
            }
            if (remaining.length) excerptWaiters.set(pIdx, remaining);
            else excerptWaiters.delete(pIdx);
          }

          if (!singleWaiters.has(pIdx) && !excerptWaiters.has(pIdx)) {
            setActive(pIdx, false);
          }
        }
      );
    }
  }

  for (let uid = 0; uid < uniqueRaw.length; uid += 1) {
    if (!results[uid].matched && negatedFallback[uid]) {
      results[uid] = {
        matched: true,
        mode: negatedFallback[uid].mode,
        negationTruncated: true,
        negationPrefix: negatedFallback[uid].negationPrefix,
      };
    }
  }

  const out = quoteToUid.map((uid) => results[uid]);
  if (passage.length >= LARGE_CACHE_THRESHOLD || rawQuotes.length >= 16) {
    if (_batchCitationCache.length >= LARGE_CACHE_SLOTS) _batchCitationCache.shift();
    _batchCitationCache.push({ passage, quotes: rawQuotes.slice(), out });
  }
  return out;
}

/**
 * Verifies a single quoted span against rawPassage using the exact same linear matcher as DET-04.
 * Returns { matched: boolean, mode: 'exact' | 'normalized' | 'excerpt' | 'none', negationTruncated: boolean }.
 */
export function verifyCitationMatch(quoteText, passageText) {
  const res = evaluateCitationsBatch([quoteText], passageText)[0];
  if (res.negationTruncated) {
    return { matched: false, mode: 'none', negationTruncated: true, negationPrefix: res.negationPrefix };
  }
  return res;
}

