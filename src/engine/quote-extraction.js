// External asset reference detection, placeholder leak checks, and quote attribution extraction.
import {
  CASE_SENSITIVE_SCIENCE_RE,
  isAsciiDigit,
  isAsciiLetter,
  isSpaceChar,
  isVulgarFractionChar,
  normalizeCitationText,
  normalizeText,
  stripTrailingChars,
} from './normalize.js';

const NON_EXTERNAL_REF_RE = /\b(?:periodic\s+table|database\s+table|lookup\s+table|pivot\s+table|truth\s+table|hash\s+table|water\s+table|multiplication\s+table|northwest\s+passage|middle\s+passage|passage\s+of\s+(?:the\s+)?[a-z]+|text\s+(?:field|box|input|area|features?)|source\s+(?:code|types?|control|system|branch|of\s+error)|linear\s+map|map\s+(?:projection|types?|keys?|function)|document\s+(?:types?|formats?)|passage\s+types?|poem\s+forms?|file\s+(?:types?|formats?)|image\s+(?:formats?|sizes?|dimensions?|resolution|distance|formed\s+by|upload\s+page)|mirror\s+image|chart\s+(?:types?|formats?|tool)|topped\s+the\s+chart|org\s+chart|figure\s+(?:out|skater|skating|of\s+speech|eight|8|you\s+quoted|of\s+\$)|bus\s+lines?\s+\d+|shown\s+below\s+zero|vitamin\s+[a-d]|type\s+[a-d]\b|(?:rests|falls|sits|lies|slides|rolls)\s+(?:on|off|from|across)\s+the\s+table|graph\s+[A-Z]\s+(?:has|contains|is|represents)|source\s+[A-Z]\s+(?:emits|produces|radiates|of\s+error))\b/gi;


export const UNICODE_HSPACE_RE = /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\r\v\f\t ]+/g;
const EXTERNAL_VISUAL_NOUNS =
  '(?:diagram|figure|graph|chart|map|image|picture|photograph|photo|cartoon|screenshot|scatter\\s*plot|histogram|schematic|illustration)';
const EXTERNAL_VISUAL_HINT_RE =
  /\b(?:fig\.?|figure|graph|chart|diagram|map|image|picture|photograph|photo|cartoon|screenshot|scatter|histogram|schematic|illustration|shown|pictured|illustrated|circuit|setup)\b/i;
const EXTERNAL_PASSAGE_HINT_RE =
  /\b(?:table|excerpt|source|document|doc|passage|lines?|paragraph|poem|article|text|speech|letter)\b/i;
const EXTERNAL_ANY_HINT_RE =
  /\b(?:fig\.?|figure|graph|chart|diagram|map|image|picture|photograph|photo|cartoon|screenshot|scatter|histogram|schematic|illustration|shown|pictured|illustrated|circuit|setup|table|excerpt|source|document|doc|passage|lines?|paragraph|poem|article|text|speech|letter)\b/i;

const EXTERNAL_VISUAL_PATTERNS = [
  /\b(?:Fig\.|Figure|Graph|Chart|Diagram|Map)\s+\d+[a-z]?\b/,
  /\b(?:[Bb]ased\s+on|[Aa]ccording\s+to|[Rr]efer(?:ring)?\s+to|[Ii]n|[Ff]rom|[Ss]ee)\s+(?:Figure|Diagram|Map|Chart|Graph)\s+[A-Z]\b/,
  new RegExp(
    `(?<!\\bof )\\b(?:the|this)\\s+(?:accompanying|attached|uploaded|following|preceding)\\s+${EXTERNAL_VISUAL_NOUNS}\\b(?!\\s+(?:types?|formats?|sizes?)\\b)`,
    'i'
  ),
  new RegExp(
    `\\b(?:the|this)\\s+(?:[a-z0-9-]+\\s+){0,2}${EXTERNAL_VISUAL_NOUNS}\\s+(?:above|below|shown|pictured|attached|uploaded|at\\s+(?:left|right))\\b`,
    'i'
  ),
  new RegExp(
    `\\b(?:as\\s+)?(?:shown|pictured|illustrated|displayed|presented)\\s+in\\s+the\\s+${EXTERNAL_VISUAL_NOUNS}\\b`,
    'i'
  ),
  /\b(?:as\s+)?(?:shown|pictured|illustrated)\s+(?:above|below)\b(?!\s*[-:]|\s+in\s+(?:my|your)\s+(?:previous\s+)?message)/i,
  /\bin\s+the\s+(?:[a-z0-9-]+\s+)?(?:diagram|figure|chart|graph|photograph|photo|cartoon|schematic|circuit|setup)\s+shown\b/i,
  /\bin\s+the\s+(?:diagram|figure|photograph|photo|cartoon|scatter\s*plot|histogram|bar\s+graph|line\s+graph)\b(?!\s+(?:of\s+(?:speech|[a-z]\s*=|[a-z]\([a-z]\))|skater|skating|out|eight|8)\b)/i,
  new RegExp(
    `\\b(?:consider|examine|inspect|study)\\s+(?:the|this)\\s+${EXTERNAL_VISUAL_NOUNS}\\b(?!\\s+(?:of\\s+(?:speech|[a-z]\\s*=|[a-z]\\([a-z]\\)|the\\s+function)|types?|formats?|projection|keys?)\\b|\\s+[A-Z]\\b|\\s+[a-z]\\()`,
    'i'
  ),
  /\b(?:data\s+in|information\s+in|results\s+in)\s+the\s+(?:chart|graph|figure|diagram)\b/i,
  /\bsupported\s+by\s+(?:the\s+data\s+in\s+)?the\s+(?:graph|chart|figure|diagram)\b/i,
  new RegExp(
    `\\b(?:based\\s+on|according\\s+to|refer(?:ring)?\\s+to|look(?:ing)?\\s+at)\\s+(?:the\\s+data\\s+in\\s+)?(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?${EXTERNAL_VISUAL_NOUNS}\\b(?!\\s+of\\s+(?:speech|[a-z]\\s*=|[a-z]\\([a-z]\\)|the\\s+function)\\b)`,
    'i'
  ),
  new RegExp(
    `\\b(?:use|using)\\s+(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?${EXTERNAL_VISUAL_NOUNS}\\s+(?:to|above|below|shown)\\b`,
    'i'
  ),
  /\b(?:point|points|slope|value|values|trend|region|curve|line|interval|data)\s+on\s+the\s+(?:graph|chart|diagram|map|scatter\s*plot|histogram)\b(?!\s+of\s+(?:[a-z]\s*=|[a-z]\([a-z]\)|the\s+function)\b)/i,
  new RegExp(
    `\\b(?:the|this)\\s+(?:[a-z0-9-]+\\s+)?(?:graph|chart|diagram|figure|map|photograph|photo|cartoon|scatter\\s*plot|histogram)\\s+(?:shows|displays|depicts|illustrates|presents|summarizes|compares|tracks|plots|indicates|confirms|demonstrates|makes\\s+it\\s+clear)\\b(?!\\s+[a-z]\\s*:)`,
    'i'
  ),
];

const EXTERNAL_PASSAGE_PATTERNS = [
  /\b(?:Table|Excerpt|Source|Document|Passage)\s+\d+[a-z]?\b(?=\s+(?:shows|lists|summarizes|compares|below|above|in\s+section))/,
  /\b(?:[Bb]ased\s+on|[Aa]ccording\s+to|[Rr]efer(?:ring)?\s+to|[Ii]n|[Ff]rom|[Ss]ee)\s+(?:Source|Document|Excerpt|Table|Passage)\s+(?:[A-Z]|\d+[a-z]?)\b/,
  /\bin\s+lines?\s+\d+(?:\s*[-–]\s*\d+)?\b/i,
  /\bin\s+the\s+(?:first|second|third|fourth|fifth|final|last|opening|closing)\s+paragraph\b/i,
  /\b(?:main\s+idea|central\s+claim|primary\s+purpose|author'?s\s+purpose|narrator'?s\s+tone|tone)\s+(?:of|in)\s+the\s+(?:passage|excerpt|poem|article|text|speech|letter)\b/i,
  /\b(?:in|of|from|under|per)\s+(?:the|this)\s+(?:[a-z0-9-]+\s+){0,2}(?:passage|excerpt)\b(?!\s+(?:of|types?|formats?|forms?)\b)/i,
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

const HAS_NON_CANON_SPACE_RE = /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\r\v\f\t]|  /;
const BELOW_HINT_RE = /\bbelow\b/i;
const TABLE_NUM_HINT_RE = /\btable\s+\d/i;

/**
 * External visual AND passage/document reference detector (DET-06).
 * Returns { visual: string | null, passage: string | null } so items referencing both are checked on both.
 */
export function findExternalAssetReferences(textInput, { hasInlineTable = false } = {}) {
  const raw = String(textInput ?? '');
  if (!raw || !EXTERNAL_ANY_HINT_RE.test(raw)) {
    return { visual: null, passage: null };
  }

  let masked = raw;
  if (HAS_NON_CANON_SPACE_RE.test(masked)) {
    masked = masked.replace(UNICODE_HSPACE_RE, ' ');
  }
  if (masked.includes('\n\n')) {
    masked = masked.replace(/\n{2,}/g, '\n');
  }
  NON_EXTERNAL_REF_RE.lastIndex = 0;
  if (NON_EXTERNAL_REF_RE.test(masked)) {
    NON_EXTERNAL_REF_RE.lastIndex = 0;
    masked = masked.replace(NON_EXTERNAL_REF_RE, ' ');
  }
  if (BELOW_HINT_RE.test(masked)) {
    masked = masked.replace(
      /\b(?:as\s+)?(?:shown|displayed|presented|listed)\s+below(?:\s*:|\s+to\s+[^\n:]{1,120}:\s*\n)/gi,
      ' '
    );
  }
  if (TABLE_NUM_HINT_RE.test(masked)) {
    masked = masked.replace(/\b(?:at|to|for|reserved|seated\s+at)\s+Table\s+\d+\b/gi, ' ');
  }

  let visual = null;
  if (EXTERNAL_VISUAL_HINT_RE.test(masked)) {
    for (const re of EXTERNAL_VISUAL_PATTERNS) {
      const m = masked.match(re);
      if (m) {
        visual = m[0];
        break;
      }
    }
  }

  let passage = null;
  if (EXTERNAL_PASSAGE_HINT_RE.test(masked)) {
    for (const re of EXTERNAL_PASSAGE_PATTERNS) {
      const m = masked.match(re);
      if (m) {
        if (hasInlineTable && /\btable\b/i.test(m[0]) && !/\babove\b/i.test(m[0])) {
          continue;
        }
        passage = m[0];
        break;
      }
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

export const ALLOWED_HTML_ANGLE_TAGS = new Set([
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
  const withoutQuotedNotes = cleaned.includes('"') ? cleaned.replace(/"[^"\n]{0,160}"/g, ' ') : cleaned;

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

  // 2. Angle-bracket placeholders (<student_name>, <INSERT>, excluding HTML tags), strictly O(n)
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

  const todoMatch = withoutQuotedNotes.match(
    /\b(?:TODO|TBD|FIXME|todo|tbd|fixme)\s*:|\b(?:TBD|FIXME|TKTK)\b|(?<![a-zA-Z0-9_])TODO(?![a-zA-Z0-9_])|(?<!\b(?:Chapter|Part|Section|Super\s+Bowl|Volume|Act|Book|Title)\s+)\bXXX\b|\?\?\?/
  );
  if (todoMatch) return todoMatch[0];

  return null;
}

// Structural citation attribution for EdTech passages, excerpts, poems, studies, and primary sources (DET-04).
const UI_OR_NON_CITATION_IMMEDIATE_RE =
  /\b(?:click|tap|press|select|choose|tick|check|type|enter|open|named|titled|labeled|labelled|called|subject|displays?)(?:\s+on)?(?:\s+(?:the|a))?(?:\s+(?:button|tab|menu|field|option|document|report|guide|rule|page|link|box|checkbox))?(?:\s+(?:marked|named|titled))?(?:[ \t]{0,4}:)?$/i;

const SEE_CROSSREF_IMMEDIATE_RE =
  /(?:^|[.;:(\n]\s*|\bplease\s+)see(?:\s+(?:the|a))?(?:\s+(?:button|tab|menu|field|option|document|report|guide|rule|page|link|box|checkbox|appendix|manual|handbook))?(?:\s+(?:marked|named|titled))?(?:[ \t]{0,4}:)?$/i;

const SOURCE_NOUN_PATTERN =
  '(?:passage|excerpt|article|text|poem|speech|letter|story|narrative|account|document|source|summary|discharge(?:\\s+summary)?|(?:clinical|progress|case|visit|patient)\\s+note|(?<!\\b(?:class|field|margin|teacher\'?s?|student\'?s?|our|my|your|their|his|her)\\s+)note(?!\\s+that\\b)|chart(?!\\s+on\\s+the\\s+(?:classroom\\s+|lab\\s+)?wall\\b)|policy|contract|agreement|clause|ruling|court|opinion|statute|brief|memo|guideline|guidance|protocol|filing|record|documentation|specification|clinician|physician|doctor|nurse|attorney|counsel|regulator|auditor|analyst|paragraph|sentences?|stanzas?|verses?|lines?\\s+\\d+(?:\\s*[-–]\\s*\\d+)?|(?:first|second|third|fourth|fifth|last|final|opening|closing|next|previous|preceding|following)\\s+(?:line|sentence|paragraph|stanza|verse|section)|section(?:\\s+\\d+(?:\\.\\d+)*)?|table|study|experiment|report|author|narrator|speaker|writer|poet|historian|scientist|researcher|essay|editorial|diary|journal|memoir|transcript|chapter|introduction|conclusion)';

const INTERNAL_SOURCE_NOUN_RE =
  /\b(?:passage|excerpt|article|text|poem|speech|letter|story|narrative|account|document|source|summary|discharge|chart(?!\s+on\s+the\s+(?:classroom\s+|lab\s+)?wall\b)|policy|contract|agreement|clause|ruling|court|opinion|statute|brief|memo|guideline|guidance|protocol|filing|documentation|specification|clinician|physician|doctor|nurse|attorney|counsel|regulator|auditor|analyst|paragraph|lines?|section|table|study|experiment|report|author|narrator|speaker|historian|scientist|researcher|writer|poet|sentences?|stanzas?|verses?|caption|footnote|heading|introduction|conclusion|entr(?:y|ies)|records?|quote|columns?|rows?|timeline|transcript|diary|journal|memoir|essay|editorial|chapter)\b/i;

const META_ABSENCE_NO_CORE =
  'no(?:\\s+(?:such|other|further|additional|extra|more|new|direct|explicit|specific|clear|actual|real|valid|solid|strong|textual|supporting|relevant|exact|corresponding)){0,2}\\s+(?:mention|evidence|references?|description|account|discussion|summary|explanation|example|illustration|hint|clue|suggestion|assertion|information|details?|proof|reason|figure|number|value|rate|amount|count|total|limit|record|data|claim|quote|quotation|statement|word|words|phrase|phrases|line|lines|trace|sign|indication|support|basis|source)';

const PASSAGE_NOUN_RE = new RegExp(`\\b${SOURCE_NOUN_PATTERN}\\b`, 'i');
const PRE_QUOTE_PREP_RE = new RegExp(
  `(?:\\b(?:as\\s+per|per|under|in|from|according\\s+to|citing|quoting|as\\s+(?:stated|documented|noted|reported|recorded|specified)\\s+(?:in|by))(?:\\s+(?:the|this))?(?:\\s+[a-z0-9'’.-]+){0,4}\\s+${SOURCE_NOUN_PATTERN}\\b|\\bas\\s+(?:documented|stated|recorded|noted|specified)\\s*[:,]?)`,
  'i'
);
const NEGATED_QUOTE_LEAD_RE = new RegExp(
  `\\b(?:not|never|neither|nor|no|rather\\s+than|instead\\s+of|as\\s+opposed\\s+to|in\\s+contrast\\s+to|contrary\\s+to|unlike|in\\s+vain\\s+for|no\\s+reason\\s+to\\s+(?:expect|think|believe|assume|infer|conclude|choose|pick|select)|which\\s+(?:excludes?|omits?|lacks?)|excluding|omitting|rules?\\s+out|ruled\\s+out|ruling\\s+out|eliminates?|eliminated|eliminating|cross(?:es|ed|ing)?\\s+out|strik(?:e|es|ing)\\s+out|struck\\s+out|scratch(?:es|ed|ing)?\\s+out|drops?|dropped|dropping|skips?|skipped|skipping|contradicts?|contradicted|contradicting|refutes?|refuted|refuting|disproves?|disproved|disproving|rejects?|rejected|rejecting|dismisses?|dismissed|discards?|discarded|discarding|avoids?|avoided|avoiding|ignores?|ignored|ignoring|conflicts?\\s+with|disagrees?\\s+with|differs?\\s+from|is\\s+different\\s+from|nothing\\s+about|${META_ABSENCE_NO_CORE}\\s+(?:of|for|about|on|to)|not\\s+(?:a\\s+)?(?:source|evidence|support|basis)\\s+(?:for|of)|(?:do|should|must|can|will|would)\\s+not\\s+(?:pick|choose|select|use|accept|find|see)|(?:don't|don’t|shouldn't|shouldn’t|can't|can’t|won't|won’t|cannot|could\\s+not|couldn't|couldn’t|would\\s+not|wouldn't|wouldn’t)\\s+(?:pick|choose|select|use|accept|find|see)|(?:cannot|can't|can’t|could\\s+not|couldn't|couldn’t|would\\s+not|wouldn't|wouldn’t|should\\s+not|shouldn't|shouldn’t|must\\s+not|mustn't|mustn’t|will\\s+not|won't|won’t)\\s+(?:be|equal|match)|(?:isn't|isn’t|aren't|aren’t|wasn't|wasn’t|weren't|weren’t)(?:\\s+(?:equal\\s+to|the\\s+same\\s+as))?|(?:is|are|was|were)\\s+(?:never|not\\s+(?:equal\\s+to|the\\s+same\\s+as))|(?:does|do|did)\\s+not\\s+(?:equal|match|support)|(?:doesn't|doesn’t|don't|don’t|didn't|didn’t)\\s+(?:equal|match|support)|without(?:\\s+(?:saying|stating|mentioning|quoting|reporting|listing|giving|showing|claiming|citing|recording|containing|including))?)(?:\\s+(?:both|either|all|even|also|just|only))?(?:\\s+(?:the|a|an))?(?:\\s+(?:words?|phrases?|rates?|values?|figures?|numbers?|terms?|lines?|options?|choices?|answers?|claims?|quotes?|statements?))?$`,
  'i'
);
const NEGATION_WORD_RE = new RegExp(
  `\\b(?:not|never|neither|nor|nowhere|nothing|none\\s+of|in\\s+vain|at\\s+no\\s+point|in\\s+no\\s+place|no\\s+(?:point|place|part|line|sentence|section|paragraph|word|phrase)|${META_ABSENCE_NO_CORE}|doesn't|doesn’t|didn't|didn’t|don't|don’t|cannot|can't|can’t|won't|won’t|isn't|isn’t|wasn't|wasn’t|aren't|aren’t|weren't|weren’t|without|omits?|omitted|excludes?|excluded|lacks?|lacked|fails?\\s+to|failed\\s+to|refuses?\\s+to|hardly|scarcely)\\b`,
  'i'
);
const QUOTING_VERB_PATTERN =
  '(?:says?|said|states?|stated|reads?|writes?|wrote|quotes?|quoted|cites?|cited|mentions?|mentioned|specif(?:y|ies|ied)|notes?|noted|explains?|explained|argues?|argued|claims?|claimed|reports?|reported|observes?|observed|describes?|described|phras(?:e|es|ed)|calls?|called|establish(?:es|ed)?|confirms?|confirmed|puts?\\s+it|stipulates?|stipulated|requires?|required|provides?|provided|gives?|gave|lists?|listed|shows?|showed|records?|recorded|compares?|compared|contrasts?|contrasted|pairs?|paired|includes?|included|contains?|contained|uses?|tells?(?:\\s+(?:us|the\\s+reader|readers))?|told(?:\\s+(?:us|the\\s+reader|readers))?|indicates?|indicated|adds?|added|reveals?|revealed|demonstrates?|demonstrated|proves?|proved|points?\\s+out|pointed\\s+out|clarif(?:y|ies|ied)|makes?\\s+(?:it\\s+)?clear|made\\s+(?:it\\s+)?clear|asserts?|asserted|suggests?|suggested|maintains?|maintained|concludes?|concluded|finds?|found|identif(?:y|ies|ied)|presents?|presented|details?|detailed|documents?|documented|highlights?|highlighted|emphasizes?|emphasized|rules?|ruled|holds?|held|(?:ends?|ended|closes?|closed|opens?|opened|begins?|began)\\s+with(?:\\s+(?:a|an|the)\\s+[a-z\'’-]+){0,2}(?:\\s+of)?)';

const EXTERNAL_SPEECH_VERB_PATTERN =
  '(?:says?|said|states?|stated|reads?|writes?|wrote|gives?|gave|claims?|claimed|lists?|listed|quotes?|quoted|cites?|cited|mentions?|mentioned|asks?|asked|answers?|answered|responds?|responded|replies?|replied|offers?|offered|proposes?|proposed|suggests?|suggested|asserts?|asserted|prints?|printed|displays?|displayed|presents?|presented|shows?|showed|records?|recorded|logs?|logged|enters?|entered|marks?|marked|labels?|labeled|plots?|plotted|votes?(?:\\s+for)?|voted(?:\\s+for)?|picks?|picked|chooses?|chose|selects?|selected|guesses?|guessed|substitutes?|substituted|misreads?|misread|misquotes?|misquoted|misstates?|misstated|confuses?|confused|calculates?|calculated|computes?|computed|gets?|got|rounds?|rounded|doubles?|doubled|adds?|added|subtracts?|subtracted|replaces?|changes?|alters?|puts?)';

const EXTERNAL_ARTIFACT_NOUN_RE =
  /\b(?:board|whiteboard|chalkboard|blackboard|(?:class|field|margin|teacher'?s?|student'?s?|our|my|your|their|his|her)\s+notes?|notes|notebook|workbook|worksheet|textbook|booklet|manual|guide|handbook|handout|packet|binder|folder|sheet|syllabus|glossary|dictionary|almanac|ledger|logbook|catalog(?:ue)?|brochure|flyer|pamphlet|quiz|exam|test|rubric|homework|draft|margin|slides?|poster|screen|projector|response|reply|answer\s+key|classmate|student|learner|option|choice|distractor|partner|teacher|peer|groupmate|teammate)\b/i;

const NEGATION_BEFORE_QUOTING_VERB_RE = new RegExp(
  `(?:\\b(?:not|never|neither|nor|doesn't|doesn’t|didn't|didn’t|don't|don’t|cannot|can't|can’t|won't|won’t|without|fails?\\s+to|failed\\s+to|refuses?\\s+to|hardly|scarcely)\\b(?:\\s+[a-z'’]+){0,3}\\s+(?:${QUOTING_VERB_PATTERN}|impl(?:y|ies|ied)|support(?:s|ed)?|refer(?:s|red)?\\s+to|offer(?:s|ed)?|suppl(?:y|ies|ied)|featur(?:e|es|ed)|nam(?:e|es|ed))\\b|\\b(?:nowhere|nothing\\s+(?:in|about|from)|none\\s+of|in\\s+vain\\s+for|at\\s+no\\s+point|in\\s+no\\s+place|no\\s+(?:part|line|sentence|section|paragraph|word|phrase|detail)\\s+(?:of|in)|${META_ABSENCE_NO_CORE}|omits?|omitted|excludes?|excluded|lacks?|lacked|is\\s+not\\s+(?:a\\s+)?(?:source|evidence|support|basis))\\b)`,
  'i'
);

const QUOTING_CONNECTOR_END_RE = new RegExp(
  `(?:\\b(?:${QUOTING_VERB_PATTERN}|(?:includes?|contains?|uses?)\\s+the\\s+(?:line|phrase|word|clause|wording|sentence|words))(?:\\s+that|\\s+both|\\s+(?:a|an|the)\\s+[a-z]{2,20}\\s+of)?(?:[ \\t]{0,4}[,:])?|\\b${SOURCE_NOUN_PATTERN}(?:'s|’s)(?:\\s+(?:own|exact|actual|stated|reported|original|direct))?(?:\\s+(?:reference\\s+to|mention\\s+of|statement\\s+(?:of|that)|claim\\s+(?:of|that)|count\\s+of|figure\\s+of|total\\s+of|description\\s+of|use\\s+of|wording|words|phrase|line|quote|quotation|figure|number|count|total|value))?|\\b(?:lines?|section|paragraph)\\s+\\d+(?:[-–]\\d+)?(?:[ \\t]{0,4}[,:])?(?:\\s+the\\s+(?:word|phrase|line|sentence|expression))?|:)$`,
  'i'
);

const PASSAGE_VERB_CLAUSE_RE = new RegExp(
  `\\b${SOURCE_NOUN_PATTERN}\\b(?:[,\\s]+[a-z0-9'’.-]+){0,6}?[,\\s]+${QUOTING_VERB_PATTERN}\\b`,
  'i'
);

const PASSAGE_VERB_THAT_CLAUSE_RE = new RegExp(
  `\\b${SOURCE_NOUN_PATTERN}\\b(?:[,\\s]+[a-z0-9'’.-]+){0,6}?[,\\s]+${QUOTING_VERB_PATTERN}\\s+that\\b`,
  'i'
);

const ANAPHORIC_IT_VERB_RE = new RegExp(
  `\\bit\\b(?:[,\\s]+[a-z'’-]+){0,5}[,\\s]+${QUOTING_VERB_PATTERN}\\b`,
  'i'
);

const ALT_SUBJECT_CLAUSE_RE = new RegExp(
  `(?:\\b(?:(?:(?:incorrect|wrong|other|remaining|distractor)\\s+)?(?:options?|choices?|distractors?|answers?|answer\\s+keys?|keys?|questions?|prompts?|stems?|rubrics?)(?:\\s+[A-D1-9](?:\\s*(?:,|and|or)\\s*[A-D1-9]){0,4})?\\s+(?:(?:incorrectly|mistakenly|wrongly|falsely)\\s+)?(?:${EXTERNAL_SPEECH_VERB_PATTERN}|has|had|uses?|used|shows?|showed|reports?|reported)|(?:students?|learners?|readers?|respondents?|examinees?)\\s+(?:(?:incorrectly|mistakenly|wrongly|falsely)\\s+)?(?:${EXTERNAL_SPEECH_VERB_PATTERN})|(?:incorrectly|mistakenly|wrongly|falsely)\\s+(?:${EXTERNAL_SPEECH_VERB_PATTERN}))\\b|(?<![A-Za-z0-9])[A-D]\\s+(?:(?:incorrectly|mistakenly|wrongly|falsely)\\s+)?(?:${EXTERNAL_SPEECH_VERB_PATTERN}|has|had|uses?|used|shows?|showed|reports?|reported)\\b)`,
  'i'
);

const GENERAL_EXTERNAL_SPEAKER_RE = new RegExp(
  `^((?:(?:the|a|an|this|that|another|other|each|every|some|one|two|both|incorrect|wrong|remaining|first|second|third|fourth|[a-z]+'s|[a-z]+’s)\\s+)?(?:[a-z'’-]+\\s+){0,5}[a-z'’-]+)\\s+(?:(?:incorrectly|mistakenly|wrongly|falsely|actually|simply|just)\\s+)?(?:${EXTERNAL_SPEECH_VERB_PATTERN})\\b(?!\\s+(?:is|was|are|were|be|been|being|will|would|should|could|must|can|may|might|has|have|had|does|do|did|equals?|matches?|contradicts?|appears?|occurs?|remains?|stays?)\\b)`,
  'i'
);

const NON_EXTERNAL_SUBJ_START_RE =
  /^(?:in|on|at|for|by|with|from|to|of|as|during|after|before|under|over|between|among|through|across|into|onto|since|until|without|also|then|later|still|even|only|just|instead|further|moreover|explicitly|clearly|specifically|directly|simply|actually|never|not|always|often|sometimes|usually|originally|initially|finally|previously|next|here|there|we|it|they|he|she|which|that|who|where|when|does|do|did|is|are|was|were|has|have|had|will|would|could|should|can|may|might|must)\b/i;

const ALT_SUBJECT_IMMEDIATE_RE =
  /(?:\b(?:(?:incorrect|wrong|other|remaining|distractor)\s+(?:options?|choices?|distractors?|answers?)|(?:options?|choices?|distractors?)(?:\s+[A-D1-9])?|answers?\s+[A-D1-9]|answer\s+keys?|mistakes?|errors?|misconceptions?)(?:(?:'s|’s)|\s+(?:is|was|are|were|equals?|represents?|corresponds?\s+to|means?|simply|just|actually)|\s*[,:(])|\b(?:wording|words|phrase|line|count|number|figure|value|total|answer|text|claim|statement|quote|detail)\s+(?:in|of|from)\s+(?:the\s+)?(?:options?|choices?|distractors?|worksheet|textbook|manual|handbook|workbook)(?:\s+[A-D1-9])?\s*,|\b(?:so|therefore|thus|hence)\s+the\s+(?:correct\s+)?answer\s+(?:is|was|must\s+be|should\s+be)|(?<![A-Za-z0-9])[A-D](?:'s|’s|\s+(?:is|was|equals?)))$/i;

const EXTERNAL_SUBSTITUTION_TARGET_RE =
  /\b(?:options?|choices?|distractors?|students?|learners?)(?:\s+[A-D1-9])?\s+(?:(?:incorrectly|mistakenly|wrongly|falsely)\s+)?(?:replaces?|replaced|changes?|changed|alters?|altered|turns?|turned|converts?|converted|swaps?|swapped|distorts?|distorted|rewrites?|rewrote|modifies?|modified)\b[^.!?\n]*__Q__[^.!?\n]*\b(?:with|to|into|for)\s*$/i;

const AFFIRMATIVE_CHOICE_QUOTES_PASSAGE_RE = new RegExp(
  `\\b(?:options?|choices?|answers?)(?:\\s+[A-D1-9])?\\s+(?:(?:correctly|accurately|faithfully|directly|verbatim|literally|properly|exactly)\\s+)?(?:quotes?|quoted|cites?|cited|copies?|copied|repeats?|repeated|reproduces?|reproduced|echoes?|echoed)\\s+(?:from\\s+)?(?:the\\s+)?${SOURCE_NOUN_PATTERN}\\b`,
  'i'
);

const EXTERNAL_REL_WHICH_CLAUSE_RE = new RegExp(
  `\\b(?:options?|choices?|distractors?|answers?\\s+[A-D1-9]|board|whiteboard|chalkboard|notes?|notebook|workbook|worksheet|textbook|booklet|manual|guide|handbook|handout|quiz|exam|test|rubric|homework|response|reply|answer\\s+key|classmate|student|learner)(?:\\s+[A-D1-9])?,\\s*which\\s+(?:(?:incorrectly|mistakenly|wrongly|falsely|instead|actually|simply|just)\\s+)?(?:${EXTERNAL_SPEECH_VERB_PATTERN}|has|had|uses?|used|shows?|showed|reports?|reported)\\b`,
  'i'
);

function isAltSubjectOwningQuote(activeClause, sentBefore = '') {
  // Choice C replaces the passage's "X" with "Y" / changes "X" in the passage to "Y": Quote 2 ("Y") is the external replacement
  if (EXTERNAL_SUBSTITUTION_TARGET_RE.test(sentBefore)) {
    return true;
  }

  // Choice B correctly quotes the passage as "X": affirmative citation of the passage
  if (AFFIRMATIVE_CHOICE_QUOTES_PASSAGE_RE.test(activeClause) && !FALSE_CLAIM_WRAPPER_RE.test(activeClause)) {
    return false;
  }

  const embeddedCheck = (matchIdx) => {
    const beforeMatch = activeClause.slice(0, matchIdx);
    // If an affirmative passage reporting verb opened a subordinate clause with no prior quote
    // (e.g. "The passage says the answer key gives '35 kits'", "The passage states that a student wrote '38 cans'"),
    // the passage still owns the reported citation.
    return !beforeMatch.includes('__Q__') && PASSAGE_VERB_CLAUSE_RE.test(beforeMatch);
  };

  // Unbroken "The passage states that ..." complement clause with no comma/semicolon break
  // (e.g. "The passage states that one student wrote '27 liters' but another wrote '37 liters'").
  if (sentBefore && !/[,;\u2014]/.test(sentBefore) && PASSAGE_VERB_THAT_CLAUSE_RE.test(sentBefore)) {
    return false;
  }

  const m = ALT_SUBJECT_CLAUSE_RE.exec(activeClause);
  if (m) {
    const afterMatch = activeClause.slice(m.index + m[0].length);
    if (!PASSAGE_NOUN_RE.test(afterMatch) && !embeddedCheck(m.index)) {
      return true;
    }
  }

  // External artifact prepositional opener ("In the lab manual, the table says ...", "On the whiteboard, the table shows ...")
  const extPrepFrame = /^(?:in|on|from|according\s+to|per)\s+([^,;\n]{1,56}),/i.exec(sentBefore);
  if (extPrepFrame && EXTERNAL_ARTIFACT_NOUN_RE.test(extPrepFrame[1]) && !/\b(?:passage|excerpt|article|story|poem|narrative|speech|letter)\b/i.test(extPrepFrame[1])) {
    return true;
  }

  // Non-restrictive relative clause attached to an external choice/artifact ("unlike choice C, which says ...",
  // "option B, which gives ..."), ONLY while still inside that relative clause (no subsequent __Q__ or passage verb).
  if (sentBefore) {
    const relWin = sentBefore.slice(-96);
    const relM = EXTERNAL_REL_WHICH_CLAUSE_RE.exec(relWin);
    if (relM) {
      const afterRel = relWin.slice(relM.index + relM[0].length);
      if (!afterRel.includes('__Q__') && !PASSAGE_NOUN_RE.test(afterRel)) {
        return true;
      }
    }
  }

  // General external speaker in a follow-up clause (", and the worksheet says ...", ", whereas the worksheet shows ...",
  // ", while the graph on the worksheet shows ...", ", although the handbook's table lists ...")
  // Never override an active clause that opened with an affirmative passage reporting verb or passage prepositional
  // frame and has no prior quote (e.g. "The passage says the answer key gives '35 kits'",
  // "According to the last sentence, the group recorded 'six new shoots'").
  if (PASSAGE_VERB_THAT_CLAUSE_RE.test(activeClause)) return false;
  const pvMatch = !activeClause.includes('__Q__') ? PASSAGE_VERB_CLAUSE_RE.exec(activeClause) : null;
  if (pvMatch && !EXTERNAL_ARTIFACT_NOUN_RE.test(activeClause.slice(0, pvMatch.index + pvMatch[0].length))) {
    return false;
  }
  if (
    sentBefore &&
    !sentBefore.includes('__Q__') &&
    PRE_QUOTE_PREP_RE.test(sentBefore) &&
    !EXTERNAL_ARTIFACT_NOUN_RE.test(sentBefore)
  ) {
    return false;
  }

  const tailRaw = activeClause.includes('__Q__')
    ? activeClause.slice(activeClause.lastIndexOf('__Q__') + 5).trim()
    : activeClause;
  const tailClause = tailRaw.replace(/^[,;:\s]*(?:and|or|but|while|whereas|although|though|yet|so)\b\s*/i, '').trim();
  if (EXTERNAL_ARTIFACT_NOUN_RE.test(tailClause) && /\b(?:is|was|are|were|equals?)\s*$/i.test(tailClause)) {
    return true;
  }
  const gm = GENERAL_EXTERNAL_SPEAKER_RE.exec(tailClause);
  if (gm) {
    const subj = gm[1].trim();
    const afterMatch = tailClause.slice(gm[0].length);
    const subjIsBareDeterminer = /^(?:the|a|an|this|that|these|those|each|every|some|any|no|my|our|your|their|his|her|its)$/i.test(
      subj
    );
    const subjIsInternalOnly = INTERNAL_SOURCE_NOUN_RE.test(subj) && !EXTERNAL_ARTIFACT_NOUN_RE.test(subj);
    if (
      !subjIsBareDeterminer &&
      !subjIsInternalOnly &&
      !NON_EXTERNAL_SUBJ_START_RE.test(subj) &&
      !PASSAGE_NOUN_RE.test(afterMatch)
    ) {
      return true;
    }
  }

  return false;
}

const NEGATED_STATED_TARGET_PATTERN =
  'the\\s+(?:(?:correct|right|stated|actual|true|reported|given|recorded|measured|exact|passage(?:\'s|’s)?|final|total|same|listed)\\s+){0,2}(?:answer|value|number|figure|total|count|amount|rate|result|limit|reading|sum|difference|percentage|score|quantity|measure|measurement)';

const REJECT_PREDICATE_PATTERN =
  `(?:incorrect|wrong|false|mistaken|unsupported|inaccurate|invalid|impossible|ruled\\s+out|eliminated|excluded|crossed\\s+out|struck\\s+out|dropped|discarded|rejected|(?:an?\\s+)?(?:overestimate|underestimate|overcount|undercount|distractor|misconception|misread|misreading|misinterpretation|misquote|misstatement|mistake|error|wrong\\s+answer|incorrect\\s+(?:answer|choice|option))|(?:(?:\\d+(?:\\.\\d+)?|[a-z]+)\\s+){0,2}too\\s+(?:high|low|many|few|large|small|much|little|big)|(?:off|higher|lower|more|less|greater|smaller)\\s+(?:by|than)|not\\s+(?:correct|right|true|supported|stated|mentioned|given|accurate|valid|${NEGATED_STATED_TARGET_PATTERN}|in\\s+the\\s+(?:passage|text|excerpt|table|article|source)))`;

const POST_QUOTE_REJECTION_RE = new RegExp(
  `^\\s*(?:(?:in|from|of|for|on)\\s+(?:the\\s+)?(?:options?|choices?|distractors?|answers?|worksheet|textbook|manual|handbook|board|notes)(?:\\s+[A-D1-9])?\\s+)?(?:(?:(?:and|or|nor)\\s+[“"‘'«][^”"’'»\\n]{1,60}[”"’'»]\\s+)?(?:(?:(?:is|are|was|were)|(?:would|could|should|will|may|might|must)\\s+be)(?:\\s+(?:both|all|also|clearly|simply|plainly|actually|completely|obviously|still|equally))?\\s+${REJECT_PREDICATE_PATTERN}|(?:isn't|isn’t|aren't|aren’t|wasn't|wasn’t|weren't|weren’t)(?:\\s+(?:both|all|even))?\\s+(?:correct|right|true|supported|stated|mentioned|given|accurate|valid|${NEGATED_STATED_TARGET_PATTERN}|in\\s+the\\s+(?:passage|text|excerpt|table|article|source))|(?:cannot|can't|can’t|could\\s+not|couldn't|couldn’t|would\\s+not|wouldn't|wouldn’t)\\s+be\\s+(?:correct|right|true|supported|${NEGATED_STATED_TARGET_PATTERN})|(?:can|may|must|should)\\s+be\\s+(?:eliminated|ruled\\s+out|excluded|crossed\\s+out|struck\\s+out|dropped|discarded|rejected)|(?:does|do|did)\\s+not\\s+(?:match|appear|reflect|fit|agree)|(?:doesn't|doesn’t|don't|don’t|didn't|didn’t)\\s+(?:match|appear|reflect|fit|agree)|(?:(?:would|could|should|will|may|might|must|does|do|did)\\s+)?(?:overstates?|overstated|understates?|understated|overestimates?|overestimated|underestimates?|underestimated|contradicts?|contradicted|conflicts?\\s+with|conflicted\\s+with|exceeds?|exceeded|falls?\\s+short|fell\\s+short)\\b))\\b`,
  'i'
);

const POST_QUOTE_PREDICATE_REJECT_RE = new RegExp(
  `^\\s*(?:(?:and|or)\\s+[“"‘'«][^”"’'»\\n]{1,60}[”"’'»]\\s+)?${REJECT_PREDICATE_PATTERN}\\b`,
  'i'
);
const PRE_QUOTE_RESULTATIVE_RE =
  /\b(?:making|makes|made|leaving|leaves|left|rendering|renders|rendered)(?:\s+(?:both|either|all))?\s*$/i;

const POST_QUOTE_SOURCE_LOC_RE = new RegExp(
  `(?:\\b(?:as\\s+per|according\\s+to|per|from|in|of|by)\\s+(?:(?:the|this|that|its)\\s+)?(?:[a-z0-9'’.-]+\\s+){0,6}${SOURCE_NOUN_PATTERN}\\b|\\([^)\\n]{0,60}\\b${SOURCE_NOUN_PATTERN}\\b[^)\\n]{0,40}\\))`,
  'i'
);

const PRIMARY_PASSAGE_NOUN_PATTERN =
  '(?:passage|text|excerpt|article|story|poem|speech|letter|narrative|account|document|source|author|narrator|speaker|writer|poet|essay|editorial|diary|journal|memoir|transcript|sentences?|paragraph|stanzas?|verses?)';

const PRIMARY_PASSAGE_POST_LOC_RE = new RegExp(
  `(?:\\b(?:as\\s+per|according\\s+to|per|from|in|of|by)\\s+(?:(?:the|this|that|its)\\s+)?(?:[a-z0-9'’.-]+\\s+){0,6}${PRIMARY_PASSAGE_NOUN_PATTERN}\\b|\\b(?:matches?|matched|echoes?|echoed|repeats?|repeated|copies?|copied|mirrors?|mirrored|reproduces?|reproduced|quotes?|quoted|cites?|cited|reflects?|reflected)\\s+(?:(?:the|this|that|what\\s+the)\\s+)?(?:[a-z0-9'’.-]+\\s+){0,3}${PRIMARY_PASSAGE_NOUN_PATTERN}\\b)`,
  'i'
);

const PRIMARY_PASSAGE_VERB_RE = new RegExp(
  `\\b${PRIMARY_PASSAGE_NOUN_PATTERN}\\b(?:[,\\s]+[a-z0-9'’.-]+){0,6}?[,\\s]+${QUOTING_VERB_PATTERN}\\b`,
  'i'
);

const POST_QUOTE_NEG_OR_CONFLICT_RE =
  /\b(?:not|cannot|never|no|none|nothing|neither|nor|nowhere|n't|n’t|absent|missing|omitted|excluded|without|contradicts?|conflicts?|differs?|disagrees?|instead\s+of|rather\s+than|in\s+favou?r\s+of|unlike|opposes?|misread(?:ing)?|misinterpret(?:ation|ing)?|misquote|misstatement|distortion|fabrication|incorrect|wrong|false|unsupported|mistake|error|distractor|misconception|overestimate|underestimate)\b/i;

const DOUBLE_NEGATION_AFFIRM_RE =
  /\b(?:no\s+(?:reason|cause|grounds|basis)\s+to\s+(?:doubt|question|deny|dispute|reject)|no\s+doubt|cannot\s+(?:doubt|deny|dispute)|can't\s+(?:doubt|deny|dispute)|can’t\s+(?:doubt|deny|dispute)|impossible\s+to\s+(?:doubt|deny)|hard\s+to\s+(?:doubt|deny)|not\s+(?:untrue|false|wrong|inaccurate|incorrect|mistaken|doubtful))\b/gi;

const EPISTEMIC_DENIAL_WRAPPER_RE =
  /(?:\b(?:it|that)\s+(?:is|would\s+be|was|could\s+be)\s+(?:(?:completely|entirely|simply|plainly)\s+)?(?:not\s+(?:accurate|true|correct|right|valid|supported|fair|exact|faithful|the\s+case)|untrue|inaccurate|incorrect|wrong|false|misleading|mistaken|unfounded|unsupported|an?\s+(?:error|mistake|misreading|misinterpretation|misstatement|distortion|fabrication))\s+(?:to\s+(?:say|claim|state|conclude|suggest|argue|assume|assert|infer|believe|think|read|maintain|hold)\b|that\b)|\b(?:we|one|you|readers?|students?|a\s+reader|a\s+student)\s+(?:cannot|can't|can’t|could\s+not|couldn't|couldn’t|should\s+not|shouldn't|shouldn’t|must\s+not|mustn't|mustn’t|do\s+not|don't|don’t|would\s+not|wouldn't|wouldn’t)\s+(?:[a-z'’-]+\s+){0,2}(?:say|claim|state|conclude|infer|deduce|assume|suggest|argue|read|tell|prove|show|maintain|assert|hold|verify|confirm)\b(?:\s+(?:from|in|based\s+on|using|by)\s+(?:(?:the|this)\s+)?(?:[a-z'’-]+\s+){0,3})?\s*that\b|\b(?:we|one|you|readers?|students?|options?|choices?|distractors?|[A-D])\s+(?:would\s+be|is|are|was|were|could\s+be)\s+(?:(?:completely|entirely|simply|plainly)\s+)?(?:mistaken|wrong|incorrect|inaccurate|misled|unjustified|unfounded)\s+(?:if\s+(?:we|one|you|they|it)\s+(?:said|claimed|stated|concluded|assumed|thought|believed|read|suggested|inferred)|to\s+(?:say|claim|state|conclude|assume|think|believe|read|suggest|infer|assert|argue))\b|\bmakes?\s+(?:the\s+|a\s+)?(?:false|wrong|incorrect|mistaken|inaccurate|unsupported|unfounded|misleading)\s+(?:claim|statement|assertion|assumption|suggestion)\s+that\b|\b(?:reject|rejects|rejecting|dismiss|dismisses|dismissing|rule\s+out|rules\s+out|ruling\s+out|refute|refutes|disprove|disproves)\s+(?:the\s+)?(?:claim|assertion|statement|idea|suggestion|assumption)(?:\s+(?:in|from|of)\s+(?:the\s+)?(?:[a-z0-9'’-]+\s+){0,3})?\s*that\b|\bdo\s+not\s+(?:assume|conclude|think|believe|say|claim|infer)\s+that\b|\bno\s+(?:basis|reason|evidence|support|grounds)\s+(?:to|for)\s+(?:say|saying|claim|claiming|state|stating|conclude|concluding|infer|inferring|assume|assuming|believe|believing|think|thinking)\s+that\b)/i;

const GERUND_EPISTEMIC_LEAD_RE =
  /^(?:saying|claiming|stating|assuming|concluding|suggesting|arguing|thinking|believing|asserting|writing|reading|the\s+(?:claim|statement|assertion|idea|suggestion))\s+that\b/i;

const POST_QUOTE_EPISTEMIC_DENIAL_RE =
  /^\s*(?:is|was|would\s+be|could\s+be)\s+(?:(?:completely|entirely|simply|plainly)\s+)?(?:not\s+(?:accurate|true|correct|right|valid|supported|fair|exact)|untrue|inaccurate|incorrect|wrong|false|misleading|mistaken|unfounded|unsupported|an?\s+(?:error|mistake|misreading|misinterpretation|misstatement|distortion))\b/i;

const FALSE_CLAIM_WRAPPER_RE =
  /(?:\b(?:wrongly|incorrectly|mistakenly|falsely|erroneously|inaccurately)\s+(?:says?|said|states?|stated|claims?|claimed|asserts?|asserted|suggests?|suggested|argues?|argued|implies?|implied|reports?|reported|quotes?|quoted|cites?|cited|reads?|thinks?|thought|believes?|believed|assumes?|assumed|concludes?|concluded|infers?|inferred)\b|\b(?:misreads?|misread|misquotes?|misquoted|misstates?|misstated|misinterprets?|misinterpreted|distorts?|distorted|fabricates?|fabricated|invents?|invented)\b)/i;

const POST_QUOTE_BOUNDARY_RE = /(?<!\d)[.!?](?!\d)|[;,\u2014\n"“‘«]|\b(?:but|whereas|while|although|though|however)\b/i;

const CONCESSIVE_IT_PASSAGE_RE = new RegExp(
  `(?:\\bit\\b(?:\\s+[a-z'’-]+){0,3}\\s+(?:appears?|occurs?|is|was|comes?|came|stands?|matches?|belongs?|sits?|remains?)\\b[^.!?\\n"“‘«]{0,48}${PRIMARY_PASSAGE_POST_LOC_RE.source}|${PRIMARY_PASSAGE_VERB_RE.source}[^.!?\\n"“‘«]{0,24}\\bit\\b)`,
  'i'
);

function inspectPostQuotePassageAttribution(after) {
  const rawAfter = String(after ?? '');
  const startedWithComma = /^[ \t]*,/.test(rawAfter);
  const s = rawAfter.replace(/^[ \t,\u2014\u2013-]+/, '');
  if (!s) return { matched: false, primary: false };
  // Take only the immediate clause after the quote (before sentence end, next comma/semicolon, opening quote, or contrastive conjunction)
  const bMatch = POST_QUOTE_BOUNDARY_RE.exec(s);
  const firstClause = (bMatch ? s.slice(0, bMatch.index) : s).trim();
  const stoppedAtNextQuote = Boolean(bMatch && /^["“‘«]$/.test(bMatch[0]));
  if (firstClause && firstClause.length <= 96 && !POST_QUOTE_NEG_OR_CONFLICT_RE.test(firstClause)) {
    // ", with the wording in the passage, 'X'" introduces the second target of a Compare X, with Y pair
    if (startedWithComma && /^with\b/i.test(firstClause)) {
      return { matched: false, primary: false };
    }
    // Concessive main clause immediately after comma: "Even though choice B contains 'X', the passage contains it too."
    if (startedWithComma && !stoppedAtNextQuote && CONCESSIVE_IT_PASSAGE_RE.test(firstClause)) {
      return { matched: true, primary: true };
    }
    const citesPrimaryVerb =
      !stoppedAtNextQuote &&
      !(startedWithComma && !/^(?:which|as|what)\b/i.test(firstClause)) &&
      PRIMARY_PASSAGE_VERB_RE.test(firstClause);
    const citesPrimaryPassage = PRIMARY_PASSAGE_POST_LOC_RE.test(firstClause) || citesPrimaryVerb;
    if (!(EXTERNAL_ARTIFACT_NOUN_RE.test(firstClause) && !citesPrimaryPassage)) {
      if (!(stoppedAtNextQuote && QUOTING_CONNECTOR_END_RE.test(firstClause))) {
        if (POST_QUOTE_SOURCE_LOC_RE.test(firstClause) || citesPrimaryPassage) {
          return { matched: true, primary: citesPrimaryPassage };
        }
      }
    }
  }
  // Concessive / follow-up main clause with anaphoric "it" referring back to this quote
  // (e.g. "Although 'X' is part of choice C, it also appears in the passage.", "'X' is in option C, yet the passage also uses it.")
  if (bMatch && !stoppedAtNextQuote && !/^(?:[.!?\n])$/.test(bMatch[0])) {
    const restBeforeEnd = s.slice(bMatch.index + bMatch[0].length).split(/(?<!\d)[.!?](?!\d)|\n/)[0];
    if (restBeforeEnd && !/["“‘«]/.test(restBeforeEnd)) {
      const followClause = restBeforeEnd.replace(/^[ \t,;\u2014\u2013-]+/, '').trim();
      if (
        followClause.length <= 96 &&
        !POST_QUOTE_NEG_OR_CONFLICT_RE.test(followClause) &&
        CONCESSIVE_IT_PASSAGE_RE.test(followClause)
      ) {
        return { matched: true, primary: true };
      }
    }
  }
  return { matched: false, primary: false };
}

function hasPostQuotePassageAttribution(after) {
  return inspectPostQuotePassageAttribution(after).matched;
}

const POST_QUOTE_EXT_CONTRAST_RE =
  /\b(?:unlike|not|never|instead|rather|contrast|contrary|opposed|rules?\s+out|ruled\s+out|ruling\s+out|eliminat(?:e|es|ed|ing)|contradicts?|conflicts?|differs?|disagrees?|opposes?|refutes?|rejects?|disproves?|whereas|while|vs\.?|versus|over|than)\b/i;

const POST_QUOTE_EXT_OWNER_NOUN_RE =
  /\b(?:options?|choices?|distractors?|answer\s+key|worksheet|textbook|manual|handbook|workbook|rubric|quiz|exam|test|student|learner|classmate)\b/i;

function hasPostQuoteExternalAttribution(after, activeClause = '', sentBefore = '') {
  if (!/;\s*$/.test(String(sentBefore ?? '')) && PASSAGE_VERB_CLAUSE_RE.test(activeClause)) return false;
  const rawAfter = String(after ?? '');
  const startedWithComma = /^[ \t]*,/.test(rawAfter);
  const s = rawAfter.replace(/^[ \t,\u2014\u2013-]+/, '');
  if (!s) return false;
  const bMatch = POST_QUOTE_BOUNDARY_RE.exec(s);
  const firstClause = (bMatch ? s.slice(0, bMatch.index) : s).trim();
  if (!firstClause || firstClause.length > 96) return false;
  if (POST_QUOTE_EXT_CONTRAST_RE.test(firstClause)) return false;
  if (startedWithComma && /^(?:in|on|from|of|by)\b/i.test(firstClause)) return false;
  if (!POST_QUOTE_EXT_OWNER_NOUN_RE.test(firstClause)) return false;
  return /^(?:in|from|of|on|for|by|under|per|according\s+to|is|was|are|were|comes?|came|appears?|occurs?|belongs?|sits?)\b/i.test(
    firstClause
  );
}

const META_ABSENCE_NO_RE =
  /\bno(?:\s+(?:such|other|further|additional|extra|more|new|direct|explicit|specific|clear|actual|real|valid|solid|strong|textual|supporting|relevant|exact|corresponding)){0,2}\s+(?:mention|evidence|references?|description|account|discussion|summary|explanation|example|illustration|hint|clue|suggestion|assertion|information|details?|proof|reason|figure|number|value|rate|amount|count|total|limit|record|data|claim|quote|quotation|statement|word|words|phrase|phrases|line|lines|support|basis|source)\b/i;

function isReportedFactualNo(sentBefore) {
  const fullClean = String(sentBefore ?? '').replace(AFFIRMATIVE_NOT_ONLY_RE, ' ').trim();
  const epistemicClause = fullClean.split(/[;\u2014]|\b(?:but|whereas|while|however|because|since|instead(?!\s+of\b))\b/i).pop() || '';
  if (EPISTEMIC_DENIAL_WRAPPER_RE.test(epistemicClause)) return false;
  const outerLead = PASSAGE_VERB_CLAUSE_RE.exec(fullClean) || PRE_QUOTE_PREP_RE.exec(fullClean);
  if (!outerLead) return false;
  // Outer lead itself must not be negated ("The passage does not say ...")
  const beforeOuter = fullClean.slice(0, outerLead.index);
  if (/\b(?:not|never|no|n't|n’t|neither|nor)\s*$/i.test(beforeOuter) || /\b(?:not|never|n't|n’t)\b/i.test(outerLead[0])) {
    return false;
  }
  const inner = fullClean.slice(outerLead.index + outerLead[0].length).replace(/^[,:\s]+/, '').trim();
  if (!inner || META_ABSENCE_NO_RE.test(inner)) return false;
  // Direct reporting verb or "According to / Per the passage" + factual "no" ("The passage reports no 'broken railings'",
  // "According to the passage, no 'broken railings' were found"), excluding text-containment/giving verbs.
  if (/^no(?:\s+(?:other|further|additional|more|new|extra))?\s*$/i.test(inner)) {
    if (/^\s*(?:according\s+to|as\s+per|per)\b/i.test(outerLead[0])) {
      return true;
    }
    return (
      PASSAGE_VERB_CLAUSE_RE.test(outerLead[0]) &&
      !/\b(?:contains?|contained|includes?|included|has|have|had|gives?|gave|makes?|made|offers?|offered|lists?|listed|provides?|provided|supplies?|supplied|features?|featured)\s*$/i.test(
        outerLead[0]
      )
    );
  }
  // Reported factual non-existence inside an affirmative passage report (open-class factual verb + "no"):
  // "says there were no 'X'", "According to the passage, the group noticed no 'X'",
  // "The author notes that the inspection revealed no 'X'", "states that no 'X' were recorded"
  if (
    /\bthere\s+(?:was|were|is|are)\s+no(?:\s+(?:other|further|additional|more|new|extra))?(?:\s+(?:sign|trace|indication)\s+of)?\s*$/i.test(
      inner
    ) ||
    /\bthat\s+no(?:\s+(?:other|further|additional|more|new|extra))?\s*$/i.test(inner)
  ) {
    return true;
  }
  const verbNoMatch = /\b([a-z]{2,18})\s+no(?:\s+(?:other|further|additional|more|new|extra))?(?:\s+(?:sign|trace)\s+of)?\s*$/i.exec(
    inner
  );
  if (verbNoMatch) {
    const prevWord = verbNoMatch[1].toLowerCase();
    // Exclude comma-separated contrast (", no 'X'") and passage-subject text containment
    if (!/^(?:and|or|but|so|yet|nor|if|as|for|to|of|in|on|at|by|with|from|gives?|gave|makes?|made|offers?|offered)$/.test(prevWord)) {
      return true;
    }
  }
  return false;
}

function hasOuterFactualSubject(sentBefore) {
  const fullClean = String(sentBefore ?? '').replace(AFFIRMATIVE_NOT_ONLY_RE, ' ').trim();
  const outerLead = PASSAGE_VERB_CLAUSE_RE.exec(fullClean) || PRE_QUOTE_PREP_RE.exec(fullClean);
  if (!outerLead) return false;
  const innerAfterLead = fullClean
    .slice(outerLead.index + outerLead[0].length)
    .replace(/^[,:\s]*(?:that\b\s*)?/i, '')
    .trim();
  const leadSubjFrag = innerAfterLead.split(/__Q__|\b(?:and|but|or|while|whereas)\b/i)[0].trim();
  return Boolean(
    leadSubjFrag &&
      !/^__Q__/.test(innerAfterLead) &&
      !INTERNAL_SOURCE_NOUN_RE.test(leadSubjFrag) &&
      !/^(?:it|they|he|she|there|not|never|no)\b/i.test(leadSubjFrag)
  );
}

const AFFIRMATIVE_NOT_ONLY_RE = /\bnot\s+(?:only|just|merely|simply)\b/gi;

function extractActiveClause(sentBefore) {
  const trimmed = stripTrailingChars(sentBefore, ',:; \t');
  if (!trimmed) return '';
  const clauseParts = trimmed.split(/[;,\u2014]|\b(?:but|whereas|while|however|rather|although|though|instead(?!\s+of\b))\b/i);
  return clauseParts[clauseParts.length - 1].trim();
}

/**
 * Distinguishes meta-negation of attribution ("The passage does not say", "It never mentions",
 * "The passage gives no figure of", "There is no mention of") from affirmative passage claims
 * that report a negative physical/factual condition ("According to the passage, the count did not
 * include 'crates'", "states that the water level did not rise above '28 liters'").
 */
function hasActiveClauseNegation(sentBefore) {
  const rawWithoutDoubleNeg = String(sentBefore ?? '').replace(DOUBLE_NEGATION_AFFIRM_RE, ' ');
  const epistemicClause =
    rawWithoutDoubleNeg
      .split(/[;\u2014]|\b(?:but|whereas|while|however|because|since|instead(?!\s+of\b)|for\s+what)\b/i)
      .pop() || '';
  if (EPISTEMIC_DENIAL_WRAPPER_RE.test(epistemicClause)) return true;
  if (FALSE_CLAIM_WRAPPER_RE.test(epistemicClause)) return true;
  const activeClause = extractActiveClause(rawWithoutDoubleNeg);
  if (!activeClause) return false;
  const cleaned = activeClause.replace(AFFIRMATIVE_NOT_ONLY_RE, ' ').trim();
  if (!NEGATION_WORD_RE.test(cleaned)) return false;
  if (NEGATED_QUOTE_LEAD_RE.test(cleaned)) {
    if (!isReportedFactualNo(sentBefore)) return true;
  }
  if (/^\s*(?:not|never|neither|nor)\b/i.test(cleaned)) return true;
  const negVerbMatch = NEGATION_BEFORE_QUOTING_VERB_RE.exec(cleaned);
  if (negVerbMatch) {
    if (isReportedFactualNo(sentBefore)) return false;
    // Unconditional passage-level absence markers ("nowhere", "nothing in", "none of", "in vain for", "no mention", "is not a source")
    if (
      /^(?:nowhere|nothing\b|none\s+of|in\s+vain|at\s+no\s+point|in\s+no\s+place|no\s+|is\s+not\s+)/i.test(negVerbMatch[0])
    ) {
      return true;
    }
    // Check WHO is the subject of the negated verb: meta-negation applies only when the subject
    // is the passage/source itself, anaphoric "it"/"they"/"he"/"she", existential "there", or elided ("and does not mention").
    // When a distinct factual subject ("the count", "the temperature", "the water level", "the tank") is negated,
    // the passage is affirmatively asserting a negative fact.
    let beforeNeg = cleaned.slice(0, negVerbMatch.index);
    // If an affirmative passage reporting clause precedes the negation ("The passage says the count did not include"),
    // strip that outer reporting prefix so we inspect the inner factual subject ("the count"), not "The passage".
    const outerReport = PASSAGE_VERB_CLAUSE_RE.exec(beforeNeg);
    if (outerReport) {
      beforeNeg = beforeNeg.slice(outerReport.index + outerReport[0].length);
    }
    const subjChunk = (beforeNeg.split(/__Q__|\b(?:and|or|but|while|whereas|that|because|so|which)\b/i).pop() || '')
      .replace(/\b(?:does|do|did|is|are|was|were|has|have|had|will|would|could|should|can|may|might|must)\s*$/i, '')
      .trim();
    let subjectIsSourceOrElided =
      !subjChunk ||
      INTERNAL_SOURCE_NOUN_RE.test(subjChunk) ||
      /\b(?:it|they|he|she|there)\s*$/i.test(subjChunk);

    // If subjChunk is empty ("... and did not include" / "... but did not include") OR is a pronoun
    // referring back to an outer factual subject ("says the crate held 'six bowls' but it did not include 'plates'",
    // "says that the count was '46 bottles' and that it excluded 'jars'"), inspect the outer report's factual subject.
    const isPronounSubj = /^(?:it|they|he|she)$/i.test(subjChunk);
    const pureMetaVerb = /\b(?:mentions?|mentioned|quotes?|quoted|cites?|cited|says?|said|states?|stated|reports?|reported|specif(?:y|ies|ied))\b/i.test(
      negVerbMatch[0]
    );
    if ((!subjChunk || isPronounSubj) && !pureMetaVerb && hasOuterFactualSubject(sentBefore)) {
      subjectIsSourceOrElided = false;
    }
    if (subjectIsSourceOrElided) {
      return true;
    }
  }
  return false;
}

function classifyFromSentenceContext(
  sentBefore,
  after,
  { curSentHasSource = false, curSentNegated = false, prevSentHasSource = false } = {}
) {
  const immediateBefore = sentBefore.slice(-64).trim();
  const postQuoteInfo = inspectPostQuotePassageAttribution(after);
  const postQuoteAttr = postQuoteInfo.matched;
  const postQuotePrimaryAttr = postQuoteInfo.primary;

  if (UI_OR_NON_CITATION_IMMEDIATE_RE.test(immediateBefore)) return { attributed: false, negated: false };
  if (!postQuoteAttr && SEE_CROSSREF_IMMEDIATE_RE.test(immediateBefore)) return { attributed: false, negated: false };
  if (/\b(?:titled|named|called)$/i.test(immediateBefore)) return { attributed: false, negated: false };
  if (POST_QUOTE_REJECTION_RE.test(after)) return { attributed: false, negated: true };
  if (GERUND_EPISTEMIC_LEAD_RE.test(sentBefore.trim()) && POST_QUOTE_EPISTEMIC_DENIAL_RE.test(after)) {
    return { attributed: false, negated: true };
  }
  if (PRE_QUOTE_RESULTATIVE_RE.test(immediateBefore) && POST_QUOTE_PREDICATE_REJECT_RE.test(after)) {
    return { attributed: false, negated: true };
  }
  const activeClause = extractActiveClause(sentBefore);
  if (!postQuoteAttr && hasPostQuoteExternalAttribution(after, activeClause, sentBefore)) {
    return { attributed: false, negated: false, external: true };
  }
  const sentWithoutDoubleNeg = String(sentBefore ?? '').replace(DOUBLE_NEGATION_AFFIRM_RE, ' ');
  const epistemicClause =
    sentWithoutDoubleNeg
      .split(/[;\u2014]|\b(?:but|whereas|while|however|because|since|instead(?!\s+of\b)|for\s+what)\b/i)
      .pop() || '';
  const hasFalsehoodOrError =
    EPISTEMIC_DENIAL_WRAPPER_RE.test(epistemicClause) ||
    FALSE_CLAIM_WRAPPER_RE.test(epistemicClause) ||
    /\b(?:confuses?|confused|guesses?|guessed)\b/i.test(epistemicClause);
  const isConflictWithPassageQuote =
    postQuoteAttr &&
    !hasFalsehoodOrError &&
    /\b(?:conflicts?\s+with|contradicts?|differs?\s+from|disagrees?\s+with|rather\s+than|instead\s+of|unlike|as\s+opposed\s+to|in\s+contrast\s+to|contrary\s+to)\s*$/i.test(
      immediateBefore
    );
  if (NEGATED_QUOTE_LEAD_RE.test(immediateBefore)) {
    if (!isReportedFactualNo(sentBefore) && !isConflictWithPassageQuote) {
      return { attributed: false, negated: true };
    }
  }
  if (isConflictWithPassageQuote) {
    return { attributed: true, negated: false };
  }
  if (ALT_SUBJECT_IMMEDIATE_RE.test(immediateBefore) && !(postQuotePrimaryAttr && !hasFalsehoodOrError)) {
    return { attributed: false, negated: false, external: true };
  }

  const allowPostPrimaryOverride = postQuotePrimaryAttr && !hasFalsehoodOrError;
  const readerWithPostPassage =
    postQuoteAttr &&
    !hasFalsehoodOrError &&
    !EXTERNAL_ARTIFACT_NOUN_RE.test(activeClause) &&
    /\b(?:we|you|one|(?:the|a)\s+readers?|readers?)\s+(?:can\s+|may\s+|will\s+)?(?:reads?|sees?|saw|finds?|found|notices?|noticed|observes?|observed|encounters?|encountered)\s*$/i.test(
      activeClause
    );
  if (!allowPostPrimaryOverride && !readerWithPostPassage && isAltSubjectOwningQuote(activeClause, sentBefore)) {
    return { attributed: false, negated: false, external: true };
  }

  if (AFFIRMATIVE_CHOICE_QUOTES_PASSAGE_RE.test(activeClause) && !hasFalsehoodOrError) {
    return { attributed: true, negated: false };
  }

  if (
    prevSentHasSource &&
    !hasFalsehoodOrError &&
    /^(?:the\s+)?(?:actual|exact|original|true|correct|stated|reported|printed)\s+(?:wording|words|phrase|text|line|quote|quotation|figure|number|count|total|value)\s+(?:is|was|reads?)\s*$/i.test(
      sentBefore.trim()
    )
  ) {
    return { attributed: true, negated: false };
  }

  // Anaphoric "it" from the prior sentence only refers to the passage when the current sentence
  // hasn't introduced a closer external choice/artifact antecedent before "it"
  // (e.g. "We can eliminate choice C because it lists 'ten empty nests'").
  const itMatch = prevSentHasSource || PASSAGE_NOUN_RE.test(sentBefore) ? ANAPHORIC_IT_VERB_RE.exec(sentBefore) : null;
  const hasLocalExternalBeforeIt = Boolean(
    itMatch &&
      /\b(?:options?|choices?|distractors?|answer\s+key|worksheet|textbook|manual|handbook|workbook|board|notes?|student|learner)\b/i.test(
        sentBefore.slice(0, itMatch.index)
      )
  );
  const anaphoricItRefersToPassage = Boolean(itMatch && !hasLocalExternalBeforeIt);

  const hasSourceInSent =
    curSentHasSource || PASSAGE_NOUN_RE.test(sentBefore) || anaphoricItRefersToPassage;

  // Check active-clause negation BEFORE post-quote locators ("does not mention '86%' in the first paragraph")
  // and trim trailing quote-intro punctuation ("does not say, 'Only 86% responded.'"), while keeping "not only" affirmative.
  const clauseNegated =
    hasActiveClauseNegation(sentBefore) &&
    !(postQuoteAttr && /\b(?:conflicts?\s+with|contradicts?|differs?\s+from|disagrees?\s+with)\s*$/i.test(immediateBefore));
  if (clauseNegated && (hasSourceInSent || postQuoteAttr)) {
    return { attributed: false, negated: true };
  }

  // If the sentence opened with a negated passage verb ("The passage does not report '93%' for May, and '94%' for June"),
  // keep coordinated follow-up quotes negated unless the active clause introduces a new affirmative quoting verb.
  if (curSentNegated && !curSentHasSource && !QUOTING_CONNECTOR_END_RE.test(activeClause) && !anaphoricItRefersToPassage) {
    return { attributed: false, negated: true };
  }

  if (postQuoteAttr) return { attributed: true, negated: false };

  const prepMatch = PRE_QUOTE_PREP_RE.exec(sentBefore);
  if (prepMatch) {
    const tailAfterPrep = sentBefore.slice(prepMatch.index + prepMatch[0].length).trim();
    const tailWords = tailAfterPrep.replace(/^[,:\s]+/, '').trim();
    if (!tailWords || tailWords.split(/\s+/).length <= 14) {
      return { attributed: true, negated: false };
    }
  }

  if (hasSourceInSent && QUOTING_CONNECTOR_END_RE.test(immediateBefore)) {
    return { attributed: true, negated: false };
  }

  // Sentence-level passage attribution ("The passage reports '46%' for May and '83%' for June",
  // "The passage states that the June figure was '83%'", "The passage gives the May figure as '46%'",
  // "The passage states '63%' for June. For May, it states '86%'.")
  const verbMatch = PASSAGE_VERB_CLAUSE_RE.exec(sentBefore) || (anaphoricItRefersToPassage ? itMatch : null);
  if (verbMatch) {
    const tailAfterVerb = sentBefore.slice(verbMatch.index + verbMatch[0].length).trim();
    if (!tailAfterVerb || tailAfterVerb.split(/\s+/).length <= 18) {
      return { attributed: true, negated: false };
    }
  }

  if (curSentHasSource) {
    return { attributed: true, negated: false };
  }

  return { attributed: false, negated: false };
}

function classifyQuoteContext(raw, startIdx, endIdx) {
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
  const after = raw
    .slice(endIdx + 1, endIdx + 128)
    .replace(/\s+/g, ' ');
  return classifyFromSentenceContext(sentBefore, after);
}

function isAttributedQuoteContext(raw, startIdx, endIdx) {
  return classifyQuoteContext(raw, startIdx, endIdx).attributed;
}

const COORD_BETWEEN_QUOTES_RE =
  /^\s*(?:\([^)\n]{1,24}\)\s*)?(?:,|;|&|\/|\(\s*(?:or|nor|and\s+not)|and(?:\s+(?:then|also|even|(?:[a-z]{2,14}\s+)?not(?:\s+even)?))?|or(?:\s+(?:even|also|just|simply|merely))?|nor(?:\s+even)?|as\s+well\s+as|followed\s+by|versus|vs\.?|with|to|,\s*(?:and(?:\s+(?:also|(?:[a-z]{2,14}\s+)?not(?:\s+even)?))?|or(?:\s+even)?|nor(?:\s+even)?|as\s+well\s+as))\s*$/i;

const NON_POSSESSED_FOLLOW_RE =
  /^(?:in|on|at|of|for|by|with|from|to|as|and|or|but|nor|so|yet|while|whereas|where|when|which|that|who|whom|during|within|under|over|near|about|after|before|since|until|through|across|between|among|against|without|is|are|was|were|be|been|has|have|had|does|do|did|will|would|shall|should|can|could|may|might|must|not|never|also|only|appears?|occurs?|refers?|shows?|states?|says?|notes?|indicates?)$/i;

function isSibilantEndChar(ch) {
  return ch === 's' || ch === 'S' || ch === 'z' || ch === 'Z' || ch === 'x' || ch === 'X';
}

function isPossessiveQuoteShape(raw, idx) {
  const ch = raw[idx];
  if (ch !== "'" && ch !== '’') return false;
  if (idx < 2 || idx + 1 >= raw.length) return false;
  return isSibilantEndChar(raw[idx - 1]) && isAsciiLetter(raw[idx - 2]) && isSpaceChar(raw[idx + 1]);
}

export function readWordAfterSpaces(raw, startIdx) {
  let k = startIdx;
  const limit = Math.min(raw.length, startIdx + 24);
  while (k < limit && isSpaceChar(raw[k])) {
    if (raw[k] === '\n' && k + 1 < raw.length && raw[k + 1] === '\n') return '';
    k += 1;
  }
  const wStart = k;
  while (k < limit && isAsciiLetter(raw[k])) k += 1;
  return raw.slice(wStart, k);
}

/**
 * Precomputes in O(n) both the next boundary single-quote character AND the next non-possessive
 * boundary single-quote (opener or definite closer) within the same paragraph (resets at \n\n).
 */
function buildNextBoundarySingleQuote(raw) {
  const n = raw.length;
  const nextQuote = new Int32Array(n + 1).fill(-1);
  const nextNonPossQuote = new Int32Array(n + 1).fill(-1);
  let last = -1;
  let lastNonPoss = -1;
  for (let i = n - 1; i >= 0; i -= 1) {
    const ch = raw[i];
    if (ch === '\n' && i + 1 < n && raw[i + 1] === '\n') {
      last = -1;
      lastNonPoss = -1;
    } else if (ch === "'" || ch === '‘' || ch === '’') {
      const prev = i > 0 ? raw[i - 1] : '';
      const next = i + 1 < n ? raw[i + 1] : '';
      const isContraction = isAsciiLetter(prev) && isAsciiLetter(next);
      const isDigitGroup = isAsciiDigit(prev) && isAsciiDigit(next);
      const isDecadeAbbrev =
        (ch === "'" || ch === '’') &&
        (i === 0 || isSpaceChar(prev) || prev === '(' || prev === '[') &&
        /^\d0s(?![0-9a-zA-Z'’])/.test(raw.slice(i + 1, i + 5));
      if (!isContraction && !isDigitGroup && !isDecadeAbbrev) {
        last = i;
        if (!isPossessiveQuoteShape(raw, i)) {
          lastNonPoss = i;
        }
      }
    }
    nextQuote[i] = last;
    nextNonPossQuote[i] = lastNonPoss;
  }
  return { nextQuote, nextNonPossQuote };
}

/**
 * Multi-format O(n) quote extractor supporting double quotes, guillemets, single-quoted citations
 * (preserving contractions, plural possessives like students', internal decade abbreviations,
 * Swiss digit-group apostrophes like 1'250 / 1’250, and multiline spans), attributed Markdown
 * blockquotes, negated-chain suppression, and bidirectional coordinated quote chains.
 */
export function extractQuotedSpans(text, minLen = 14, { withMeta = false, field = '' } = {}) {
  const raw = String(text ?? '');
  const candidates = [];
  const seenOffsets = new Set();

  const recordSpan = (clean, startIdx, endIdx, forceAttributed = false) => {
    const rawTrimmed = String(clean ?? '').trim();
    const normClean = rawTrimmed.replace(/\s+/g, ' ').trim();
    if (!normClean) return;

    const key = `${startIdx}:${normClean}`;
    if (seenOffsets.has(key)) return;
    seenOffsets.add(key);

    candidates.push({
      startIdx,
      endIdx,
      text: normClean,
      rawText: rawTrimmed,
      forceAttributed,
      attributed: forceAttributed,
      negated: false,
      field,
    });
  };

  // Pass 1: Double quotes
  if (raw.includes('"') || raw.includes('“')) {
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
        recordSpan(buf, startIdx, i);
        inQ = false;
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (inQ && buf.trim().length >= 10 && isAttributedQuoteContext(raw, startIdx, raw.length - 1)) {
      const firstSentence = buf.split(/(?<!\d)[.!?](?!\d)|\n/)[0].trim();
      if (firstSentence.length >= 10) {
        recordSpan(firstSentence, startIdx, startIdx + firstSentence.length, true);
      }
    }
  }

  // Pass 2: Guillemets (excludes '«' inside body for strict O(n) safety)
  if (raw.includes('«') && raw.includes('»')) {
    const gRe = /«([^«»]+)»/g;
    let gm;
    while ((gm = gRe.exec(raw)) !== null) {
      recordSpan(gm[1], gm.index, gm.index + gm[0].length - 1);
    }
  }

  // Pass 3: Single-quoted citations (preserves contractions, plural possessives like students', internal '90s decades,
  // Swiss 1'250 / 1’250 apostrophes, and multiline spans while closing before later unquoted possessives)
  if (raw.includes("'") || raw.includes('‘') || raw.includes('’')) {
    const { nextQuote, nextNonPossQuote } = buildNextBoundarySingleQuote(raw);
    let inQ = false;
    let openChar = '';
    let startIdx = 0;
    let buf = '';
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      const prev = i > 0 ? raw[i - 1] : '';
      const next = i + 1 < raw.length ? raw[i + 1] : '';
      if (!inQ) {
        const isDecadeAbbrev = ch === "'" && /^\d0s(?![0-9a-zA-Z'’])/.test(raw.slice(i + 1, i + 5));
        if (ch === '‘' || (ch === "'" && !/[0-9a-zA-Z]/.test(prev) && !isDecadeAbbrev)) {
          inQ = true;
          openChar = ch;
          startIdx = i;
          buf = '';
        }
      } else {
        const isInternalDecade =
          (ch === "'" || ch === '’') &&
          (prev === '' || /[\s(\[]/.test(prev)) &&
          /^\d0s(?![0-9a-zA-Z])/.test(raw.slice(i + 1, i + 5));
        const isMidWord = isAsciiLetter(next) || (isAsciiDigit(prev) && isAsciiDigit(next));
        let isInternalPossessive = false;
        if ((ch === "'" || ch === '’') && !isInternalDecade && !isMidWord && isSpaceChar(next)) {
          const term = nextNonPossQuote[i + 1];
          const termIsDefiniteCloser =
            term !== -1 &&
            raw[term] !== '‘' &&
            term > 0 &&
            !isSpaceChar(raw[term - 1]) &&
            !'([{'.includes(raw[term - 1]);
          const isPossOrMixed =
            isPossessiveQuoteShape(raw, i) || (openChar === "'" && ch === '’' && term !== -1 && raw[term] === "'");
          if (isPossOrMixed) {
            if (termIsDefiniteCloser) {
              // Definite closing quote exists later in the same paragraph with no intervening opener
              isInternalPossessive = true;
            } else {
              const afterWord = readWordAfterSpaces(raw, i + 1);
              const nextQ = nextQuote[i + 1];
              const nextQClosesBeforeTerm =
                afterWord &&
                !NON_POSSESSED_FOLLOW_RE.test(afterWord) &&
                nextQ !== -1 &&
                (term === -1 || nextQ < term) &&
                isPossessiveQuoteShape(raw, nextQ);
              if (nextQClosesBeforeTerm) {
                isInternalPossessive = true;
              }
            }
          }
        }
        if ((ch === "'" || ch === '’') && !isInternalDecade && !isMidWord && !isInternalPossessive) {
          recordSpan(buf, startIdx, i);
          inQ = false;
          openChar = '';
          buf = '';
        } else if (ch === '\n' && next === '\n') {
          inQ = false;
          openChar = '';
          buf = '';
        } else {
          buf += ch;
        }
      }
    }
  }

  // Pass 4: Attributed Markdown blockquotes (horizontal whitespace only before '>' for O(n) safety)
  if (raw.includes('>')) {
    const bqRe = /(^|\n)[ \t]*>[ \t]+([^\n]{2,})/g;
    let bm;
    while ((bm = bqRe.exec(raw)) !== null) {
      const idx = bm.index + bm[1].length;
      if (isAttributedQuoteContext(raw, idx, idx + bm[0].length - bm[1].length)) {
        recordSpan(bm[2], idx, idx + bm[0].length - bm[1].length, true);
      }
    }
  }

  // Sort by start offset (outer spans first) and drop strictly nested inner quotes
  if (!candidates.length) return [];
  candidates.sort((a, b) => a.startIdx - b.startIdx || b.endIdx - a.endIdx);
  const disjoint = [];
  for (const c of candidates) {
    const prev = disjoint[disjoint.length - 1];
    if (prev && c.startIdx > prev.startIdx && c.endIdx < prev.endIdx) {
      continue;
    }
    disjoint.push(c);
  }

  // Strictly O(n) single-pass streaming sentence-context classifier over unquoted text:
  // masks earlier quote interiors as "__Q__" so quoted negations ("the river did not flood") never suppress
  // subsequent citations, tracks affirmative sentence-level passage verbs ("reports '46%' for May and '83%' for June"),
  // and tracks single-sentence anaphoric "it" ("The passage states '63%' for June. For May, it states '86%'.").
  {
    let cursor = 0;
    let curSentMasked = '';
    let curSentHasSource = false;
    let curSentNegated = false;
    let prevSentHasSource = false;
    const SENT_SPLIT_RE = /(?<!\d)[.!?](?!\d)\s+|\n/g;

    for (let i = 0; i < disjoint.length; i += 1) {
      const span = disjoint[i];
      const gapRaw = raw.slice(cursor, span.startIdx);
      const hasBlankLine = /\n[ \t]*\n/.test(gapRaw);
      const breaks = [...gapRaw.matchAll(SENT_SPLIT_RE)];

      if (hasBlankLine) {
        prevSentHasSource = false;
        curSentHasSource = false;
        curSentNegated = false;
        const lastBreak = breaks.length ? breaks[breaks.length - 1] : null;
        curSentMasked = (lastBreak ? gapRaw.slice(lastBreak.index + lastBreak[0].length) : '').replace(/\s+/g, ' ').trim();
      } else if (breaks.length > 0) {
        // One or more sentence boundaries crossed in this unquoted gap
        const firstBreak = breaks[0];
        const finishedFirstSent = `${curSentMasked} ${gapRaw.slice(0, firstBreak.index)}`.replace(/\s+/g, ' ').trim();
        let lastFinished = finishedFirstSent;
        for (let b = 0; b < breaks.length - 1; b += 1) {
          const mid = gapRaw.slice(breaks[b].index + breaks[b][0].length, breaks[b + 1].index).replace(/\s+/g, ' ').trim();
          if (mid) lastFinished = mid;
        }
        prevSentHasSource =
          PASSAGE_NOUN_RE.test(lastFinished) ||
          (!ALT_SUBJECT_CLAUSE_RE.test(lastFinished) && prevSentHasSource && ANAPHORIC_IT_VERB_RE.test(lastFinished));
        curSentHasSource = false;
        curSentNegated = false;
        const lastBreak = breaks[breaks.length - 1];
        curSentMasked = gapRaw.slice(lastBreak.index + lastBreak[0].length).replace(/\s+/g, ' ').trim();
      } else {
        const piece = gapRaw.replace(/\s+/g, ' ').trim();
        const prevSpan = i > 0 ? disjoint[i - 1] : null;
        const prevInsideClausePunct =
          prevSpan && (prevSpan.rawText.endsWith(',') || prevSpan.rawText.endsWith(';'))
            ? prevSpan.rawText[prevSpan.rawText.length - 1]
            : '';
        curSentMasked = curSentMasked ? `${curSentMasked} __Q__${prevInsideClausePunct} ${piece}`.trim() : piece;
      }

      if (curSentMasked.length > 260) {
        curSentMasked = curSentMasked.slice(-260);
      }

      const after = raw.slice(span.endIdx + 1, span.endIdx + 128).replace(/\s+/g, ' ');
      const activeClauseNow = extractActiveClause(curSentMasked);
      const curItMatch =
        prevSentHasSource || PASSAGE_NOUN_RE.test(curSentMasked) ? ANAPHORIC_IT_VERB_RE.exec(curSentMasked) : null;
      const curLocalExtBeforeIt = Boolean(
        curItMatch &&
          /\b(?:options?|choices?|distractors?|answer\s+key|worksheet|textbook|manual|handbook|workbook|board|notes?|student|learner)\b/i.test(
            curSentMasked.slice(0, curItMatch.index)
          )
      );
      const curAnaphoricIt = Boolean(curItMatch && !curLocalExtBeforeIt);
      const activeClauseHasFreshVerb =
        PASSAGE_VERB_CLAUSE_RE.test(activeClauseNow) ||
        PRE_QUOTE_PREP_RE.test(activeClauseNow) ||
        QUOTING_CONNECTOR_END_RE.test(activeClauseNow) ||
        (curAnaphoricIt && ANAPHORIC_IT_VERB_RE.test(activeClauseNow));
      const postQuoteClause = curSentMasked.includes('__Q__')
        ? curSentMasked.slice(curSentMasked.lastIndexOf('__Q__') + 5).trim()
        : curSentMasked;
      const hasTrailingInstead = /^\s*instead\b/i.test(after) && !hasActiveClauseNegation(postQuoteClause);
      const andFreshAffirmativeVerb =
        curSentNegated &&
        /\band\b/i.test(gapRaw) &&
        !hasActiveClauseNegation(postQuoteClause) &&
        (PASSAGE_VERB_CLAUSE_RE.test(postQuoteClause) ||
          QUOTING_CONNECTOR_END_RE.test(postQuoteClause) ||
          new RegExp(`\\b${QUOTING_VERB_PATTERN}\\b`, 'i').test(postQuoteClause));
      const contrastiveFlip =
        curSentNegated &&
        (((/\b(?:but|rather|instead)\b|(?:,|;)\s*(?:only|just|merely)\b/i.test(gapRaw)) &&
          !hasActiveClauseNegation(curSentMasked)) ||
          andFreshAffirmativeVerb ||
          hasTrailingInstead);
      const sentHasSourceIntro =
        PASSAGE_VERB_CLAUSE_RE.test(curSentMasked) || PRE_QUOTE_PREP_RE.test(curSentMasked) || curAnaphoricIt;

      if (contrastiveFlip && sentHasSourceIntro) {
        curSentNegated = false;
        curSentHasSource = true;
      } else if (sentHasSourceIntro) {
        if (hasActiveClauseNegation(curSentMasked)) {
          if (!curSentHasSource) curSentNegated = true;
        } else if (!curSentNegated || activeClauseHasFreshVerb) {
          curSentNegated = false;
          curSentHasSource = true;
        }
      }

      if (!span.forceAttributed) {
        const ctx = classifyFromSentenceContext(
          hasTrailingInstead || andFreshAffirmativeVerb ? postQuoteClause : curSentMasked,
          after,
          {
            curSentHasSource,
            curSentNegated,
            prevSentHasSource,
          }
        );
        span.attributed = ctx.attributed;
        span.negated = ctx.negated;
        span.external = Boolean(ctx.external);
        if (ctx.negated && curSentHasSource) {
          const beforeLead = raw.slice(Math.max(0, span.startIdx - 48), span.startIdx);
          if (
            /(?:,|\u2014|\u2013|\()\s*(?:(?:and(?:\s+[a-z]{2,14})?\s+)?not(?:\s+(?:even|either|both|just|only|merely|simply))?|nor(?:\s+even)?|neither|rather\s+than|instead\s+of|as\s+opposed\s+to)\s*$/i.test(
              beforeLead
            )
          ) {
            span.inParentheticalNot = true;
          }
        }
      }

      cursor = span.endIdx + 1;
    }
  }

  const isCoordinatedGap = (leftSpan, gap) => {
    if (gap.length > 60 || /\n[ \t]*\n/.test(gap)) return false;
    if (COORD_BETWEEN_QUOTES_RE.test(gap)) return true;
    // American-style comma/semicolon placed inside the closing quote, including single-line wraps (e.g. “52%,”\n“winter,”)
    if ((leftSpan.rawText.endsWith(',') || leftSpan.rawText.endsWith(';')) && /^\s+$/.test(gap)) {
      return true;
    }
    return false;
  };

  // Step A: Propagate explicit negation forward across coordinated alternatives (e.g. "not '93%' or '94%'"),
  // while stopping when a parenthetical ", not '48 cans'," (or ", not '48 cans,'") closes before "and"
  // to resume an outer affirmative list.
  for (let i = 0; i < disjoint.length - 1; i += 1) {
    if (!disjoint[i].negated) continue;
    const gap = raw.slice(disjoint[i].endIdx + 1, disjoint[i + 1].startIdx);
    const closesParentheticalNot =
      Boolean(disjoint[i].inParentheticalNot) &&
      (/^\s*(?:\([^)\n]{1,24}\)\s*)?(?:,|\u2014|\u2013|\)(?:\s*,)?)\s*and(?!\s+not\b)\b/i.test(gap) ||
        (disjoint[i].rawText.endsWith(',') && /^\s*and(?!\s+not\b)\b/i.test(gap)));
    if (closesParentheticalNot) continue;
    if (isCoordinatedGap(disjoint[i], gap)) {
      disjoint[i + 1].negated = true;
      disjoint[i + 1].attributed = false;
      if (disjoint[i].inParentheticalNot) {
        disjoint[i + 1].inParentheticalNot = true;
      }
    }
  }

  // Step B: Propagate positive attribution bidirectionally across non-negated, non-external coordinated quote chains
  for (let i = 0; i < disjoint.length - 1; i += 1) {
    if (!disjoint[i].attributed || disjoint[i].negated || disjoint[i + 1].negated || disjoint[i + 1].external) continue;
    const gap = raw.slice(disjoint[i].endIdx + 1, disjoint[i + 1].startIdx);
    if (isCoordinatedGap(disjoint[i], gap)) {
      disjoint[i + 1].attributed = true;
    }
  }
  for (let i = disjoint.length - 1; i > 0; i -= 1) {
    if (!disjoint[i].attributed || disjoint[i].negated || disjoint[i - 1].negated || disjoint[i - 1].external) continue;
    const gap = raw.slice(disjoint[i - 1].endIdx + 1, disjoint[i].startIdx);
    if (isCoordinatedGap(disjoint[i - 1], gap)) {
      disjoint[i - 1].attributed = true;
    }
  }

  const RATIONALE_NEGATED_LEAD_RE =
    /\b(?:not|never|avoid|prohibit(?:s|ed|ing)?|contraindicat(?:ed|es|ing)?|forbid(?:s|den|ding)?|ban(?:s|ned|ning)?|without|refrain(?:s|ed|ing)?|cannot|can't|can’t|don't|don’t|doesn't|doesn’t|didn't|didn’t|mustn't|mustn’t|shouldn't|shouldn’t|won't|won’t|refus(?:e|es|ed|ing)|exclud(?:e|es|ed|ing)|omit(?:s|ted|ting)?|den(?:y|ies|ied|ying)|warn(?:s|ed|ing)?\s+against|caution(?:s|ed|ing)?\s+against|no\s+longer)\b/i;

  const results = [];
  for (const c of disjoint) {
    if (!c.attributed) {
      if (c.text.length < minLen || c.text.length > 1200) continue;
      results.push(
        withMeta
          ? { text: c.text, rawText: c.rawText, attributed: false, field: c.field, tooShort: false, contextNegated: false }
          : c.text
      );
    } else {
      const verifiableShort = c.text.length >= 2 || /\d/.test(c.text) || isVulgarFractionChar(c.text[0]);
      // Inspect only the active clause immediately before this quote (bounded O(1) slice) to know if rationale already negates it.
      const beforeStart = Math.max(0, c.startIdx - 72);
      const beforeChunk = raw.slice(beforeStart, c.startIdx);
      const lastSentBreak = Math.max(
        beforeChunk.lastIndexOf('.'),
        beforeChunk.lastIndexOf('!'),
        beforeChunk.lastIndexOf('?'),
        beforeChunk.lastIndexOf(';'),
        beforeChunk.lastIndexOf('\n')
      );
      const localLead = lastSentBreak === -1 ? beforeChunk : beforeChunk.slice(lastSentBreak + 1);
      const contextNegated = RATIONALE_NEGATED_LEAD_RE.test(localLead);
      results.push(
        withMeta
          ? {
              text: c.text,
              rawText: c.rawText,
              attributed: true,
              field: c.field,
              tooShort: !verifiableShort,
              contextNegated,
            }
          : c.text
      );
    }
  }

  return results;
}

