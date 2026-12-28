// Text normalization, option-equality canonicalization, and structural helpers.

export const VALID_KEYS = new Set(['A', 'B', 'C', 'D']);


export const ANTONYM_GROUPS = [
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

export const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'to', 'in', 'on', 'by', 'for', 'with', 'from', 'through', 'via',
  'during', 'into', 'at', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'that',
  'this', 'these', 'those', 'their', 'its', 'they', 'it', 'did', 'does', 'do', 'and', 'or',
  'but', 'who', 'what', 'which', 'how', 'why', 'when', 'where', 'have', 'has', 'had', 'will',
  'would', 'should', 'could', 'can', 'may', 'might', 'must', 'receive', 'receives', 'received',
]);

// Scientific / SI unit tokens whose capitalization changes meaning (never case-folded in DET-02).
export const CURRENCY_CHAR_RE = /^\p{Sc}$/u;

export function isAsciiDigit(ch) {
  return ch >= '0' && ch <= '9';
}

export function isAsciiLetter(ch) {
  return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
}

export function isSpaceChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12) return true;
  return code >= 0xa0 && /\s/.test(ch);
}

export function isVulgarFractionChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 0x00bc && code <= 0x00be) || (code >= 0x2150 && code <= 0x215e);
}

export const CASE_SENSITIVE_SCIENCE_RE =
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

export const ISO_CURRENCY_CODES = new Set([
  'AED', 'AFN', 'ALL', 'AMD', 'ANG', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN',
  'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BOV', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF',
  'CHE', 'CHF', 'CHW', 'CLF', 'CLP', 'CNY', 'COP', 'COU', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK',
  'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF',
  'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD', 'IRR', 'ISK', 'JMD', 'JOD',
  'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD',
  'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN',
  'MXV', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP',
  'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD',
  'SHP', 'SLE', 'SLL', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB', 'TJS', 'TMT', 'TND',
  'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'USN', 'UYI', 'UYU', 'UYW', 'UZS', 'VED',
  'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW', 'ZWG', 'ZWL',
]);

// ISO-4217 codes that are also ordinary uppercase English words ("ALL 5 groups", "TRY 5 methods", "TOP 4 scores"):
// treated as prefix currencies only when the number is NOT acting as a count determiner before a noun
// (and unambiguous as trailing suffixes like "438 TRY").
export const AMBIGUOUS_ISO_CURRENCY_CODES = new Set(['ALL', 'TRY', 'TOP', 'CUP', 'PEN', 'BOB', 'MAD', 'GEL', 'MOP']);

export const ISO_CURRENCY_AFTER_NUM_OK_RE =
  /^(?:for|per|at|in|on|to|from|by|with|of|each|total|annually|monthly|weekly|daily|more|less|extra|or|and|but|as|if|when|while|before|after|during|since|until|was|is|were|are|will|would|can|could|may|might|million|billion|thousand|hundred|k|m|only|plus|minus|apiece|instead|rather|compared|versus|vs|toward|towards|into|over|under|above|below|across|within|without|between|through|around|about|roughly|approximately|last|next|this|that|every|today|yesterday|overall|combined|online|upfront|already|nearly|almost|exactly|still|then|now|here|there|which|where|whose|because|although|despite|unless|whether|including|excluding|following|according)$/i;

export const AMBIGUOUS_ISO_ENGLISH_PREV_RE = {
  ALL: /^(?:count|of|sum|add|list|check|include|select|use|mark|keep|drop|test|compare|show|plot|rank|sort|find|read|see|review|examine|consider|among|across)$/i,
  TOP: /^(?:the|a|an|this|that|its|their|our|your|my|his|her)$/i,
  CUP: /^(?:a|an|the|this|that|each|every)$/i,
  PEN: /^(?:a|an|the|this|that|each|every)$/i,
  GEL: /^(?:a|an|the|this|that|each|every)$/i,
  MOP: /^(?:a|an|the|this|that|each|every)$/i,
};

export function isAmbiguousIsoCurrencyGrammar(code, prevWord, afterWord) {
  const prevGuard = AMBIGUOUS_ISO_ENGLISH_PREV_RE[code];
  if (prevGuard && prevWord && prevGuard.test(prevWord)) return false;
  if (afterWord && !ISO_CURRENCY_AFTER_NUM_OK_RE.test(afterWord)) return false;
  return true;
}

export function stripTrailingChars(s, charSet) {
  let end = s.length;
  while (end > 0 && charSet.includes(s[end - 1])) {
    end -= 1;
  }
  return s.slice(0, end);
}

const DETERMINER_BEFORE_LABEL_RE =
  /^(?:the|a|an|each|every|any|this|that|these|those|one|another|our|your|their|his|her|its|my|no|some)$/i;

const ORDINAL_BEFORE_LABEL_RE =
  /^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|next|final|1st|2nd|3rd|\d+th)$/i;

const LABEL_NON_ENTITY_PREV_RE =
  /^(?:the|a|an|this|that|these|those|each|every|all|some|any|no|both|many|much|more|most|less|least|few|fewer|several|other|another|such|one|two|three|four|five|six|seven|eight|nine|ten|our|your|their|my|his|her|its|in|on|at|of|for|by|with|from|to|as|into|onto|over|under|above|below|near|about|around|roughly|approximately|nearly|almost|exactly|only|just|still|even|up|down|after|before|during|since|until|through|across|between|among|against|without|plus|minus|per|vs|versus|and|or|but|nor|so|yet|if|than|then|when|while|where|is|are|was|were|be|been|being|has|have|had|does|do|did|will|would|should|could|can|may|might|must|equals?|draws?|drew|carries?|carried|delivers?|delivered|supplies?|supplied|measures?|measured|reads?|shows?|showed|uses?|used|needs?|needed|requires?|required|produces?|produced|outputs?|reaches?|reached|exceeds?|exceeded|drops?|dropped|falls?|fell|rises?|rose|increases?|increased|decreases?|decreased|gives?|gave|assigns?|assigned|adds?|added|takes?|took|gets?|got|holds?|held|keeps?|kept|sets?|makes?|made|puts?|runs?|ran|passes?|passed|sends?|sent|provides?|provided|allows?|allowed|permits?|permitted|handles?|handled|tolerates?|supports?|supported|compares?|compared|tests?|tested|checks?|checked|records?|recorded|reports?|reported|rated|rating|current|amperage|load|output|input|peak|max|maximum|min|minimum|average|mean|total|net|dc|ac)$/i;

const TEMPORAL_PREP_BEFORE_YEAR_RE = /^(?:in|by|after|before|since|until|during|around|circa|from)$/i;

const AMP_PURE_GRAMMAR_BLOCK_RE =
  /^(?:or|and|but|nor|to|with|from|for|by|of|in|on|at|as|into|onto|through|across|between|during|without|against|toward|towards|over|under|above|below|than|per|vs|versus|the|this|that|these|those|my|your|our|their|his|her|its|flows?|passes?|enters?|leaves?|travels?|moves?|blows?|trips?)$/i;

const AMP_FOLLOW_BLOCK_RE =
  /^(?:current|currents|amp|amps|ampere|amperes|dc|ac|or|and|but|nor|to|with|from|for|by|of|in|on|at|as|into|onto|through|across|between|during|without|against|toward|towards|over|under|above|below|than|per|vs|versus|the|this|that|these|those|my|your|our|their|his|her|its|flows?|passes?|enters?|leaves?|travels?|moves?|blows?|trips?)$/i;

const PREPOSITION_AFTER_LABEL_A_RE =
  /^(?:for|in|on|at|by|of|from|with|as|into|onto|upon|through|throughout|across|along|alongside|aloud|halfway|around|among|amid|amidst|amongst|between|beside|besides|behind|beneath|beyond|within|outside|inside|during|without|against|toward|towards|over|under|underneath|above|below|near|nearby|past|than|per|via|versus|vs|before|after|until|till|since|using|except|excluding|including|regarding|concerning|despite|following|preceding|unlike|instead|rather|not|never|only|always|often|seldom|rarely|sometimes|usually|already|yet|now|then|here|there|again|twice|thrice|too|also|alone|together|apart|ahead|aside|away|even|beforehand|afterward|afterwards|elsewhere|everywhere|nowhere|somewhere|anywhere|downward|downwards|upward|upwards|inward|inwards|outward|outwards|forward|forwards|backward|backwards|clockwise|counterclockwise|sideways|diagonally|horizontally|vertically|however|therefore|thus|hence|otherwise|likewise|meanwhile|nonetheless|nevertheless|furthermore|moreover|plus|minus|times|divided|multiplied|squared|cubed|when|whenever|where|wherever|while|whereas|if|unless|because|although|though|whether|that|which|who|whom|whose|fell|grew|shrank|became|remained|stayed|began|came|went|took|gave|made|doubled|tripled|halved|decreased|increased|reacted|melted|boiled|froze|dissolved|differed|exceeded|equaled|equalled|expanded|contracted|emitted|absorbed|stopped|started|ended|reached|gained|lost|produced)$/i;

const IMPERATIVE_LABEL_COLLISION_RE =
  /^(?:plot|graph|table|test|step|group|sample|type|plan|rule|code|form|file|model|track|pair|lead|switch|plate|bar|pipe|pump|wheel|spring|cart|pad|pin|ring|wing|seat|card|chip|gate|fan|chain|bond|wave|block|band|channel|route|branch)$/i;

const DIRECTION_PARTICLE_AFTER_LABEL_RE = /^(?:up|down|left|right|back|out|off|over|in)$/i;
const MOTION_OR_MATH_VERB_BEFORE_LABEL_RE =
  /^(?:move|moves|moved|moving|shift|shifts|shifted|shifting|slide|slides|slid|sliding|push|pushes|pushed|pull|pulls|pulled|turn|turns|turned|rotate|rotates|rotated|flip|flips|flipped|translate|translates|translated|round|rounds|rounded|rounding|scale|scales|scaled|adjust|adjusts|adjusted|nudge|bump|step|count|bring|take|carry|pass|send|scroll|drag|lift|drop|raise|lower|bend|fold|cut|split|break)$/i;

const OBJECT_COMPLEMENT_VERB_BEFORE_LABEL_RE =
  /^(?:keep|keeps|kept|keeping|hold|holds|held|holding|leave|leaves|left|leaving|make|makes|made|making|set|sets|setting|render|renders|rendered|turn|turns|turned|get|gets|got|assume|assumes|assuming|let|lets|letting)$/i;
const OBJECT_COMPLEMENT_ADJ_AFTER_LABEL_RE =
  /^(?:fixed|constant|blank|empty|positive|negative|zero|even|odd|real|whole|prime|true|false|equal|open|closed|still|level|flat|dry|wet|clean|clear|cool|warm|hot|cold|dark|bright|high|low|short|long|wide|narrow|full|free|ready|safe|stable|steady|active|inactive|neutral|balanced|unbalanced|separate|intact|unchanged|untouched|hidden|visible)$/i;

const AUX_INVERSION_BEFORE_LABEL_RE =
  /^(?:does|do|did|can|could|will|would|shall|should|may|might|must|is|are|was|were|has|have|had)$/i;
const BARE_VERB_OR_PRED_AFTER_INVERSION_RE =
  /^(?:be|lie|have|equal|exceed|remain|stay|become|change|increase|decrease|rise|fall|drop|grow|shrink|double|triple|halve|match|differ|react|melt|boil|freeze|dissolve|flow|move|pass|cross|intersect|touch|reach|approach|converge|diverge|depend|vary|work|act|exist|appear|occur|hold|contain|include|require|need|affect|cause|produce|emit|absorb|form|combine|split|separate|connect|follow|precede|represent|stand|mean|show|give|take|keep|make|get|go|come|run|start|stop|begin|end|satisfy|violate|belong|fit|apply|agree|conflict|correspond|refer|map|point|lead|result|contribute|outweigh|changed|increased|decreased|risen|fallen|dropped|grown|doubled|halved|remained|stayed|greater|less|positive|negative|zero|constant|fixed|true|false|even|odd|larger|smaller|higher|lower|longer|shorter|faster|slower|heavier|lighter|warmer|cooler|closer|farther|further|parallel|perpendicular|proportional|similar|congruent|adjacent|opposite)$/i;

const JUST_PREP_ADV_FOLLOW_RE =
  /^(?:below|above|before|after|under|over|beside|beyond|outside|inside|left|right|past|near|next|to|as|like|once|twice|enough|short|shy|underneath|behind|between|around|across|along|through)$/i;

const NOUN_ENDING_LY_RE =
  /^(?:fly|ally|lily|rally|belly|jelly|holly|tally|valley|pulley|trolley|galley|volley|alley|medley|barley|parsley|monopoly|anomaly|family|assembly|supply|reply|july|italy|sally|emily|bully|gully|folly|dolly|jolly|poly|wily|oily|ugly|silly|chilly|hilly|curly|early|daily|weekly|monthly|yearly|hourly|friendly|likely|lonely|lively|lovely|costly|deadly|orderly|timely|elderly|scholarly|quarterly)$/i;

const LABEL_POST_PARTICIPLE_OR_REL_RE =
  /^(?:multiplied|divided|added|subtracted|raised|squared|cubed|inverted|negated|doubled|halved|tripled|scaled|shifted|rotated|reflected|translated|projected|mapped|compared|contrasted|paired|matched|grouped|sorted|ordered|ranked|aligned|linked|connected|joined|coupled|attached|bound|bonded|combined|mixed|blended|merged|fused|separated|partitioned|replaced|substituted|swapped|exchanged|followed|preceded|surrounded|bordered|bounded|enclosed|covered|filled|coated|heated|cooled|diluted|dissolved|filtered|tested|measured|weighed|recorded|plotted|graphed|labeled|labelled|marked|checked|selected|chosen|picked|used|applied|assigned|allocated|held|kept|placed|written|drawn|shown|given|taken|found|seen|listed|noted|stated|defined|expressed|converted|changed|transformed|reduced|increased|decreased|moved|dropped|unchanged|fixed|equal|equivalent|proportional|similar|congruent|perpendicular|adjacent|opposite|next|close|near|separate|distinct|different|greater|less|higher|lower|larger|smaller|longer|shorter|heavier|lighter|faster|slower|warmer|cooler|brighter|dimmer|stronger|weaker|older|younger|earlier|later|more|fewer)$/i;

const PREP_CONJ_AFTER_PARTICIPLE_RE =
  /^(?:by|to|from|with|without|into|onto|in|on|at|for|of|as|than|over|under|above|below|through|across|against|between|among|around|toward|towards|during|before|after|until|unless|when|whenever|where|wherever|while|whereas|if|because|although|though|and|or|nor|but|so|yet|per|via|versus|vs)$/i;

const ELECTRICAL_NOUN_AFTER_AMP_RE =
  /^(?:fuse|fuses|circuit|circuits|breaker|breakers|load|loads|power|source|sources|supply|supplies|battery|batteries|charger|chargers|adapter|outlet|outlets|wire|wires|cable|cables|relay|switch|switches|motor|motors|rating|ratings|output|input|draw|flow)$/i;

const MONTH_NAME_RE =
  /^(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?$/i;

const ADVERBIAL_PREP_RE = /^(?:in|on|at|during|after|before|under|over|near|within|through|by|from|since|until)$/i;

const CLAUSE_BREAK_BEFORE_LABEL_RE =
  /^(?:in|on|at|of|for|by|with|from|to|as|into|onto|over|under|near|about|after|before|during|since|until|through|across|between|among|against|without|but|nor|so|yet|is|are|was|were|be|been|has|have|had|does|do|did|shows?|showed|gives?|gave|uses?|used|finds?|found|gets?|got|puts?|sets?|makes?|made|takes?|took|compares?|compared|tests?|tested|assigns?|assigned|measures?|measured|records?|recorded|reports?|reported|lists?|listed|checks?|checked|marks?|marked|plots?|plotted|selects?|selected|chooses?|chose|picks?|picked|labels?|labeled|names?|named|calls?|called|offers?|offered|awards?|awarded)$/i;

const SI_ENGLISH_TITLE_UNITS = new Set(['Pa', 'PA', 'Am', 'As', 'At', 'Da']);
const ENGLISH_AFTER_COLLISION_RE =
  /^(?:the|a|an|one|its|this|that|our|your|their|my|his|her|each|every|some|any|shown|given|follows|well|many|much|high|low|fast|far|long|most|least)$/i;

// Systematic SI prefix × base-unit table so every valid SI case distinction (pm/Pm, nm/Nm, mg/Mg, mL/ML,
// mW/MW, mV/MV, kW/KW, pF/PF, mS/MS, Mbar/mbar, etc.) is preserved without hand-enumerating pairs.
const SI_UNIT_LOWER_SET = (() => {
  const prefixes = ['q', 'r', 'y', 'z', 'a', 'f', 'p', 'n', 'u', 'm', 'c', 'd', 'da', 'h', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y', 'R', 'Q'];
  const bases = ['m', 'g', 's', 'A', 'K', 'mol', 'cd', 'Hz', 'N', 'Pa', 'J', 'W', 'C', 'V', 'F', 'S', 'Wb', 'T', 'H', 'lm', 'lx', 'Bq', 'Gy', 'Sv', 'kat', 'L', 'l', 'M', 'bar', 'cal', 'eV', 'B', 'b', 'bit', 'Wh', 'Ah', 'rad', 'sr'];
  const set = new Set(['hz', 'pa', 'mol', 'cd', 'wb', 'lm', 'lx', 'bq', 'gy', 'sv', 'kat', 'cal', 'ev', 'wh', 'ah', 'db']);
  for (const p of prefixes) {
    for (const b of bases) {
      set.add((p + b).toLowerCase());
    }
  }
  return set;
})();

// Generated SI forms that collide with common English words: preserve case ONLY directly after a numeric value.
const SI_ENGLISH_COLLISIONS = new Set([
  'am', 'an', 'as', 'at', 'us', 'ah', 'ha', 'ma', 'pa', 'em', 'en', 'el', 'fa', 'ta', 'ya',
  'hm', 'dab', 'dam', 'dal', 'dan', 'daw', 'grad', 'rev', 'trad',
]);

const CASE_SENSITIVE_UNIT_OR_CHEM = new Set([
  'pH', 'PH', 'pKa', 'pKb', 'mRNA', 'tRNA', 'rRNA', 'cDNA', 'ATP', 'ADP', 'DNA', 'RNA', 'NADH',
  'Cal', 'cal', 'Co', 'CO', 'Hg', 'HG', 'NO', 'No',
]);

const LABEL_NOUN_BEFORE_A_RE =
  /^(?:option|choice|group|set|point|sample|trial|type|vitamin|part|section|figure|graph|table|source|model|species|strain|class|grade|line|curve|vessel|flask|beaker|tank|solution|substance|compound|element|gene|allele|vector|matrix|angle|side|vertex|node|cell|plant|box|jar|tube|plot|site|region|zone|district|team|student|method|test|case|step|tier|level|stage|phase|series|block|band|channel|port|path|route|lane|branch|arm|end|pole|wire|cable|lead|bulb|resistor|capacitor|diode|switch|coil|lens|mirror|prism|plate|rod|bar|beam|pipe|valve|pump|gear|wheel|lever|pulley|spring|cart|track|tray|rack|shelf|bin|slot|pin|pad|rail|ring|disk|core|ward|wing|hall|room|seat|desk|row|column|panel|card|chip|gate|door|lamp|fan|strand|chain|bond|peak|wave|ray|mode|state|plan|rule|code|form|file|item|task|unit|pair|batch|cohort|station|cabin|lab)$/i;

const VARIABLE_VERB_AFTER_A_RE =
  /^(?:doubles|triples|halves|increases|decreases|rises|falls|drops|grows|shrinks|equals|exceeds|is|was|are|were|has|had|isn't|isn’t|wasn't|wasn’t|aren't|aren’t|weren't|weren’t|hasn't|hasn’t|hadn't|hadn’t|does|doesn't|doesn’t|did|didn't|didn’t|must|mustn't|mustn’t|could|couldn't|couldn’t|should|shouldn't|shouldn’t|would|wouldn't|wouldn’t|shall|cannot|can't|can’t|won't|won’t|remains|stays|becomes|produces|emits|absorbs|reacts|moves|accelerates|varies|depends|represents|denotes|stands|measures|indicates|means|signifies|corresponds|refers|maps|defines|describes|specifies|identifies|determines|controls|governs|affects|influences|limits|bounds|sets|gives|shows|marks|labels|tracks|counts|stores|holds|carries|receives|supplies|delivers|transfers|converts|contains|includes|excludes|requires|uses|takes|gets|reaches|attains|maintains|keeps|loses|gains|changes|shifts|splits|combines|binds|bonds|dissolves|melts|boils|freezes|cools|heats|expands|contracts|rotates|spins|vibrates|oscillates|reflects|refracts|diffuses|flows|drains|fills|opens|closes|starts|stops|begins|ends|occurs|happens|appears|exists|works|acts|behaves|responds|operates|runs|drives|pulls|pushes|lifts|supports|balances|cancels|opposes|attracts|repels|intersects|bisects|touches|crosses|passes|enters|exits|leaves|approaches|connects|links|joins|lies|sits|rests|ranges|spans|extends|stretches|relies|serves|converges|diverges|tends|decays|differs|agrees|matches|conflicts|satisfies|violates|solves|yields|assumes|adopts|lacks|allows|permits|prevents|blocks|causes|triggers|leads|results|contributes|belongs|precedes|follows|outweighs|outnumbers|dominates|replaces|substitutes|and|or|to|vs\.?|versus)$/i;

const AMBIGUOUS_MODAL_AFTER_A_RE = /^(?:can|will|may|might)$/i;

const MATH_VARIABLE_LEAD_TWO_RE =
  /^(?:solve|solving|solved|substitute|substituting|substituted)\s+for$|^(?:value|values|function|ratio|product|sum|difference|derivative|integral|square|root|log|sign|magnitude|slope|graph|plot|meaning|role|unit|units|range|domain)\s+of$/i;

const MATH_VARIABLE_LEAD_ONE_RE = /^(?:isolate|isolating|evaluate|evaluating|differentiate|integrate|let)$/i;

const SINGULAR_NOUN_OR_ADJ_ENDING_S_RE =
  /(?:ous|ss|us|ics)$|^(?:basis|crisis|thesis|hypothesis|synthesis|photosynthesis|analysis|osmosis|mitosis|meiosis|axis|oasis|iris|pelvis|tennis|chassis|debris|trellis|mantis|ibis|gas|bias|canvas|atlas|alias|pancreas|series|species|lens|news|means|corps|chaos|cosmos|pathos|ethos|logos|thermos|headquarters|crossroads|barracks|summons|diabetes|rabies|measles|mumps|rickets|shingles|species|its|this|yes)$/i;

function isThirdPersonSingularVerbOrPluralS(word) {
  if (!word || word.length < 3 || !/^[a-z]+s$/i.test(word)) return false;
  if (SINGULAR_NOUN_OR_ADJ_ENDING_S_RE.test(word)) return false;
  return true;
}

/**
 * Citation, option & feedback normalizer (DET-02, DET-04, and DET-09):
 * folds smart quotes, Unicode minus/en-dash signs, whitespace (preserving Unicode digit-group separators),
 * ordinals (10TH -> 10th), contractions (I'M -> i'm, DON'T -> don't), and ordinary prose capitalization
 * while strictly preserving:
 *   - signed numbers (-12 vs 12), decimals, fractions, exponents, operators (<, >, =, %, ‰)
 *   - single-letter units & math variables (5 m vs 5 M, x vs X, A doubles vs a doubles)
 *   - currency prefixes/codes adjacent to numbers (when preserveIsoCurrency=true for DET-04)
 *   - systematic SI units and chemical formulas (pm vs Pm, mg vs Mg, mL vs ML, Co vs CO, pH vs PH).
 */
export function normalizeCitationText(
  str,
  { preserveIsoCurrency = false, foldStartAmbiguousIso = false, foldEndAmbiguousIso = false } = {}
) {
  const rawStr = String(str ?? '');
  if (!rawStr) return '';

  // O(n) fast path: pure lowercase trimmed single-spaced printable ASCII needs zero transformations
  if (rawStr.charCodeAt(0) > 32 && rawStr.charCodeAt(rawStr.length - 1) > 32) {
    let canonical = true;
    let prevSpace = false;
    for (let i = 0; i < rawStr.length; i += 1) {
      const c = rawStr.charCodeAt(i);
      if (c < 32 || c > 126 || (c >= 65 && c <= 90) || (c === 32 && prevSpace)) {
        canonical = false;
        break;
      }
      prevSpace = c === 32;
    }
    if (canonical) return rawStr;
  }

  const base = rawStr
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2212/g, '-')
    .replace(/(^|[^A-Za-z0-9)\]])\u2013(\s*(?:\d|\.\d))/g, '$1-$2')
    .replace(/(?<!\d)[\u00a0\u202f\u2009\u2007]|[\u00a0\u202f\u2009\u2007](?!\d)/g, ' ')
    .replace(/[ \t\r\n\v\f\u1680\u2000-\u2006\u2008\u200a\u2028\u2029\u205f\u3000\ufeff]+/g, ' ')
    .trim();

  if (!base) return '';

  const tokens = base.split(' ');
  const alphaWords = tokens.map((t) => t.replace(/[^A-Za-z]/g, '')).filter((w) => w.length >= 2);
  const isAllCapsProse = alphaWords.length >= 2 && alphaWords.every((w) => w === w.toUpperCase());

  const normalizeAlphaToken = (tok, prevTok, nextTok, tokIdx = -1, prevPrevTok = '') => {
    // English ordinals (1st/1ST, 2nd/2ND, 3rd/3RD, 4th/4TH, 10th/10TH) and 4-digit decades (1920s/1920S)
    const ord = tok.match(/^([^A-Za-z0-9]*)(\d+(?:,\d{3})*)(st|nd|rd|th)([^A-Za-z0-9]*)$/i);
    if (ord) {
      return `${ord[1]}${ord[2]}${ord[3].toLowerCase()}${ord[4]}`;
    }
    const dec = tok.match(/^([^A-Za-z0-9]*)((?:1[5-9]|20)\d0)(s)([^A-Za-z0-9]*)$/i);
    if (dec) {
      return `${dec[1]}${dec[2]}s${dec[4]}`;
    }

    const m = tok.match(/^([^A-Za-z0-9]*)([A-Za-z]+(?:'[A-Za-z]+)?)([^A-Za-z0-9]*)$/);
    if (!m) return tok;
    const [, lead, word, trail] = m;
    const baseWord = word.includes("'") ? word.slice(0, word.indexOf("'")) : word;
    const baseLower = baseWord.toLowerCase();

    // Preserve country-prefixed currency tokens (e.g. CA$, US$, A$, R$)
    if (!word.includes("'") && word.length <= 2 && /^[A-Z]+$/.test(word) && trail && CURRENCY_CHAR_RE.test(trail[0])) {
      return tok;
    }

    // Preserve uppercase ISO-4217 currency codes & Rs. when adjacent to a numeric expression (DET-04 only),
    // using strictly O(n) trailing strip and grammatical disambiguation for English-word codes (ALL/TRY/TOP).
    if (
      preserveIsoCurrency &&
      !word.includes("'") &&
      (ISO_CURRENCY_CODES.has(word) || (word === 'Rs' && (!trail || trail === '.')))
    ) {
      const prevStripped = stripTrailingChars(prevTok, '.,;:!?%‰°');
      const prevHasNum = prevStripped.length > 0 && isAsciiDigit(prevStripped[prevStripped.length - 1]);
      const nextNextTok = tokIdx >= 0 ? tokens[tokIdx + 2] || '' : '';
      const nextIsSignNum = /^[-−–+±∓]+$/.test(nextTok) && /\d/.test(nextNextTok);
      const nextHasNum = /\d/.test(nextTok) || nextIsSignNum;
      if (prevHasNum) {
        return tok;
      }
      if (nextHasNum) {
        if (!AMBIGUOUS_ISO_CURRENCY_CODES.has(word)) {
          return tok;
        }
        // Walk past optional sign and grouped numeric tokens (e.g. "TRY 2 750 for admission") to inspect the following word
        let afterIdx = tokIdx >= 0 ? tokIdx + 1 : -1;
        let scanEndIdx = afterIdx;
        if (afterIdx !== -1) {
          if (afterIdx < tokens.length && /^[-−–+±∓]+$/.test(tokens[afterIdx])) {
            afterIdx += 1;
            scanEndIdx = afterIdx;
          }
          let numConsumed = 0;
          while (afterIdx < tokens.length && numConsumed < 6) {
            const rawT = tokens[afterIdx];
            const cleanT = stripTrailingChars(rawT, '.,;:!?)');
            if (!cleanT || !/^\d[\d,._'’\u00a0\u202f\u2009\u2007%‰°]*$/.test(cleanT)) break;
            const endedSentence = cleanT.length < rawT.length;
            afterIdx += 1;
            scanEndIdx = afterIdx;
            numConsumed += 1;
            if (endedSentence) {
              afterIdx = -1;
              break;
            }
          }
        }
        const isStartEdge = tokIdx === 0;
        const isEndEdge = scanEndIdx >= tokens.length;
        if ((foldStartAmbiguousIso && isStartEdge) || (foldEndAmbiguousIso && isEndEdge)) {
          return `${lead}${word.toLowerCase()}${trail}`;
        }
        const prevCleanWord = prevTok.replace(/[^A-Za-z]/g, '');
        const afterCleanWord = afterIdx >= 0 && afterIdx < tokens.length ? tokens[afterIdx].replace(/[^A-Za-z]/g, '') : '';
        if (isAmbiguousIsoCurrencyGrammar(word, prevCleanWord, afterCleanWord)) {
          return tok;
        }
      }
    }

    // Single-letter tokens & first-person contractions (I'm/I'M, I'll/I'LL, I've/I'VE, I'd/I'D)
    if (baseWord.length === 1) {
      if (word.includes("'") && /^I'(?:m|ll|ve|d)$/i.test(word)) {
        return `${lead}${word.toLowerCase()}${trail}`;
      }
      if (!word.includes("'") && word === 'A') {
        const prevClean = prevTok.replace(/[^A-Za-z0-9]/g, '');
        const prevPrevClean = prevPrevTok.replace(/[^A-Za-z0-9]/g, '');
        let hasPrecedingDeterminer = false;
        if (LABEL_NOUN_BEFORE_A_RE.test(prevClean)) {
          if (
            DETERMINER_BEFORE_LABEL_RE.test(prevPrevClean) ||
            ORDINAL_BEFORE_LABEL_RE.test(prevPrevClean) ||
            /(?:'s|s')$/i.test(prevPrevTok)
          ) {
            hasPrecedingDeterminer = true;
          } else if (tokIdx >= 3) {
            // Scan back through up to 5 pre-modifiers (allowing coordinated adjectives like "the red and blue team"
            // or "the red, white, and blue team"), stopping at sentence punctuation, clause verbs/prepositions,
            // commas immediately before the label noun ("In the lab, Group A"), or "and"/"or" directly before it.
            let sawInternalComma = false;
            for (let step = 2; step <= 6 && tokIdx - step >= 0; step += 1) {
              const t = tokens[tokIdx - step] || '';
              const tc = t.replace(/[^A-Za-z0-9]/g, '');
              if (step > 2 && (DETERMINER_BEFORE_LABEL_RE.test(tc) || /(?:'s|s')$/i.test(t))) {
                const beforeDet = (tokens[tokIdx - step - 1] || '').replace(/[^A-Za-z]/g, '');
                if (!sawInternalComma || !ADVERBIAL_PREP_RE.test(beforeDet)) {
                  hasPrecedingDeterminer = true;
                }
                break;
              }
              if (!t || /[.;:!?()[\]]$/.test(t) || CLAUSE_BREAK_BEFORE_LABEL_RE.test(tc)) {
                break;
              }
              if (t.endsWith(',')) {
                if (step === 2) break;
                sawInternalComma = true;
              }
              if (step === 2 && /^(?:and|or)$/i.test(tc)) {
                break;
              }
            }
          }
        }
        const isLabelFrame =
          LABEL_NOUN_BEFORE_A_RE.test(prevClean) &&
          !hasPrecedingDeterminer &&
          !(tokIdx === 1 && IMPERATIVE_LABEL_COLLISION_RE.test(prevClean));
        const nextStripped = nextTok.replace(/^[^A-Za-z0-9]+/, '');
        const nextAlpha = /\d/.test(nextTok) ? '' : nextTok.replace(/[^A-Za-z]/g, '');
        // "5 A" / "a 2 A battery" / "a 4 A DC motor" (amperes) stay distinct, while numbered entities (including
        // coordinated lists and ranges like "Give Group 2 a battery", "Give group 3 a current meter", "Give team 4
        // a DC motor", "Give groups 1 through 4 a point", "Give teams 3 to 5 a bonus", "Give Room 2B a key") and
        // historical years/dates/decades ("In 1066", "On 8 May 1945", "On June 15, 1215", "In the 1920s") fold A -> a.
        const prevCleanInt = prevTok.replace(/[,;:]$/, '');
        const prevIsEntityCode = /^#?[1-9]\d{0,3}[A-Za-z]?(?:[-–][1-9]\d{0,3}[A-Za-z]?)?$/.test(prevCleanInt);
        const prevIsYear = /^[1-9]\d{2,3}(?:[-–][1-9]\d{2,3})?$/.test(prevCleanInt);
        const prevIsDecade = /^(?:1[5-9]|20)\d0s$/i.test(prevCleanInt);
        const prevIsClockTime = /^\d{1,2}:\d{2}(?::\d{2})?$/.test(prevCleanInt);
        const prevPrevAlpha = prevPrevTok.replace(/[^A-Za-z]/g, '');
        const prevPrevPrevAlpha = tokIdx >= 3 ? (tokens[tokIdx - 3] || '').replace(/[^A-Za-z]/g, '') : '';
        const nextBlockedPureGrammar = Boolean(nextAlpha && AMP_PURE_GRAMMAR_BLOCK_RE.test(nextAlpha));
        const nextBlockedForAnyAmp = Boolean(nextAlpha && AMP_FOLLOW_BLOCK_RE.test(nextAlpha));
        const nextIsElectricalNoun = Boolean(nextAlpha && ELECTRICAL_NOUN_AFTER_AMP_RE.test(nextAlpha));

        // Walk back through coordinated/range entity numbers ("teams 3 and 4", "groups 1 through 4", "teams 3 to 5")
        let entityNounBeforeNum = prevPrevAlpha;
        if (prevIsEntityCode && tokIdx >= 2) {
          let k = tokIdx - 2;
          let steps = 0;
          while (k >= 0 && steps < 6) {
            const tk = (tokens[k] || '').replace(/[,;:]$/, '');
            if (/^(?:and|or|&|to|through|thru)$/i.test(tk) || /^#?[1-9]\d{0,3}[A-Za-z]?(?:[-–][1-9]\d{0,3}[A-Za-z]?)?$/.test(tk)) {
              k -= 1;
              steps += 1;
              continue;
            }
            entityNounBeforeNum = tk.replace(/[^A-Za-z]/g, '');
            break;
          }
          if (k < 0) entityNounBeforeNum = '';
        }

        const isNumberedEntity =
          !nextBlockedPureGrammar &&
          prevIsEntityCode &&
          entityNounBeforeNum.length >= 2 &&
          /^[A-Za-z]+$/.test(entityNounBeforeNum) &&
          !LABEL_NON_ENTITY_PREV_RE.test(entityNounBeforeNum);
        const isDateAfterMonth =
          prevIsYear &&
          (MONTH_NAME_RE.test(prevPrevAlpha) ||
            (/^[1-3]?\d,?$/.test(prevPrevTok) && MONTH_NAME_RE.test(prevPrevPrevAlpha)));
        const isTemporalYear =
          !nextBlockedForAnyAmp &&
          !nextIsElectricalNoun &&
          ((prevIsYear && (TEMPORAL_PREP_BEFORE_YEAR_RE.test(prevPrevAlpha) || isDateAfterMonth)) ||
            prevIsDecade ||
            prevIsClockTime);
        const prevIsMeasuredAmp = /\d/.test(prevTok) && !isNumberedEntity && !isTemporalYear;
        const nextIsLabelPrepInMixedCase =
          !isAllCapsProse &&
          Boolean(
            nextAlpha &&
              (PREPOSITION_AFTER_LABEL_A_RE.test(nextAlpha) ||
                (nextAlpha.toLowerCase() === 'once' && !nextTok.includes('-')))
          );
        const nextNextTokRaw = tokIdx >= 0 ? tokens[tokIdx + 2] || '' : '';
        const nextNextAlpha = nextNextTokRaw.replace(/[^A-Za-z]/g, '');
        const nextEndsClause = /[.,;:!?)]$/.test(nextTok) || !nextNextTokRaw;
        const nextNextIsPrepConjOrVar =
          Boolean(nextNextAlpha && PREP_CONJ_AFTER_PARTICIPLE_RE.test(nextNextAlpha)) ||
          /^[B-HJ-Z]$/.test(nextNextTokRaw.replace(/[.,;:!?)]+$/, ''));
        const nextIsLyAdverbAfterLabel =
          !isAllCapsProse &&
          Boolean(nextAlpha && nextAlpha.length >= 4 && /ly$/i.test(nextAlpha) && !NOUN_ENDING_LY_RE.test(nextAlpha)) &&
          (nextEndsClause || nextNextIsPrepConjOrVar);
        const nextIsParticipleOrRelAfterLabel =
          !isAllCapsProse &&
          Boolean(nextAlpha && LABEL_POST_PARTICIPLE_OR_REL_RE.test(nextAlpha)) &&
          (nextEndsClause || nextNextIsPrepConjOrVar);
        const nextIsDirectionalAfterLabel =
          !isAllCapsProse &&
          Boolean(nextAlpha && DIRECTION_PARTICLE_AFTER_LABEL_RE.test(nextAlpha)) &&
          (MOTION_OR_MATH_VERB_BEFORE_LABEL_RE.test(prevClean) ||
            (nextEndsClause && !/^(?:in|over|back)$/i.test(nextAlpha)) ||
            /^(?:by|to|from|along|toward|towards|into|onto|across|through|past|near|until|before|after|when|while)$/i.test(
              nextNextAlpha
            ));
        const nextIsObjectComplementAfterLabel =
          !isAllCapsProse &&
          OBJECT_COMPLEMENT_VERB_BEFORE_LABEL_RE.test(prevClean) &&
          Boolean(nextAlpha && OBJECT_COMPLEMENT_ADJ_AFTER_LABEL_RE.test(nextAlpha)) &&
          (nextEndsClause || nextNextIsPrepConjOrVar);
        const nextIsAuxQuestionLabel =
          !isAllCapsProse &&
          (tokIdx === 1 || /[.,;:!?]$/.test(prevPrevTok)) &&
          AUX_INVERSION_BEFORE_LABEL_RE.test(prevClean) &&
          Boolean(nextAlpha && BARE_VERB_OR_PRED_AFTER_INVERSION_RE.test(nextAlpha));
        const nextIsJustPrepOrOrdAfterLabel =
          !isAllCapsProse &&
          ((nextAlpha.toLowerCase() === 'just' && JUST_PREP_ADV_FOLLOW_RE.test(nextNextAlpha)) ||
            (/^(?:opposite|given)$/i.test(nextAlpha) &&
              /^(?:the|this|that|these|those|its|each|every|both|all|any|our|your|their)$/i.test(nextNextAlpha)) ||
            (/^(?:first|last)$/i.test(nextAlpha) &&
              /^(?:and|or|then|before|after|while|when|if|so)$/i.test(nextNextAlpha)));
        const nextIsModalVerbAfterLabel =
          !isAllCapsProse &&
          Boolean(nextAlpha && AMBIGUOUS_MODAL_AFTER_A_RE.test(nextAlpha)) &&
          nextTok !== 'May' &&
          !/^(?:of|to|with|from|for|in|on|at)$/i.test(nextNextAlpha);
        const prevTwoAlpha = prevPrevAlpha && prevClean ? `${prevPrevAlpha} ${prevClean}` : '';
        const isMathVariableLead =
          !isAllCapsProse &&
          (MATH_VARIABLE_LEAD_TWO_RE.test(prevTwoAlpha) || MATH_VARIABLE_LEAD_ONE_RE.test(prevClean));
        const nextIsTerminalAdverb =
          !isAllCapsProse &&
          Boolean(
            nextAlpha &&
              /^(?:first|next|last|alone|instead|here|there|now|then|only|too|directly|separately|individually|together)$/i.test(
                nextAlpha
              )
          ) &&
          (/[.,;:!?)]$/.test(nextTok) || !nextNextAlpha);
        const nextIsVerbEndingInS =
          !isAllCapsProse && isThirdPersonSingularVerbOrPluralS(nextAlpha);
        if (
          !prevIsMeasuredAmp &&
          !isLabelFrame &&
          !nextIsLabelPrepInMixedCase &&
          !nextIsLyAdverbAfterLabel &&
          !nextIsParticipleOrRelAfterLabel &&
          !nextIsDirectionalAfterLabel &&
          !nextIsObjectComplementAfterLabel &&
          !nextIsAuxQuestionLabel &&
          !nextIsJustPrepOrOrdAfterLabel &&
          !nextIsModalVerbAfterLabel &&
          !isMathVariableLead &&
          !nextIsTerminalAdverb &&
          !nextIsVerbEndingInS &&
          nextTok &&
          !/^[=<>≤≥≈≠]/.test(nextTok) &&
          !/^[=<>+\-*/^≤≥≈≠±]+$/.test(nextTok) &&
          !(nextAlpha && VARIABLE_VERB_AFTER_A_RE.test(nextAlpha)) &&
          (/^[A-Za-z]{2,}/.test(nextStripped) || /^\d/.test(nextStripped))
        ) {
          return `${lead}a${trail}`;
        }
      }
      return tok;
    }

    // Preserve explicit case-sensitive chemical/biological symbols (Co/CO, Hg/HG, NO/No, pH/PH, Cal/cal, etc.)
    if (CASE_SENSITIVE_UNIT_OR_CHEM.has(baseWord)) {
      if (
        !word.includes("'") &&
        (word === 'No' || word === 'NO') &&
        /^[A-Za-z]{2,}$/.test(nextTok.replace(/[^A-Za-z]/g, '')) &&
        !/^(?:gas|molecule|molecules|concentration|oxide|level|levels)$/i.test(nextTok.replace(/[^A-Za-z]/g, ''))
      ) {
        return `${lead}no${trail}`;
      }
      return tok;
    }

    // Preserve mixed-case chemical/biological/SI formulas (e.g. NaCl, CaCO3, pH's, aS, aT, pA, uS)
    if (/[a-z][A-Z]/.test(baseWord)) {
      return tok;
    }

    // Preserve systematic SI unit symbols (pm/Pm, nm/Nm, mg/Mg, mL/ML, kW/KW, etc.);
    // English-word collisions (as/at/an/am/us/pa) only preserve genuine Title-Case/PA units when not in prose phrases ("5 as the base")
    if (!word.includes("'") && SI_UNIT_LOWER_SET.has(baseLower)) {
      if (!SI_ENGLISH_COLLISIONS.has(baseLower)) {
        return tok;
      }
      const prevIsNumeric = /\d[²³⁴⁵⁶⁷⁸⁹%‰°]?$/.test(prevTok);
      const nextCleanAlpha = nextTok.replace(/[^A-Za-z]/g, '');
      if (
        prevIsNumeric &&
        SI_ENGLISH_TITLE_UNITS.has(baseWord) &&
        !(nextCleanAlpha && ENGLISH_AFTER_COLLISION_RE.test(nextCleanAlpha))
      ) {
        return tok;
      }
    }

    // Preserve ambiguous 2-letter element names when followed by a chemistry noun ("In gas", "At atom", "Be metal", "He gas")
    if (
      !word.includes("'") &&
      (word === 'He' || word === 'In' || word === 'At' || word === 'As' || word === 'Be') &&
      /^(?:gas|metal|atom|atoms|ion|ions|vapor|oxide|isotope|solid|liquid)$/i.test(nextTok.replace(/[^A-Za-z]/g, ''))
    ) {
      return tok;
    }

    return `${lead}${word.toLowerCase()}${trail}`;
  };

  const out = tokens.map((tok, idx) => {
    const prevPrevTok = tokens[idx - 2] || '';
    const prevTok = tokens[idx - 1] || '';
    const nextTok = tokens[idx + 1] || '';
    if (tok.includes('-') && /[A-Za-z0-9]-[A-Za-z]/.test(tok)) {
      return tok
        .split('-')
        .map((part, pIdx, arr) =>
          normalizeAlphaToken(
            part,
            pIdx === 0 ? prevTok : arr[pIdx - 1],
            pIdx === arr.length - 1 ? nextTok : arr[pIdx + 1],
            -1,
            pIdx === 0 ? prevPrevTok : ''
          )
        )
        .join('-');
    }
    if (tok.includes('/') && /[A-Za-z0-9]\/[A-Za-z0-9]/.test(tok)) {
      return tok
        .split('/')
        .map((part, pIdx, arr) =>
          normalizeAlphaToken(
            part,
            pIdx === 0 ? prevTok : arr[pIdx - 1],
            pIdx === arr.length - 1 ? nextTok : arr[pIdx + 1],
            -1,
            pIdx === 0 ? prevPrevTok : ''
          )
        )
        .join('/');
    }
    return normalizeAlphaToken(tok, prevTok, nextTok, idx, prevPrevTok);
  });

  return out.join(' ');
}

export function stripTrailingPeriods(s) {
  let end = s.length;
  while (end > 0 && s.charCodeAt(end - 1) === 46) {
    end -= 1;
  }
  return s.slice(0, end).trim();
}

/**
 * Option equality normalizer for DET-02:
 * unified with normalizeCitationText so sentence-case, Title Case, ALL-CAPS, hyphenated prose,
 * and leading short verbs (Use/Add/Re-read) fold identically while preserving science/SI/chemistry
 * symbols (Co/CO, 5 m/5 M, mg/Mg, pH/PH, Cal/cal, Mbar/mbar, He gas/he gas, A doubles/a doubles, NO/No, Hg/HG)
 * and mathematical operators (x > 5 vs x < 5, -3 vs 3, 50% vs 50).
 */
export function normalizeOptionForEquality(opt) {
  let s = String(opt ?? '')
    .replace(/(\d\s*)\u2013(\s*\d)/g, '$1-$2')
    .trim();
  s = stripTrailingPeriods(s);
  if (!s) return '';
  s = normalizeCitationText(s, { preserveIsoCurrency: false });
  s = s.replace(/\s*(=|\+|<=|>=|<>|!=|<|>|≤|≥|≠|×|÷)\s*/g, '$1');
  // Fold leading-zero decimals (.5 <-> 0.5, -.5 <-> -0.5)
  s = s.replace(/(?<![\d.])\.(\d+)/g, '0.$1');
  // Canonicalize spacing between numbers and measurement/SI units while preserving unit case
  // so 5 mg <-> 5mg and 5 m <-> 5m collapse while 5 m != 5 M and 5 mg != 5 Mg remain distinct.
  s = s.replace(
    /(\d)\s*(mg|Mg|mcg|ug|µg|kg|ng|pg|mL|ml|dL|uL|µL|cm|mm|km|nm|um|µm|pm|ms|ns|us|µs|Hz|kHz|MHz|GHz|mV|kV|mA|kA|kW|MW|GW|kJ|MJ|kcal|cal|Cal|mol|mmol|umol|µmol|Pa|kPa|MPa|mbar|Mbar|atm|psi|kbps|Mbps|Gbps|KB|MB|GB|TB|oz|lbs?|ft|yd|mi)(?![A-Za-z0-9])/g,
    '$1 $2'
  );
  s = s.replace(/(\d)\s*(m|M|g|L|s|S|V|W|J|N|K|Ω)(?=$|[\s/.,;:)%\]])/g, '$1 $2');
  return stripTrailingPeriods(s);
}

export function stripTags(str) {
  return String(str ?? '')
    .replace(/<[^<>]{1,120}>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(str) {
  const clean = stripTags(str);
  return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
}

export function hasAtLeastWords(str, minWords) {
  const s = String(str ?? '');
  if (s.indexOf('<') !== -1) return countWords(s) >= minWords;
  let words = 0;
  let inWord = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    const ws =
      c === 32 ||
      c === 9 ||
      c === 10 ||
      c === 13 ||
      c === 12 ||
      c === 11 ||
      c === 160 ||
      (c >= 0x2000 && c <= 0x200a) ||
      c === 0x2028 ||
      c === 0x2029 ||
      c === 0x202f ||
      c === 0x205f ||
      c === 0x3000 ||
      c === 0xfeff ||
      c === 0x1680;
    if (ws) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      words += 1;
      if (words >= minWords) return true;
    }
  }
  return false;
}

function hasInlineMarkdownTable(text) {
  const s = String(text ?? '');
  if (s.indexOf('|') === -1) return false;
  let pipeRows = 0;
  let lineStart = 0;
  while (lineStart <= s.length) {
    const nl = s.indexOf('\n', lineStart);
    const lineEnd = nl === -1 ? s.length : nl;
    if (s.indexOf('|', lineStart) !== -1 && s.indexOf('|', lineStart) < lineEnd) {
      if (/^\s*\|[^|\n]+\|[^|\n]+\|/.test(s.slice(lineStart, lineEnd))) {
        pipeRows += 1;
        if (pipeRows >= 2) return true;
      }
    }
    if (nl === -1) break;
    lineStart = nl + 1;
  }
  return false;
}

export function hasStructuredTable(text) {
  const s = String(text ?? '');
  if (!s) return false;
  if (hasInlineMarkdownTable(s)) return true;
  if (s.indexOf('\n') === -1) return false;
  let tabRows = 0;
  let colRows = 0;
  let lineStart = 0;
  while (lineStart <= s.length) {
    const nl = s.indexOf('\n', lineStart);
    const lineEnd = nl === -1 ? s.length : nl;
    const line = s.slice(lineStart, lineEnd).trim();
    if (line) {
      if (line.includes('\t') && line.split('\t').filter((c) => c.trim()).length >= 2) {
        tabRows += 1;
        if (tabRows >= 2) return true;
      }
      if (/\S\s{2,}\S/.test(line)) {
        colRows += 1;
        if (colRows >= 2) return true;
      }
    }
    if (nl === -1) break;
    lineStart = nl + 1;
  }
  return false;
}

