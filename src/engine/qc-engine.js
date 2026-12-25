/**
 * Deterministic EdTech Assessment Verification Engine, Pool Diversity Analyzer,
 * and Illustrative Calibration Model.
 * Pure ES module with zero DOM dependencies — works identically in browser and Node tests.
 */

export const VALID_KEYS = new Set(['A', 'B', 'C', 'D']);

// Self-contained academic phrases that are never external visual or passage attachments.
const NON_EXTERNAL_REF_RE = /\b(?:periodic\s+table|database\s+table|lookup\s+table|pivot\s+table|truth\s+table|hash\s+table|water\s+table|multiplication\s+table|northwest\s+passage|middle\s+passage|passage\s+of\s+(?:the\s+)?[a-z]+|text\s+(?:field|box|input|area|features?)|source\s+(?:code|types?|control|system|branch|of\s+error)|linear\s+map|map\s+(?:projection|types?|keys?|function)|document\s+(?:types?|formats?)|passage\s+types?|poem\s+forms?|file\s+(?:types?|formats?)|image\s+(?:formats?|sizes?|dimensions?|resolution|distance|formed\s+by|upload\s+page)|mirror\s+image|chart\s+(?:types?|formats?|tool)|topped\s+the\s+chart|org\s+chart|figure\s+(?:out|skater|skating|of\s+speech|eight|8|you\s+quoted|of\s+\$)|bus\s+lines?\s+\d+|shown\s+below\s+zero|vitamin\s+[a-d]|type\s+[a-d]\b|(?:rests|falls|sits|lies|slides|rolls)\s+(?:on|off|from|across)\s+the\s+table|graph\s+[A-Z]\s+(?:has|contains|is|represents)|source\s+[A-Z]\s+(?:emits|produces|radiates|of\s+error))\b/gi;

// General semantic antonym groups (covering common inflections) for DET-07 contradiction & span checks.
const ANTONYM_GROUPS = [
  [['increase', 'increases', 'increased', 'increasing'], ['decrease', 'decreases', 'decreased', 'decreasing']],
  [['rise', 'rises', 'rose', 'rising'], ['fall', 'falls', 'fell', 'falling']],
  [['grow', 'grows', 'grew', 'growing'], ['shrink', 'shrinks', 'shrank', 'shrinking']],
  [['expand', 'expands', 'expanded', 'expanding'], ['reduce', 'reduces', 'reduced', 'reducing', 'contract', 'contracts', 'contracted']],
  [['gain', 'gains', 'gained', 'gaining'], ['lose', 'loses', 'lost', 'losing', 'loss']],
  [['higher', 'highest'], ['lower', 'lowest']],
  [['greater', 'greatest'], ['less', 'least', 'smaller', 'smallest']],
  [['more', 'most'], ['fewer', 'fewest', 'less', 'least']],
  [['first', 'primary'], ['last', 'second', 'secondary', 'lowest']],
  [['approve', 'approves', 'approved'], ['deny', 'denies', 'denied', 'reject', 'rejects', 'rejected']],
  [['accept', 'accepts', 'accepted'], ['reject', 'rejects', 'rejected', 'refuse', 'refuses', 'refused']],
  [['support', 'supports', 'supported'], ['oppose', 'opposes', 'opposed']],
  [['include', 'includes', 'included'], ['exclude', 'excludes', 'excluded']],
  [['allow', 'allows', 'allowed', 'permit', 'permits', 'permitted'], ['prohibit', 'prohibits', 'prohibited', 'forbid', 'forbids', 'forbidden', 'ban', 'bans', 'banned']],
  [['required', 'mandatory'], ['optional', 'voluntary']],
  [['before', 'earlier'], ['after', 'later']],
  [['above', 'upward'], ['below', 'downward']],
  [['absorb', 'absorbs', 'absorbed', 'absorbing'], ['release', 'releases', 'released', 'releasing']],
  [['endothermic'], ['exothermic']],
  [['positive'], ['negative']],
  [['true'], ['false']],
  [['always'], ['never']],
  [['maximum'], ['minimum']],
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'by', 'for', 'with', 'from', 'through', 'via',
  'during', 'into', 'at', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'that',
  'this', 'these', 'those', 'their', 'its', 'they', 'it', 'did', 'does', 'do', 'and', 'or',
  'but', 'who', 'what', 'which', 'how', 'why', 'when', 'where', 'have', 'has', 'had', 'will',
  'would', 'should', 'could', 'can', 'may', 'might', 'must', 'receive', 'receives', 'received',
]);

// Scientific / SI unit tokens whose capitalization changes meaning (never case-folded in DET-02).
const CASE_SENSITIVE_SCIENCE_RE =
  /^(?:[A-Z][a-z]?(?:\d+[+-]?)?|[A-Z]{2,3}\d*|pH|PH|pKa|pKb|mRNA|tRNA|rRNA|cDNA|ATP|ADP|DNA|RNA|NADH|Cal|cal|Mbar|mbar|mHz|MHz|kHz|GHz|mW|MW|mV|MV|mA|MA|mM|mm|cm|km|mg|Mg|ml|mL|kJ|KJ|kPa|MPa)$/;

const PROSE_STARTER_WORDS = new Set([
  'the', 'an', 'it', 'in', 'on', 'to', 'by', 'of', 'at', 'as', 'is', 'be', 'do', 'or', 'if',
  'its', 'this', 'that', 'they', 'these', 'those', 'both', 'each', 'some', 'many', 'most',
  'only', 'when', 'while', 'because', 'although', 'during', 'before', 'after', 'through',
  'without', 'between', 'within', 'under', 'over', 'from', 'with',
]);

/**
 * Normalizes prose for exact substring/Jaccard matching while preserving exact numeric decimals,
 * thousand separators, and version numbers (e.g. "4.2", "1,200.00", "v1.2.3").
 */
export function normalizeText(str) {
  return String(str ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/(?<!\d)[.,]|[.,](?!\d)|[^a-z0-9\s.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrailingPeriods(s) {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 46) {
    end -= 1;
  }
  return s.slice(0, end).trim();
}

function isAmbiguousElementWord(token, nextToken) {
  return (
    (token === 'In' || token === 'At' || token === 'As' || token === 'Be') &&
    /^(?:gas|metal|atom|atoms|ion|ions|vapor|oxide|isotope|solid|liquid)$/i.test(nextToken || '')
  );
}

/**
 * Option equality normalizer for DET-02:
 * - Normalizes Unicode minus (−), whitespace, and trailing periods in O(n) time.
 * - Preserves case-sensitive science/SI/chemistry symbols (Co/CO, 5 m/5 M, mg/Mg, pH/PH, Cal/cal, Mbar/mbar, He gas/he gas, A doubles/a doubles)
 *   and mathematical operators (x > 5 vs x < 5, -3 vs 3, 50% vs 50).
 * - Folds ordinary English prose capitalization including sentence-case, Title Case, and ALL-CAPS
 *   (Mitosis/mitosis, True/true, INCREASES/Increases/increases, The Cell Wall/The cell wall/the cell wall, It Increases/It increases/it increases).
 */
export function normalizeOptionForEquality(opt) {
  let s = String(opt ?? '')
    .replace(/[\u2212]/g, '-')
    .replace(/(^|\s)\u2013(\s*\d)/g, '$1-$2')
    .replace(/(\d\s*)\u2013(\s*\d)/g, '$1-$2')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  s = stripTrailingPeriods(s);

  if (!s) return '';

  const tokens = s.split(' ');

  // Single-word case folding (4+ letters, purely alphabetic, not a case-sensitive SI/chemistry token)
  if (tokens.length === 1) {
    const w = tokens[0];
    if (
      w.length >= 4 &&
      /^[A-Za-z]+$/.test(w) &&
      !CASE_SENSITIVE_SCIENCE_RE.test(w) &&
      (/^[A-Z][a-z]{3,}$/.test(w) || /^[A-Z]{4,}$/.test(w))
    ) {
      return w.toLowerCase();
    }
    return w;
  }

  // Multi-word ALL-CAPS English prose (e.g. "THE CELL WALL") -> lowercase
  if (
    tokens.length >= 2 &&
    tokens.every((t) => /^[A-Z,'"-]+$/.test(t)) &&
    tokens.some((t) => t.replace(/[^A-Z]/g, '').length >= 3)
  ) {
    return s.toLowerCase();
  }

  // Multi-word prose case folding: fold safe ordinary prose words (Title Case & sentence-initial)
  // while leaving any science/SI/element/single-letter token untouched.
  const out = tokens.map((tok, idx) => {
    const lower = tok.toLowerCase();
    if (/^[A-Z][a-z]+$/.test(tok)) {
      if (PROSE_STARTER_WORDS.has(lower) && !isAmbiguousElementWord(tok, tokens[idx + 1])) {
        return lower;
      }
      if (tok.length >= 4 && !CASE_SENSITIVE_SCIENCE_RE.test(tok)) {
        return lower;
      }
      return tok;
    }
    if (/^[A-Z]{4,}$/.test(tok) && !CASE_SENSITIVE_SCIENCE_RE.test(tok)) {
      return lower;
    }
    return tok;
  });

  return out.join(' ');
}

function stripTags(str) {
  return String(str ?? '')
    .replace(/<[^<>]{1,120}>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(str) {
  const clean = stripTags(str);
  return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
}

function hasInlineMarkdownTable(text) {
  const s = String(text ?? '');
  const pipeRows = s.split('\n').filter((line) => /^\s*\|[^|\n]+\|[^|\n]+\|/.test(line));
  return pipeRows.length >= 2;
}

const UNICODE_HSPACE_RE = /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\r\v\f\t ]+/g;

/**
 * External visual AND passage/document reference detector (DET-06).
 * Returns { visual: string | null, passage: string | null } so items referencing both are checked on both.
 */
export function findExternalAssetReferences(textInput, { hasInlineTable = false } = {}) {
  let masked = String(textInput ?? '')
    .replace(UNICODE_HSPACE_RE, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(NON_EXTERNAL_REF_RE, ' ');

  masked = masked.replace(
    /\b(?:as\s+)?(?:shown|displayed|presented|listed)\s+below(?:\s*:|\s+to\s+[^\n:]{1,120}:\s*\n)/gi,
    ' '
  );
  masked = masked.replace(/\b(?:at|to|for|reserved|seated\s+at)\s+Table\s+\d+\b/gi, ' ');

  const visualNouns =
    '(?:diagram|figure|graph|chart|map|image|picture|photograph|photo|cartoon|screenshot|scatter\\s*plot|histogram|schematic|illustration)';

  const visualPatterns = [
    /\b(?:Fig\.|Figure|Graph|Chart|Diagram|Map)\s+\d+[a-z]?\b/,
    /\b(?:[Bb]ased\s+on|[Aa]ccording\s+to|[Rr]efer(?:ring)?\s+to|[Ii]n|[Ff]rom|[Ss]ee)\s+(?:Figure|Diagram|Map|Chart|Graph)\s+[A-Z]\b/,
    new RegExp(
      `(?<!\\bof )\\b(?:the|this)\\s+(?:accompanying|attached|uploaded|following|preceding)\\s+${visualNouns}\\b(?!\\s+(?:types?|formats?|sizes?)\\b)`,
      'i'
    ),
    new RegExp(
      `\\b(?:the|this)\\s+(?:[a-z0-9-]+\\s+){0,2}${visualNouns}\\s+(?:above|below|shown|pictured|attached|uploaded|at\\s+(?:left|right))\\b`,
      'i'
    ),
    new RegExp(`\\b(?:as\\s+)?(?:shown|pictured|illustrated|displayed|presented)\\s+in\\s+the\\s+${visualNouns}\\b`, 'i'),
    /\b(?:as\s+)?(?:shown|pictured|illustrated)\s+(?:above|below)\b(?!\s*[-:]|\s+in\s+(?:my|your)\s+(?:previous\s+)?message)/i,
    /\bin\s+the\s+(?:[a-z0-9-]+\s+)?(?:diagram|figure|chart|graph|photograph|photo|cartoon|schematic|circuit|setup)\s+shown\b/i,
    /\bin\s+the\s+(?:diagram|figure|photograph|photo|cartoon|scatter\s*plot|histogram|bar\s+graph|line\s+graph)\b(?!\s+(?:of\s+(?:speech|[a-z]\s*=|[a-z]\([a-z]\))|skater|skating|out|eight|8)\b)/i,
    new RegExp(
      `\\b(?:consider|examine|inspect|study)\\s+(?:the|this)\\s+${visualNouns}\\b(?!\\s+(?:of\\s+(?:speech|[a-z]\\s*=|[a-z]\\([a-z]\\)|the\\s+function)|types?|formats?|projection|keys?)\\b|\\s+[A-Z]\\b|\\s+[a-z]\\()`,
      'i'
    ),
    /\b(?:data\s+in|information\s+in|results\s+in)\s+the\s+(?:chart|graph|figure|diagram)\b/i,
    /\bsupported\s+by\s+(?:the\s+data\s+in\s+)?the\s+(?:graph|chart|figure|diagram)\b/i,
    new RegExp(
      `\\b(?:based\\s+on|according\\s+to|refer(?:ring)?\\s+to|look(?:ing)?\\s+at)\\s+(?:the\\s+data\\s+in\\s+)?(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?${visualNouns}\\b(?!\\s+of\\s+(?:speech|[a-z]\\s*=|[a-z]\\([a-z]\\)|the\\s+function)\\b)`,
      'i'
    ),
    new RegExp(
      `\\b(?:use|using)\\s+(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?${visualNouns}\\s+(?:to|above|below|shown)\\b`,
      'i'
    ),
    /\b(?:point|points|slope|value|values|trend|region|curve|line|interval|data)\s+on\s+the\s+(?:graph|chart|diagram|map|scatter\s*plot|histogram)\b(?!\s+of\s+(?:[a-z]\s*=|[a-z]\([a-z]\)|the\s+function)\b)/i,
    new RegExp(
      `\\b(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?(?:graph|chart|diagram|figure|map|photograph|photo|cartoon|scatter\\s*plot|histogram)\\s+(?:shows|displays|depicts|illustrates|presents|summarizes|compares|tracks|plots|indicates|confirms|demonstrates|makes\\s+it\\s+clear)\\b(?!\\s+[a-z]\\s*:)`,
      'i'
    ),
  ];

  let visual = null;
  for (const re of visualPatterns) {
    const m = masked.match(re);
    if (m) {
      visual = m[0];
      break;
    }
  }

  const passagePatterns = [
    /\b(?:Table|Excerpt|Source|Document|Passage)\s+\d+[a-z]?\b(?=\s+(?:shows|lists|summarizes|compares|below|above|in\s+section))/,
    /\b(?:[Bb]ased\s+on|[Aa]ccording\s+to|[Rr]efer(?:ring)?\s+to|[Ii]n|[Ff]rom|[Ss]ee)\s+(?:Source|Document|Excerpt|Table|Passage)\s+(?:[A-Z]|\d+[a-z]?)\b/,
    /\bin\s+lines?\s+\d+(?:\s*[-–]\s*\d+)?\b/i,
    /\bin\s+the\s+(?:first|second|third|fourth|fifth|final|last|opening|closing)\s+paragraph\b/i,
    /\b(?:main\s+idea|central\s+claim|primary\s+purpose|author'?s\s+purpose|narrator'?s\s+tone|tone)\s+(?:of|in)\s+the\s+(?:passage|excerpt|poem|article|text|speech|letter)\b/i,
    /\b(?:in|of|from)\s+the\s+(?:passage|excerpt)\b/i,
    /\bin\s+the\s+(?:data\s+)?table\b/i,
    /\b(?:read(?:ing)?|examine|inspect)\s+(?:the|this)\s+(?:passage|excerpt|poem|data\s+table)\b(?!\s+(?:types?|formats?|forms?)\b)/i,
    /\bthe\s+(?:passage|excerpt)\s+(?:suggests|states|argues|implies|indicates|describes|explains|shows|emphasizes|claims|demonstrates|concludes)\b/i,
    /(?<!\bof )\b(?:the|this)\s+(?:accompanying|attached|uploaded|enclosed|following|preceding)\s+(?:data\s+table|table|passage|excerpt|document|doc|article|poem|source|text)\b(?!\s+(?:types?|formats?|fields?|columns?|forms?|features?)\b)/i,
    /\b(?:the|this)\s+(?:[a-z0-9-]+\s+){0,2}(?:data\s+table|table|passage|excerpt|document|source)\s+(?:above|below|shown|attached|provided(?=\s*(?:[,.;:!?]|$|above|below|here|with\s+this\b)))\b/i,
    /\b(?:as\s+)?(?:shown|displayed|presented)\s+in\s+the\s+(?:table|passage|excerpt|document|text)\b/i,
    /\b(?:data\s+in|information\s+in|results\s+in)\s+the\s+(?:table|passage|excerpt)\b/i,
    /\bsupported\s+by\s+(?:the\s+data\s+in\s+)?the\s+(?:table|passage|excerpt|document|text)\b/i,
    /\b(?:based\s+on|according\s+to|refer(?:ring)?\s+to|look(?:ing)?\s+at)\s+(?:the\s+data\s+in\s+)?(?:the|this)\s+(?:[a-z0-9-]+\s+)?(?:data\s+table|table|passage|excerpt|poem|article|document|source)\b(?!\s+(?:of|types?|formats?|forms?)\b)/i,
    /\b(?:use|using)\s+(?:the|this)\s+(?:[a-z0-9-]+\s+)?(?:data\s+table|table|passage|excerpt|source)\s+(?:to|above|below|shown)\b/i,
    /(?<!database,\s)\b(?:the|this)\s+(?:data\s+table|table)\s+(?:shows|displays|depicts|presents|summarizes|lists|compares|tracks|indicates)\b(?!\s+[a-z]\s*:)/i,
  ];

  let passage = null;
  for (const re of passagePatterns) {
    const m = masked.match(re);
    if (m) {
      if (hasInlineTable && /\btable\b/i.test(m[0]) && !/\babove\b/i.test(m[0])) {
        continue;
      }
      passage = m[0];
      break;
    }
  }

  return { visual, passage };
}

export function findExternalAssetReference(textInput, opts = {}) {
  const refs = findExternalAssetReferences(textInput, opts);
  if (refs.visual) return { match: refs.visual, kind: 'visual' };
  if (refs.passage) return { match: refs.passage, kind: 'passage' };
  return null;
}

// Non-placeholder bracket / angle allowlists for DET-05
const SAFE_UPPER_BRACKET_TAGS = new Set([
  'OK', 'INFO', 'WARN', 'WARNING', 'ERROR', 'DEBUG', 'NOTE', 'TIP',
  'IMPORTANT', 'CAUTION', 'DRAFT', 'FINAL', 'BETA', 'NEW', 'UPDATED', 'REDACTED', 'SIC',
]);

const ALLOWED_HTML_ANGLE_TAGS = new Set([
  'a', 'b', 'i', 'u', 'p', 'br', 'hr', 'em', 'strong', 'span', 'div', 'code', 'pre', 'sub', 'sup',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'table', 'tr', 'td', 'th', 'blockquote', 'img', 'svg',
]);

const INSTRUCTIONAL_BRACKET_OPEN_RE =
  /^(?:insert|add|enter|put|fill|replace|paste|write|include|specify|provide|update|personalize|customize|tailor|describe|explain|summarize|choose|select|delete|remove)\b/i;

function isChemistryBracketToken(inner) {
  return (
    CASE_SENSITIVE_SCIENCE_RE.test(inner) ||
    /^(?=.*\d)(?:[A-Z][a-z]?\d*)+(?:\^?\d*[+-]|[+-]\d*)?$/.test(inner) ||
    /^(?:[A-Z][a-z]?){1,4}(?:\^?\d*[+-]|[+-]\d*)$/.test(inner)
  );
}

// Strictly O(n) bounded char search stopping early at stopChar (prevents quadratic scans on repeated openers).
function findCharWithin(str, target, start, maxDist, stopChar = '') {
  const end = Math.min(str.length, start + maxDist);
  for (let i = start; i < end; i += 1) {
    const ch = str[i];
    if (ch === target) return i;
    if (stopChar && ch === stopChar) return -1;
  }
  return -1;
}

function stripMarkdownLinks(text) {
  if (!text.includes('](')) return text;
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '[') {
      const closeBracket = findCharWithin(text, ']', i + 1, 200, '[');
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = findCharWithin(text, ')', closeBracket + 2, 500, '\n');
        if (closeParen !== -1) {
          out += text.slice(i + 1, closeBracket);
          i = closeParen + 1;
          continue;
        }
      }
    }
    out += text[i];
    i += 1;
  }
  return out;
}

function stripInlineCodeAndJson(text) {
  let s = String(text ?? '');
  if (s.includes('```')) s = s.replace(/```[^`]{0,2000}```/g, ' ');
  if (s.includes('`')) s = s.replace(/`[^`\n]{1,200}`/g, ' ');
  if (s.includes('{')) {
    s = s.replace(/(?<![a-zA-Z0-9._~/-])\/[a-zA-Z0-9._~/-]{0,200}\{[a-zA-Z0-9_.-]{1,64}\}[a-zA-Z0-9._~/{}-]{0,200}/g, ' ');
    s = s.replace(/\{[a-zA-Z0-9_.-]{1,64}\}\s+(?:path\s+)?parameter\b/gi, ' ');
    s = s.replace(/\{[^}\n]{1,120}":[^}\n]{0,120}\}/g, ' ');
  }
  return s;
}

/**
 * High-precision O(n) placeholder & draft-token leak detector (DET-05).
 * Set allowBlankUnderscores=true on stems/passages so legitimate SAT/grammar fill-in-the-blank lines ("______") pass.
 */
export function findPlaceholderLeak(text, { allowBlankUnderscores = false } = {}) {
  const raw = String(text ?? '');
  if (!raw.trim()) return null;

  const cleaned = stripMarkdownLinks(stripInlineCodeAndJson(raw));
  const withoutQuotedNotes = cleaned.replace(/"[^"\n]{0,160}"/g, ' ');

  // 1. Square-bracket placeholders (bounded O(n) scan; skips chemistry ions & formulas like [OH-], [I-], [CO2], [ATP])
  if (cleaned.includes('[') && cleaned.includes(']')) {
    let pos = 0;
    while (pos < cleaned.length) {
      const open = cleaned.indexOf('[', pos);
      if (open === -1) break;
      const close = findCharWithin(cleaned, ']', open + 1, 80, '[');
      if (close === -1) {
        pos = open + 1;
        continue;
      }
      const inner = cleaned.slice(open + 1, close).trim();
      pos = close + 1;
      if (!inner || /^\.\.\.$|^…$/.test(inner) || /^\d{1,3}$/.test(inner)) continue;

      if (/^(?:TODO|TBD|FIXME|PLACEHOLDER|TK|XXX)$/i.test(inner)) {
        return `[${inner}]`;
      }
      if (INSTRUCTIONAL_BRACKET_OPEN_RE.test(inner)) {
        return `[${inner}]`;
      }
      if (isChemistryBracketToken(inner)) continue;

      if (/^[A-Z][A-Z0-9_ -]{1,40}$/.test(inner) && !SAFE_UPPER_BRACKET_TAGS.has(inner.toUpperCase())) {
        return `[${inner}]`;
      }
      if (/^[A-Za-z][A-Za-z0-9_-]*(?:\s+[A-Za-z][A-Za-z0-9_-]*){0,3}$/.test(inner)) {
        const lower = inner.toLowerCase();
        if (
          /\b(?:name|date|amount|total|link|url|email|phone|number|id|code|standard|skill|topic|grade|passage|figure|unit|lesson|citation|source|quote|reason|note|student|learner|author|title|answer|key|option|feedback|distractor)\b/.test(
            lower
          )
        ) {
          return `[${inner}]`;
        }
      }
    }
  }

  // 2. Angle-bracket placeholders (<student_name>, <INSERT>, excluding HTML tags) — strictly O(n)
  if (cleaned.includes('<') && cleaned.includes('>')) {
    const angleRe = /<[ \t]{0,3}\/?[ \t]{0,3}([a-zA-Z][a-zA-Z0-9 _.-]{1,40})[ \t]{0,3}>/g;
    let am;
    while ((am = angleRe.exec(cleaned)) !== null) {
      const inner = am[1].trim();
      const firstWord = inner.split(/\s+/)[0].toLowerCase();
      if (ALLOWED_HTML_ANGLE_TAGS.has(firstWord)) continue;
      if (/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(inner) || INSTRUCTIONAL_BRACKET_OPEN_RE.test(inner)) {
        return am[0];
      }
    }
  }

  // 3. Template / interpolation / draft markers (excludes 1-letter math set/sequence notation like {a_n}, {x_1})
  const patterns = [
    /(?<![a-zA-Z0-9])%[A-Z][A-Z0-9_]{2,24}%(?![a-zA-Z0-9])/,
    /(?<![a-zA-Z0-9])#[A-Z][A-Z0-9_]{2,24}#(?![a-zA-Z0-9])/,
    /<%[-=]?[^<%\n]{1,80}%>/,
    /\{\{[^}\n]{1,100}\}\}/,
    /\{%[^%\n]{1,100}%\}/,
    /<<[ \t]{0,3}[a-zA-Z][a-zA-Z0-9 _.-]{1,40}[ \t]{0,3}>>/,
    /\$\{[a-zA-Z_][a-zA-Z0-9_.-]{1,60}\}/,
    /(?<![a-zA-Z0-9])\$(?:[a-z][a-z0-9]*_[a-z0-9_]+|[a-z]+(?:Name|Email|Phone|Date|Amount|Total|Id|Code|Standard|Skill))\b/,
    /%\([a-zA-Z_][a-zA-Z0-9_]*\)[sdif]/,
    /\{(?:[0-9]{1,2}|id|[a-zA-Z]{3,32}(?:[._-][a-zA-Z0-9]+)*|[a-zA-Z]{2,}[._][a-zA-Z0-9_.-]+)\}/,
    /(?<![\da-zA-Z])%[sdif]\b/,
    /\b(?:lorem\s+ipsum|placeholder\s+text)\b/i,
    /(?:\$X+(?:\.X+)?\b|\bX{4,}\b(?!L))/,
    /\b(?:amount|student|learner|name|status|total|date|id|value|standard|skill)\s*:\s*(?:undefined|null|NaN|TBD|TODO)\b/i,
  ];
  if (!allowBlankUnderscores) {
    patterns.push(/(?<![a-zA-Z0-9])_{4,}(?![a-zA-Z0-9])/);
  }

  for (const re of patterns) {
    const m = cleaned.match(re);
    if (m) return m[0];
  }

  const todoMatch = withoutQuotedNotes.match(/\b(?:TODO|TBD|FIXME)\s*:/);
  if (todoMatch) return todoMatch[0];

  return null;
}

// Structural citation attribution for EdTech passages, excerpts, poems, studies, and primary sources (DET-04).
const UI_OR_NON_CITATION_IMMEDIATE_RE =
  /\b(?:click|tap|press|select|choose|tick|check|type|enter|open|see|named|titled|labeled|labelled|called|subject|displays?)(?:\s+on)?(?:\s+(?:the|a))?(?:\s+(?:button|tab|menu|field|option|document|report|guide|rule|page|link|box|checkbox))?(?:\s+(?:marked|named|titled))?(?:[ \t]{0,4}:)?$/i;

const SOURCE_NOUN_PATTERN =
  '(?:passage|excerpt|article|text|poem|speech|letter|story|narrative|document|source|paragraph|lines?\\s+\\d+(?:\\s*[-–]\\s*\\d+)?|section(?:\\s+\\d+(?:\\.\\d+)*)?|table|study|experiment|report|author|narrator|speaker|historian|scientist|researcher)';

const PASSAGE_NOUN_RE = new RegExp(`\\b${SOURCE_NOUN_PATTERN}\\b`, 'i');
const PRE_QUOTE_PREP_ATTR_RE = new RegExp(
  `\\b(?:as\\s+per|per|under|in|according\\s+to|citing|quoting|as\\s+stated\\s+in)(?:\\s+(?:the|this))?(?:\\s+[a-z0-9'’.-]+){0,4}\\s+${SOURCE_NOUN_PATTERN}\\b(?:\\s+(?:of\\s+the\\s+[a-z]+|section))?(?:[ \\t]{0,4}[,:](?:\\s+the\\s+(?:word|phrase|line|sentence|clause|expression|term|words))?|(?:\\s+[a-z]+){0,3}\\s+(?:is|are|was|were|says?|states?|reads?|writes?|notes?))?$`,
  'i'
);
const QUOTING_CONNECTOR_END_RE =
  /(?:\b(?:says?|states?|reads?|writes?|wrote|quotes?|cites?|mentions?|specifies|notes?|explains?|argues?|claims?|reports?|observes?|describes?|establishes?|confirms?|puts\s+it|stipulates?|requires?|provides?|(?:includes?|contains?|uses?)\s+the\s+(?:line|phrase|word|clause|wording|sentence|words))(?:\s+that)?(?:[ \t]{0,4}[,:])?|\b(?:lines?|section|paragraph)\s+\d+(?:[-–]\d+)?(?:[ \t]{0,4}[,:])?(?:\s+the\s+(?:word|phrase|line|sentence|expression))?|:)$/i;
const POST_QUOTE_ATTR_RE = new RegExp(
  `^(?:[ \\t]{0,4}[,—–-]\\s*|\\s*)(?:(?:as\\s+per|according\\s+to|per|from|in)(?:\\s+(?:the|this))?(?:\\s+[a-z0-9'’.-]+){0,4}\\s+${SOURCE_NOUN_PATTERN}\\b|\\([^)\\n]{0,60}\\b${SOURCE_NOUN_PATTERN}\\b[^)\\n]{0,40}\\))`,
  'i'
);

function isAttributedQuoteContext(raw, startIdx, endIdx) {
  const windowStart = Math.max(0, startIdx - 180);
  const rawBefore = raw.slice(windowStart, startIdx).trimEnd();
  const sentBreaks = [...rawBefore.matchAll(/(?<!\d)[.!?](?!\d)\s+|\n/g)];
  const sentBefore = (
    sentBreaks.length
      ? rawBefore.slice(sentBreaks[sentBreaks.length - 1].index + sentBreaks[sentBreaks.length - 1][0].length)
      : rawBefore
  )
    .replace(/\s+/g, ' ')
    .trim();
  const immediateBefore = sentBefore.slice(-64).trim();
  const after = raw
    .slice(endIdx + 1, endIdx + 84)
    .replace(/\s+/g, ' ');

  if (UI_OR_NON_CITATION_IMMEDIATE_RE.test(immediateBefore)) return false;
  if (/\b(?:titled|named|called)$/i.test(immediateBefore)) return false;

  if (POST_QUOTE_ATTR_RE.test(after)) return true;
  if (PRE_QUOTE_PREP_ATTR_RE.test(sentBefore)) return true;
  if (PASSAGE_NOUN_RE.test(sentBefore) && QUOTING_CONNECTOR_END_RE.test(immediateBefore)) {
    return true;
  }
  return false;
}

/**
 * Multi-format O(n) quote extractor supporting double quotes, guillemets, single-quoted citations,
 * and attributed Markdown blockquotes.
 */
export function extractQuotedSpans(text, minLen = 14, { withMeta = false } = {}) {
  const raw = String(text ?? '');
  const results = [];
  const seenOffsets = new Set();
  const floorMin = Math.min(minLen, 8);

  const pushSpan = (clean, startIdx, endIdx, forceAttributed = false) => {
    const normClean = clean.replace(/\s+/g, ' ').trim();
    if (normClean.length < floorMin || normClean.length > 1200) return;
    const attributed = forceAttributed || isAttributedQuoteContext(raw, startIdx, endIdx);
    const effectiveMin = attributed ? floorMin : minLen;
    if (normClean.length >= effectiveMin) {
      const key = `${startIdx}:${normClean}`;
      if (seenOffsets.has(key)) return;
      seenOffsets.add(key);
      results.push(withMeta ? { text: normClean, attributed } : normClean);
    }
  };

  // Pass 1: Double quotes
  {
    let inQ = false;
    let startIdx = 0;
    let buf = '';
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      const prev = i > 0 ? raw[i - 1] : '';
      if (!inQ) {
        if (ch === '“') {
          inQ = true;
          startIdx = i;
          buf = '';
        } else if (ch === '"' && !/[0-9a-zA-Z]/.test(prev)) {
          inQ = true;
          startIdx = i;
          buf = '';
        }
      } else if (ch === '"' || ch === '”') {
        pushSpan(buf, startIdx, i);
        inQ = false;
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (inQ && buf.trim().length >= 10 && isAttributedQuoteContext(raw, startIdx, raw.length - 1)) {
      const firstSentence = buf.split(/(?<!\d)[.!?](?!\d)|\n/)[0].trim();
      if (firstSentence.length >= 10) {
        pushSpan(firstSentence, startIdx, startIdx + firstSentence.length, true);
      }
    }
  }

  // Pass 2: Guillemets (excludes '«' inside body for strict O(n) safety)
  if (raw.includes('«') && raw.includes('»')) {
    const gRe = /«([^«»]{6,1200})»/g;
    let gm;
    while ((gm = gRe.exec(raw)) !== null) {
      pushSpan(gm[1], gm.index, gm.index + gm[0].length - 1);
    }
  }

  // Pass 3: Single-quoted citations
  {
    let inQ = false;
    let startIdx = 0;
    let buf = '';
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      const prev = i > 0 ? raw[i - 1] : '';
      const next = i + 1 < raw.length ? raw[i + 1] : '';
      if (!inQ) {
        if (ch === '‘' || (ch === "'" && !/[0-9a-zA-Z]/.test(prev) && !/[0-9]/.test(next))) {
          inQ = true;
          startIdx = i;
          buf = '';
        }
      } else if ((ch === "'" || ch === '’') && !/[a-zA-Z]/.test(next)) {
        pushSpan(buf, startIdx, i);
        inQ = false;
        buf = '';
      } else if (ch === '\n' && buf.length > 400) {
        inQ = false;
        buf = '';
      } else {
        buf += ch;
      }
    }
  }

  // Pass 4: Attributed Markdown blockquotes (horizontal whitespace only before '>' for O(n) safety)
  if (raw.includes('>')) {
    const bqRe = /(^|\n)[ \t]*>[ \t]+([^\n]{10,1200})/g;
    let bm;
    while ((bm = bqRe.exec(raw)) !== null) {
      const idx = bm.index + bm[1].length;
      if (isAttributedQuoteContext(raw, idx, idx + bm[0].length - bm[1].length)) {
        pushSpan(bm[2], idx, idx + bm[0].length - bm[1].length, true);
      }
    }
  }

  return results;
}

function isQuoteGroundedIn(quoteText, normCorpus) {
  if (!normCorpus) return false;
  if (/(?:\[\s*(?:\.\.\.|…)\s*\]|\.\.\.|…)/.test(quoteText)) {
    const parts = quoteText
      .split(/(?:\[\s*(?:\.\.\.|…)\s*\]|\.\.\.|…)/)
      .map((p) => normalizeText(p))
      .filter((p) => p.length >= 6);
    if (!parts.length) return false;
    let cursor = 0;
    for (const part of parts) {
      const idx = normCorpus.indexOf(part, cursor);
      if (idx === -1) return false;
      cursor = idx + part.length;
    }
    return true;
  }
  const normQ = normalizeText(quoteText);
  return Boolean(normQ && normCorpus.includes(normQ));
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

/**
 * Structural cross-item contradiction detector for DET-07 (two items citing the same quoted passage span).
 * Flags conflict ONLY on concrete structural evidence (never blind low-Jaccard guessing):
 *   1. Direct polarity or antonym flip between keyed conclusions (e.g. rose/fell, first/last, increased/decreased, negation flip).
 *   2. Mutual-exclusion collision: one item's keyed answer directly matches a wrong distractor of the sibling item.
 *   3. Contrast-clause split: the shared span explicitly contrasts "X, not Y" / "X over Y" / "X versus Y", and the two items key opposite sides.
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

  // Signal 1: Direct negation or antonym flip between keyed conclusions
  if (hasNegationWord(primaryKeyText) !== hasNegationWord(sibKeyText) || hasAntonymSwap(primaryKeyText, sibKeyText)) {
    return true;
  }

  const pToks = contentTokens(primaryKeyText);
  const sToks = contentTokens(sibKeyText);

  // Signal 2: One item's keyed answer collides with a distractor of the other item
  {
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
  if (contrastMatch) {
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
      re: /\b(?:correct\s+)?(?:answer|choice|option|response|key)\s+is\s+not\s+(?:(?:choice|option)\s+)?\(?([A-D])\)?,?\s+but\s+(?:(?:choice|option)\s+)?\(?([A-D])\)?(?![a-zA-Z])/gi,
      group: 2,
    },
    {
      re: /\b(?:(?:the\s+)?(?:correct|right|best)\s+(?:answer|choice|option|response)|(?:the\s+)?(?:answer|key)|correct)(?:\s+here)?(?:\s+is(?:[ \t]{0,4}:)?|[ \t]{0,4}[:=])\s*(?:(?:choice|option)\s+)?\(?([A-D])\)?(?![a-zA-Z])/gi,
      group: 1,
    },
    {
      re: /\b(?:this|which)\s+makes\s+(?:(?:choice|option)\s+)?\(?([A-D])\)?\s+the\s+(?:correct|right|best)\s+(?:answer|choice|option|response)\b/gi,
      group: 1,
    },
    {
      re: /\b(?:choice|option)\s+\(?([A-D])\)?\s+(?:correctly|best|accurately|directly)\s+(?:identifies|describes|explains|states|answers|reflects|captures|summarizes|matches|shows|supports)\b/gi,
      group: 1,
    },
    {
      re: /(?:^|[,;]\s*|\b(?:therefore|thus|so|hence|only)(?:,\s*|\s+)|\b(?:choice|option)\s+)\(?([A-D])\)?\s+is\s+(?:the\s+)?(?:correct|right|best)(?:\s+(?:answer|choice|option|response))?\b/gi,
      group: 1,
    },
    {
      re: /\b(?:therefore|thus|hence|so|it\s+is)(?:,\s*|\s+)(?:choice|option)\s+\(?([A-D])\)?(?![a-zA-Z])/gi,
      group: 1,
    },
  ];

  for (const rawSent of sentences) {
    const clauses = rawSent.split(/;\s*(?:however(?:,\s*|\s+))?|,\s+(?:but|however|yet)\s+/i);
    for (const rawClause of clauses) {
      let clause = rawClause.trim();
      if (!clause) continue;

      clause = clause.replace(/^\s*(?:Although|Though|Even\s+though|While)\b[^,]{1,90},\s*/i, '');

      // Skip misconception, reported-belief, and partial-credit distractor rejection clauses
      if (
        /\b(?:many\s+students|students?\s+(?:often|frequently|commonly|might|may|could|sometimes)|a\s+common\s+(?:error|mistake|misconception)|some\s+(?:may\s+)?think|tempting\s+to\s+think|is\s+the\s+best\s+distractor|distractor|(?:incorrectly|mistakenly|erroneously|falsely|wrongly)\s+(?:choose|pick|select|believe|think|assume)|only\s+in\s+[a-z]+|\bbut\s+(?:misses|fails|lacks|ignores|overlooks|omits|does\s+not|doesn't|contradicts|misstates|leaves\s+out))\b/i.test(
          clause
        )
      ) {
        continue;
      }

      for (const { re, group } of patterns) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(clause)) !== null) {
          const rawLetter = m[group];
          if (!rawLetter || rawLetter !== rawLetter.toUpperCase()) continue;
          const letter = rawLetter;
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

const CANNED_FEEDBACK_RE =
  /^(?:(?:(?:option|choice)\s+[a-d]|that|this)\s+is\s+)?(?:incorrect|wrong(?:\s+answer)?|not\s+(?:quite|correct|the\s+correct\s+answer)|no|try\s+again)[.!,]?(?:\s+(?:please\s+)?(?:review\s+the\s+(?:passage|text|question|graph|figure)|re-?read\s+the\s+(?:passage|text)|try\s+again|this\s+is\s+not\s+the\s+correct\s+answer|that\s+is\s+not\s+correct|choose\s+another\s+answer|and\s+try\s+again)[.!]?){0,2}$/i;

/**
 * Run all 9 deterministic Layer 0 EdTech assessment verification checks on an item
 * (and optional sibling items from the same passage/bank).
 */
export function runDeterministicAudit(item) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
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
    if (stem.length < 15) issues.push('Question stem is missing or shorter than 15 characters.');
    const missingKeys = optionEntries.filter(([, text]) => !text).map(([k]) => k);
    if (missingKeys.length) issues.push(`Missing option text for: ${missingKeys.join(', ')}.`);
    if (!correctKey || !VALID_KEYS.has(correctKey)) {
      issues.push(`Answer key "${correctKey || '(blank)'}" must be one of A, B, C, or D.`);
    }
    if (rationale.length < 20) issues.push('Answer rationale is missing or shorter than 20 characters.');
    checks.push({
      id: 'DET-01',
      name: 'Schema & Answer Key Contract',
      severity: 'critical',
      status: issues.length ? 'fail' : 'pass',
      summary: issues.length
        ? issues.join(' ')
        : `Valid 4-option assessment item keyed to ${correctKey} with complete rationale.`,
      evidence: issues,
    });
  }

  // DET-02: Duplicate & Colliding Options (science/SI/operator-safe equality)
  {
    const normMap = new Map();
    for (const [k, text] of optionEntries) {
      if (!text) continue;
      const norm = normalizeOptionForEquality(text);
      if (!norm) continue;
      if (!normMap.has(norm)) normMap.set(norm, []);
      normMap.get(norm).push(k);
    }
    const collisions = [...normMap.values()].filter((grp) => grp.length >= 2);
    const failed = collisions.length > 0;
    checks.push({
      id: 'DET-02',
      name: 'Duplicate & Colliding Options',
      severity: 'critical',
      status: failed ? 'fail' : 'pass',
      summary: failed
        ? `Duplicate options detected: ${collisions.map((g) => `${g.join(' and ')} collapse to identical text`).join('; ')}.`
        : 'All four answer options are distinct after whitespace, sign, and prose-case normalization.',
      evidence: collisions.map((g) => `Options ${g.join(' & ')} normalize to "${normalizeOptionForEquality(options[g[0]])}"`),
    });
  }

  // DET-03: Option-Length Cueing & Structural Parallelism (U3 / U4)
  {
    const counts = optionEntries.map(([k, text]) => ({ k, n: countWords(text) }));
    const maxW = Math.max(0, ...counts.map((c) => c.n));
    const hasAll4 = counts.every((c) => c.n > 0);
    if (!hasAll4 || !VALID_KEYS.has(correctKey) || maxW <= 5) {
      checks.push({
        id: 'DET-03',
        name: 'Option-Length Cueing (U3/U4)',
        severity: 'major',
        status: 'skip',
        summary:
          maxW <= 5 && hasAll4
            ? `Not evaluated — short-phrase options (max ${maxW} words) are exempt from length-cueing ratios.`
            : 'Not evaluated — requires 4 non-empty options and a valid key.',
        evidence: [],
      });
    } else {
      const keyEntry = counts.find((c) => c.k === correctKey);
      const distEntries = counts.filter((c) => c.k !== correctKey);
      const meanDist = distEntries.reduce((acc, d) => acc + d.n, 0) / distEntries.length;
      const longestDist = distEntries.reduce((best, d) => (d.n > best.n ? d : best), distEntries[0]);

      const keyRatio = meanDist > 0 ? keyEntry.n / meanDist : 1;
      const distRatio = keyEntry.n > 0 ? longestDist.n / keyEntry.n : 1;

      const issues = [];
      if (keyRatio > 1.35 && keyEntry.n - meanDist >= 4) {
        issues.push(
          `Keyed option ${correctKey} (${keyEntry.n} words) is ${keyRatio.toFixed(2)}× the mean distractor length (${meanDist.toFixed(1)} words) — length-cueing violation (limit ≤ 1.35×).`
        );
      }
      if (distRatio > 1.5 && longestDist.n - keyEntry.n >= 5) {
        issues.push(
          `Distractor ${longestDist.k} (${longestDist.n} words) is ${distRatio.toFixed(2)}× the keyed answer (${keyEntry.n} words) — non-parallel option length (limit ≤ 1.50×).`
        );
      }
      const failed = issues.length > 0;
      checks.push({
        id: 'DET-03',
        name: 'Option-Length Cueing (U3/U4)',
        severity: 'major',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `Option-length asymmetry detected (key ${correctKey}: ${keyEntry.n} words vs. ${meanDist.toFixed(1)}-word distractor average).`
          : `Balanced option lengths: key ${correctKey} is ${keyEntry.n} words vs. ${meanDist.toFixed(1)}-word distractor average (${keyRatio.toFixed(2)}×).`,
        evidence: issues,
      });
    }
  }

  // DET-04: Grounded Passage Citations
  {
    const rawQuotes = [
      ...extractQuotedSpans(stem, 14, { withMeta: true }),
      ...extractQuotedSpans(rationale, 14, { withMeta: true }),
    ];
    const normPassage = normalizeText(passage);
    const verifiableQuotes = rawQuotes.filter((q) => q.attributed);

    if (!verifiableQuotes.length) {
      checks.push({
        id: 'DET-04',
        name: 'Grounded Passage Citations',
        severity: 'major',
        status: 'skip',
        summary: 'Not evaluated — stem and rationale contain no attributed passage citations.',
        evidence: [],
      });
    } else if (!passage) {
      checks.push({
        id: 'DET-04',
        name: 'Grounded Passage Citations',
        severity: 'major',
        status: 'fail',
        summary: `Item cites ${verifiableQuotes.length} attributed passage quote(s) with no attached passage to verify against.`,
        evidence: verifiableQuotes.map((q) => `Unverified quote: "${q.text}"`),
      });
    } else {
      const ungrounded = verifiableQuotes.filter((q) => !isQuoteGroundedIn(q.text, normPassage));
      const failed = ungrounded.length > 0;
      checks.push({
        id: 'DET-04',
        name: 'Grounded Passage Citations',
        severity: 'major',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `${ungrounded.length} attributed quote(s) do not appear verbatim in the attached passage.`
          : `All ${verifiableQuotes.length} attributed quote(s) verified verbatim in the attached passage.`,
        evidence: ungrounded.map((q) => `Not found in passage: "${q.text}"`),
      });
    }
  }

  // DET-05: Placeholder & Draft Leakage (across stem, passage, options, rationale, and learner feedback)
  {
    const hits = [];
    const stemLeak = findPlaceholderLeak(stem, { allowBlankUnderscores: true });
    if (stemLeak) hits.push(`Stem: ${stemLeak}`);
    if (passage) {
      const passageLeak = findPlaceholderLeak(passage, { allowBlankUnderscores: true });
      if (passageLeak) hits.push(`Passage: ${passageLeak}`);
    }
    for (const [k, text] of optionEntries) {
      const optLeak = findPlaceholderLeak(text);
      if (optLeak) hits.push(`Option ${k}: ${optLeak}`);
    }
    const ratLeak = findPlaceholderLeak(rationale);
    if (ratLeak) hits.push(`Rationale: ${ratLeak}`);
    for (const k of keys) {
      const fbText = String(feedback[k] ?? '').trim();
      if (!fbText) continue;
      const fbLeak = findPlaceholderLeak(fbText);
      if (fbLeak) hits.push(`Feedback ${k}: ${fbLeak}`);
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
    });
  }

  // DET-06: Unattached Visual / Passage Stimulus Reference (checks visual and passage refs independently)
  {
    const combined = `${stem}\n${rationale}`;
    const inlineTable = hasInlineMarkdownTable(passage) || hasInlineMarkdownTable(stem);
    const refs = findExternalAssetReferences(combined, { hasInlineTable: inlineTable });
    const hasSubstantivePassage = passage.length >= 30 && countWords(passage) >= 5;

    const evidence = [];
    if (refs.visual && !hasVisualAsset) {
      evidence.push(`Visual reference without asset: "${refs.visual}"`);
    }
    if (refs.passage && !hasSubstantivePassage) {
      evidence.push(`Passage reference without substantive stimulus: "${refs.passage}"`);
    }

    const failed = evidence.length > 0;
    let summary = 'Self-contained item — no unattached figure, graph, or passage reference matched.';
    if (failed) {
      if (refs.visual && !hasVisualAsset && refs.passage && !hasSubstantivePassage) {
        summary = 'Item references both an unattached visual figure and an unattached passage stimulus.';
      } else if (refs.visual && !hasVisualAsset) {
        summary =
          'Item references a visual figure, graph, or diagram with no visual asset attached (plain text passage alone does not satisfy visual inspection).';
      } else {
        summary = 'Item references a passage, excerpt, or table with no substantive passage stimulus attached.';
      }
    } else if (refs.visual && refs.passage) {
      summary = 'Referenced visual figure and passage stimulus are both attached.';
    } else if (refs.visual) {
      summary = 'Referenced visual figure is marked attached.';
    } else if (refs.passage) {
      summary = 'Referenced passage or table stimulus is attached.';
    }

    checks.push({
      id: 'DET-06',
      name: 'Visual / Passage Attachment',
      severity: 'major',
      status: failed ? 'fail' : 'pass',
      summary,
      evidence,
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
        summary: 'Not evaluated — no sibling items attached from the same passage or bank.',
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
          summary: 'Not evaluated — no shared quoted passage span found between primary and sibling items.',
          evidence: [],
          collisions: [],
        });
      } else {
        const failed = collisions.length > 0;
        checks.push({
          id: 'DET-07',
          name: 'Cross-Item Sibling Contradiction',
          severity: 'critical',
          status: failed ? 'fail' : 'pass',
          summary: failed
            ? `Two bank items cite the same passage span with conflicting keyed conclusions (${item?.id || 'Item A'} key ${collisions[0].primaryKey} vs. ${collisions[0].siblingId} key ${collisions[0].siblingKey}).`
            : `Checked against ${siblings.length} sibling item(s): keyed conclusions do not conflict on shared passage spans.`,
          evidence: collisions.map(
            (c) =>
              `Span "${c.span}" → ${item?.id || 'primary'} keys ${c.primaryKey} ("${c.primaryKeyText}") vs. ${c.siblingId} keys ${c.siblingKey} ("${c.siblingKeyText}").`
          ),
          collisions,
        });
      }
    }
  }

  // DET-08: Rationale–Key Alignment
  {
    if (!VALID_KEYS.has(correctKey) || !rationale) {
      checks.push({
        id: 'DET-08',
        name: 'Rationale–Key Alignment',
        severity: 'critical',
        status: 'skip',
        summary: 'Not evaluated — requires both a valid answer key and rationale.',
        evidence: [],
      });
    } else {
      const assertions = extractAssertedOptionLetters(rationale);
      const confirmsKey = assertions.some((a) => a.letter === correctKey);
      const mismatch = assertions.find((a) => a.letter !== correctKey) || null;
      const failed = Boolean(mismatch);
      checks.push({
        id: 'DET-08',
        name: 'Rationale–Key Alignment',
        severity: 'critical',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `Answer key is ${correctKey}, while rationale asserts Choice ${mismatch.letter} ("${mismatch.phrase}").`
          : confirmsKey
            ? `Rationale explicitly confirms answer key ${correctKey}.`
            : `No conflicting option letter asserted against answer key ${correctKey}.`,
        evidence: failed ? [`Keyed answer: ${correctKey}`, `Rationale asserts: "${mismatch.phrase}"`] : [],
      });
    }
  }

  // DET-09: Canned / Duplicate Distractor Feedback
  {
    const distractorKeys = VALID_KEYS.has(correctKey) ? keys.filter((k) => k !== correctKey) : keys;
    const distractorFb = distractorKeys
      .map((k) => ({ k, raw: String(feedback[k] ?? '').trim(), norm: normalizeText(feedback[k]) }))
      .filter((x) => x.raw.length > 0);

    if (distractorFb.length < 2) {
      checks.push({
        id: 'DET-09',
        name: 'Distractor Feedback Quality',
        severity: 'major',
        status: 'skip',
        summary: 'Not evaluated — fewer than two wrong-option learner feedback strings attached.',
        evidence: [],
      });
    } else {
      const groups = new Map();
      for (const f of distractorFb) {
        if (!groups.has(f.norm)) groups.set(f.norm, []);
        groups.get(f.norm).push(f.k);
      }
      const dupes = [...groups.values()].filter((ks) => ks.length >= 2);
      const canned = distractorFb.filter((f) => countWords(f.raw) <= 12 && CANNED_FEEDBACK_RE.test(f.raw));

      const issues = [];
      if (dupes.length) {
        for (const ks of dupes) {
          issues.push(`Identical feedback reused across distractors ${ks.join(' & ')}: "${feedback[ks[0]]}"`);
        }
      }
      if (canned.length) {
        issues.push(
          `Generic boilerplate feedback on option${canned.length > 1 ? 's' : ''} ${canned.map((c) => c.k).join(', ')} (missing misconception-specific explanation).`
        );
      }
      const failed = issues.length > 0;
      checks.push({
        id: 'DET-09',
        name: 'Distractor Feedback Quality',
        severity: 'major',
        status: failed ? 'fail' : 'pass',
        summary: failed
          ? `${issues.length} distractor feedback defect${issues.length === 1 ? '' : 's'} detected across wrong-answer explanations.`
          : `All ${distractorFb.length} distractor feedback strings are distinct and misconception-specific.`,
        evidence: issues,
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
  const maxOpeningReuse = Math.max(0, ...openingCounts.values()) / list.length;

  const isMonoculture = meanPairwise >= 0.32 || maxOpeningReuse >= 0.75;
  return {
    itemCount: list.length,
    meanPairwise,
    maxOpeningReusePct: Math.round(maxOpeningReuse * 100),
    uniqueOpenings: openingCounts.size,
    matrix,
    verdict: isMonoculture ? 'fail' : 'pass',
  };
}

/**
 * Illustrative Calibration Lab model (default strictness 74 -> 0.88% escape, ~9 of 1,000 items, 47% L0 savings).
 */
export function simulateCalibration({
  batchSize = 1000,
  strictness = 74,
  useDeterministicFirst = true,
  splitCriteria = true,
  useMultimodal = true,
  baseDefectRate = 0.18,
  visualAssetShare = 0.30,
} = {}) {
  const n = Math.max(100, Math.min(10000, Number(batchSize) || 1000));
  const s = Math.max(15, Math.min(95, Number(strictness) || 74)) / 100;
  const defectRate = Math.max(0, Math.min(1, Number(baseDefectRate ?? 0.18)));

  const totalDefective = n * defectRate;
  const totalClean = n - totalDefective;

  const detDefects = totalDefective * 0.47;
  const visualDefects = totalDefective * 0.18;
  const semanticDefects = totalDefective * 0.35;

  const caughtDet = useDeterministicFirst ? detDefects * 0.96 : 0;
  const itemsReachingLLM = Math.max(1, n - caughtDet);

  const semanticCeiling = splitCriteria ? 0.96 : 0.76;
  const semanticRecall = Math.min(0.985, semanticCeiling * (0.52 + 0.56 * Math.pow(s, 0.72)));

  const remainingDetDefects = detDefects - caughtDet;
  const llmDetRecall = splitCriteria ? 0.78 * (0.6 + 0.45 * s) : 0.58 * (0.55 + 0.45 * s);
  const caughtDetByLLM = remainingDetDefects * Math.min(0.92, llmDetRecall);

  const visualRecall = useMultimodal
    ? Math.min(0.95, 0.94 * (0.58 + 0.46 * Math.pow(s, 0.75)))
    : 0.12;
  const caughtVisual = visualDefects * visualRecall;
  const caughtSemantic = semanticDefects * semanticRecall;

  const totalCaught = caughtDet + caughtDetByLLM + caughtVisual + caughtSemantic;
  const shippedDefectsRaw = Math.max(0, totalDefective - totalCaught);
  const shippedDefectsInt = Math.round(shippedDefectsRaw);
  const escapeRatePct = (shippedDefectsRaw / n) * 100;
  const defectRecallPct = totalDefective > 0 ? (totalCaught / totalDefective) * 100 : 100;

  const fpScale = splitCriteria ? 0.13 : 0.21;
  const fpRate = Math.min(0.42, fpScale * Math.pow(s, 2.35));
  const falseFailCount = Math.round(totalClean * fpRate);

  const structuralLlmCost = useDeterministicFirst ? 0 : 0.036;
  const semanticLlmCost = splitCriteria ? 0.042 : 0.026;
  const visionLlmCost = useMultimodal ? 0.018 * visualAssetShare : 0;
  const regenOverhead = falseFailCount * 0.035;

  const estimatedCostUsd = itemsReachingLLM * (structuralLlmCost + semanticLlmCost + visionLlmCost) + regenOverhead;
  const baselineNoL0Usd = n * (0.036 + semanticLlmCost + visionLlmCost) + regenOverhead;
  const costSavedPct = baselineNoL0Usd > 0
    ? Math.max(0, ((baselineNoL0Usd - estimatedCostUsd) / baselineNoL0Usd) * 100)
    : 0;

  const curve = [];
  for (let pct = 15; pct <= 95; pct += 5) {
    const sv = pct / 100;
    const semR = Math.min(0.985, semanticCeiling * (0.52 + 0.56 * Math.pow(sv, 0.72)));
    const detR = splitCriteria ? 0.78 * (0.6 + 0.45 * sv) : 0.58 * (0.55 + 0.45 * sv);
    const visR = useMultimodal ? Math.min(0.95, 0.94 * (0.58 + 0.46 * Math.pow(sv, 0.75))) : 0.12;
    const caught = caughtDet + remainingDetDefects * Math.min(0.92, detR) + visualDefects * visR + semanticDefects * semR;
    const escPct = (Math.max(0, totalDefective - caught) / n) * 100;
    const fpPct = Math.min(42, fpScale * Math.pow(sv, 2.35) * 100);
    curve.push({
      strictness: pct,
      fpPct: Number(fpPct.toFixed(1)),
      escapePct: Number(escPct.toFixed(2)),
    });
  }

  return {
    batchSize: n,
    strictness: Math.round(s * 100),
    totalDefective: Math.round(totalDefective),
    caughtDeterministic: Math.round(caughtDet),
    itemsReachingLLM: Math.round(itemsReachingLLM),
    shippedDefects: shippedDefectsInt,
    escapeRatePct: Number(escapeRatePct.toFixed(2)),
    defectRecallPct: Number(defectRecallPct.toFixed(1)),
    falsePositivePct: Number((fpRate * 100).toFixed(1)),
    falseFailCount,
    estimatedCostUsd: Math.round(estimatedCostUsd),
    costSavedPct: Math.round(costSavedPct),
    meetsTarget: Number(escapeRatePct.toFixed(2)) < 1.0 && shippedDefectsInt < Math.round(n * 0.01),
    curve,
  };
}
