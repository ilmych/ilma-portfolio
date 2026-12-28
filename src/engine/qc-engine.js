/**
 * Deterministic EdTech Assessment Verification Engine and Pool Diversity Analyzer.
 * Pure ES module with zero DOM dependencies: runs identically in browser and Node tests.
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

const ISO_CURRENCY_CODES = new Set([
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
const AMBIGUOUS_ISO_CURRENCY_CODES = new Set(['ALL', 'TRY', 'TOP', 'CUP', 'PEN', 'BOB', 'MAD', 'GEL', 'MOP']);

const ISO_CURRENCY_AFTER_NUM_OK_RE =
  /^(?:for|per|at|in|on|to|from|by|with|of|each|total|annually|monthly|weekly|daily|more|less|extra|or|and|but|as|if|when|while|before|after|during|since|until|was|is|were|are|will|would|can|could|may|might|million|billion|thousand|hundred|k|m|only|plus|minus|apiece|instead|rather|compared|versus|vs|toward|towards|into|over|under|above|below|across|within|without|between|through|around|about|roughly|approximately|last|next|this|that|every|today|yesterday|overall|combined|online|upfront|already|nearly|almost|exactly|still|then|now|here|there|which|where|whose|because|although|despite|unless|whether|including|excluding|following|according)$/i;

const AMBIGUOUS_ISO_ENGLISH_PREV_RE = {
  ALL: /^(?:count|of|sum|add|list|check|include|select|use|mark|keep|drop|test|compare|show|plot|rank|sort|find|read|see|review|examine|consider|among|across)$/i,
  TOP: /^(?:the|a|an|this|that|its|their|our|your|my|his|her)$/i,
  CUP: /^(?:a|an|the|this|that|each|every)$/i,
  PEN: /^(?:a|an|the|this|that|each|every)$/i,
  GEL: /^(?:a|an|the|this|that|each|every)$/i,
  MOP: /^(?:a|an|the|this|that|each|every)$/i,
};

function isAmbiguousIsoCurrencyGrammar(code, prevWord, afterWord) {
  const prevGuard = AMBIGUOUS_ISO_ENGLISH_PREV_RE[code];
  if (prevGuard && prevWord && prevGuard.test(prevWord)) return false;
  if (afterWord && !ISO_CURRENCY_AFTER_NUM_OK_RE.test(afterWord)) return false;
  return true;
}

function stripTrailingChars(s, charSet) {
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

function stripTrailingPeriods(s) {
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
  return stripTrailingPeriods(s);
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

function hasAtLeastWords(str, minWords) {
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

function hasStructuredTable(text) {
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

const UNICODE_HSPACE_RE = /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\r\v\f\t ]+/g;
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
    /\b(?:TODO|TBD|FIXME)\s*:|\b(?:TBD|FIXME)\b|(?<!\b(?:Chapter|Part|Section|Super\s+Bowl|Volume|Act|Book|Title)\s+)\bXXX\b|\bTODO\s+(?:add|insert|fill|fix|replace|update|write|verify|check|complete|standard|link|citation)\b/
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
  '(?:passage|excerpt|article|text|poem|speech|letter|story|narrative|account|document|source|summary|discharge(?:\\s+summary)?|(?:clinical|progress|case|visit|patient)\\s+note|(?<!\\b(?:class|field|margin|teacher\'?s?|student\'?s?|our|my|your|their|his|her)\\s+)note(?!\\s+that\\b)|chart(?!\\s+on\\s+the\\s+(?:classroom\\s+|lab\\s+)?wall\\b)|policy|contract|agreement|clause|ruling|court|opinion|statute|brief|memo|guideline|protocol|filing|record|documentation|specification|paragraph|sentences?|stanzas?|verses?|lines?\\s+\\d+(?:\\s*[-–]\\s*\\d+)?|(?:first|second|third|fourth|fifth|last|final|opening|closing|next|previous|preceding|following)\\s+(?:line|sentence|paragraph|stanza|verse|section)|section(?:\\s+\\d+(?:\\.\\d+)*)?|table|study|experiment|report|author|narrator|speaker|writer|poet|historian|scientist|researcher|essay|editorial|diary|journal|memoir|transcript|chapter|introduction|conclusion)';

const INTERNAL_SOURCE_NOUN_RE =
  /\b(?:passage|excerpt|article|text|poem|speech|letter|story|narrative|account|document|source|summary|discharge|chart(?!\s+on\s+the\s+(?:classroom\s+|lab\s+)?wall\b)|policy|contract|agreement|clause|ruling|court|opinion|statute|brief|memo|guideline|protocol|filing|documentation|specification|paragraph|lines?|section|table|study|experiment|report|author|narrator|speaker|historian|scientist|researcher|writer|poet|sentences?|stanzas?|verses?|caption|footnote|heading|introduction|conclusion|entr(?:y|ies)|records?|quote|columns?|rows?|timeline|transcript|diary|journal|memoir|essay|editorial|chapter)\b/i;

const META_ABSENCE_NO_CORE =
  'no(?:\\s+(?:such|other|further|additional|extra|more|new|direct|explicit|specific|clear|actual|real|valid|solid|strong|textual|supporting|relevant|exact|corresponding)){0,2}\\s+(?:mention|evidence|references?|description|account|discussion|summary|explanation|example|illustration|hint|clue|suggestion|assertion|information|details?|proof|reason|figure|number|value|rate|amount|count|total|limit|record|data|claim|quote|quotation|statement|word|words|phrase|phrases|line|lines|trace|sign|indication|support|basis|source)';

const PASSAGE_NOUN_RE = new RegExp(`\\b${SOURCE_NOUN_PATTERN}\\b`, 'i');
const PRE_QUOTE_PREP_RE = new RegExp(
  `\\b(?:as\\s+per|per|under|in|from|according\\s+to|citing|quoting|as\\s+stated\\s+in)(?:\\s+(?:the|this))?(?:\\s+[a-z0-9'’.-]+){0,4}\\s+${SOURCE_NOUN_PATTERN}\\b`,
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

function isAsciiLetter(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isSibilantEndChar(ch) {
  return ch === 's' || ch === 'S' || ch === 'z' || ch === 'Z' || ch === 'x' || ch === 'X';
}

function isPossessiveQuoteShape(raw, idx) {
  const ch = raw[idx];
  if (ch !== "'" && ch !== '’') return false;
  if (idx < 2 || idx + 1 >= raw.length) return false;
  return isSibilantEndChar(raw[idx - 1]) && isAsciiLetter(raw[idx - 2]) && isSpaceChar(raw[idx + 1]);
}

function readWordAfterSpaces(raw, startIdx) {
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

  const results = [];
  for (const c of disjoint) {
    if (!c.attributed) {
      if (c.text.length < minLen || c.text.length > 1200) continue;
      results.push(
        withMeta
          ? { text: c.text, rawText: c.rawText, attributed: false, field: c.field, tooShort: false }
          : c.text
      );
    } else {
      const verifiableShort = c.text.length >= 2 || /\d/.test(c.text) || isVulgarFractionChar(c.text[0]);
      results.push(
        withMeta
          ? { text: c.text, rawText: c.rawText, attributed: true, field: c.field, tooShort: !verifiableShort }
          : c.text
      );
    }
  }

  return results;
}

const CURRENCY_CHAR_RE = /^\p{Sc}$/u;

function isAsciiDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isAsciiUpper(ch) {
  return ch >= 'A' && ch <= 'Z';
}

function isAsciiAlnum(ch) {
  return (ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isSpaceChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code === 32 || code === 9 || code === 10 || code === 13 || code === 11 || code === 12) return true;
  return code >= 0xa0 && /\s/.test(ch);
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

function isVulgarFractionChar(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 0x00bc && code <= 0x00be) || (code >= 0x2150 && code <= 0x215e);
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
function extractQuotedSpansCached(text, field) {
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
function lookupDet04Cached(stemQuotes, ratQuotes, passage) {
  for (let i = _det04CheckCache.length - 1; i >= 0; i -= 1) {
    const e = _det04CheckCache[i];
    if (e.stemQuotes === stemQuotes && e.ratQuotes === ratQuotes && e.passage === passage) {
      return promoteLru(_det04CheckCache, i).check;
    }
  }
  return null;
}
function storeDet04Cached(stemQuotes, ratQuotes, passage, check) {
  if (_det04CheckCache.length >= LARGE_CACHE_SLOTS) _det04CheckCache.shift();
  _det04CheckCache.push({ stemQuotes, ratQuotes, passage, check });
}

const _placeholderCache = [];
function findPlaceholderLeakCached(text, opts = {}) {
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
function findExternalAssetReferencesCached(text, opts = {}) {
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

/**
 * Evaluates an array of attributed quotes against rawPassage in linear time
 * O(|passage| + sum(|quotes|) * log P), preserving exact raw spacing, signed numbers,
 * grouped digits, operators, case-sensitive units, and every non-empty ellipsis segment.
 */
function evaluateCitationsBatch(rawQuotes, rawPassage) {
  const passage = String(rawPassage ?? '');
  if (!passage || !rawQuotes.length) {
    return rawQuotes.map(() => ({ matched: false, mode: 'none' }));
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
  const results = uniqueRaw.map(() => ({ matched: false, mode: 'none' }));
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
      runCompiledAhoCorasick(compiledExact, passage, rawBounds, null, null, (pIdx, start, len, setActive) => {
        if (donePat[pIdx]) {
          setActive(pIdx, false);
          return;
        }
        if (!hasSafeCitationBoundaries(passage, start, len, rawBounds)) return;
        donePat[pIdx] = 1;
        for (const uid of exactPatToUids[pIdx]) {
          results[uid] = { matched: true, mode: 'exact' };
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
            for (let k = 0; k < sList.length; k += 1) {
              const uid = sList[k];
              if (!results[uid].matched) {
                results[uid] = { matched: true, mode: 'normalized' };
              }
            }
            singleWaiters.delete(pIdx);
          }

          if (eList) {
            const end = start + len;
            const remaining = [];
            for (let k = 0; k < eList.length; k += 1) {
              const entry = eList[k];
              const { st, step } = entry;
              if (st.cursor !== step) continue;
              if (start >= st.minStart) {
                st.cursor += 1;
                st.minStart = end;
                if (st.cursor >= st.partChoices.length) {
                  results[st.uid] = { matched: true, mode: 'excerpt' };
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

  const out = quoteToUid.map((uid) => results[uid]);
  if (passage.length >= LARGE_CACHE_THRESHOLD || rawQuotes.length >= 16) {
    if (_batchCitationCache.length >= LARGE_CACHE_SLOTS) _batchCitationCache.shift();
    _batchCitationCache.push({ passage, quotes: rawQuotes.slice(), out });
  }
  return out;
}

/**
 * Verifies a single quoted span against rawPassage using the exact same linear matcher as DET-04.
 * Returns { matched: boolean, mode: 'exact' | 'normalized' | 'excerpt' | 'none' }.
 */
export function verifyCitationMatch(quoteText, passageText) {
  return evaluateCitationsBatch([quoteText], passageText)[0];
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
      if (keyRatio > 1.35 && keyEntry.n - meanDist >= 4) {
        const msg = `Keyed option ${correctKey} (${keyEntry.n} words) is ${keyRatio.toFixed(2)}× the mean distractor length (${meanDist.toFixed(1)} words): length-cueing violation (limit ≤ 1.35×).`;
        issues.push(msg);
        fieldIssues.push({ field: `opt-${correctKey}`, message: msg });
      }
      if (distRatio > 1.5 && longestDist.n - keyEntry.n >= 5) {
        const msg = `Distractor ${longestDist.k} (${longestDist.n} words) is ${distRatio.toFixed(2)}× the keyed answer (${keyEntry.n} words): non-parallel option length (limit ≤ 1.50×).`;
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
          ? `Option-length asymmetry detected (key ${correctKey}: ${keyEntry.n} words vs. ${meanDist.toFixed(1)}-word distractor average).`
          : `Balanced option lengths: key ${correctKey} is ${keyEntry.n} words vs. ${meanDist.toFixed(1)}-word distractor average (${keyRatio.toFixed(2)}×).`,
        evidence: issues,
        fieldIssues,
      });
    }
  }

  // DET-04: Grounded Passage Citations
  {
    const stemQuotes = extractQuotedSpansCached(stem, 'stem');
    const ratQuotes = extractQuotedSpansCached(rationale, 'rationale');
    const cachedDet04 =
      (passage.length >= LARGE_CACHE_THRESHOLD || stemQuotes.length + ratQuotes.length >= 16)
        ? lookupDet04Cached(stemQuotes, ratQuotes, passage)
        : null;
    if (cachedDet04) {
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
        const evaluated = verifiableQuotes.map((q, idx) => ({
          q,
          match: batchMatches[idx],
        }));
        const ungrounded = evaluated.filter((e) => !e.match.matched);
        const failed = ungrounded.length > 0;

        let summary;
        const fieldIssues = [];
        if (failed) {
          summary = `${ungrounded.length} attributed quote${ungrounded.length === 1 ? ' was' : 's were'} not found in the attached passage.`;
          fieldIssues.push({ field: 'passage', message: summary });
          for (const e of ungrounded) {
            fieldIssues.push({
              field: e.q.field || 'rationale',
              message: `Not found in passage: "${e.q.rawText}"`,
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
          evidence: ungrounded.map((e) => `Not found in passage (${e.q.field || 'item'}): "${e.q.rawText}"`),
          fieldIssues,
        };
      }
      if (passage.length >= LARGE_CACHE_THRESHOLD || stemQuotes.length + ratQuotes.length >= 16) {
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
      const assertions = extractAssertedOptionLettersCached(rationale);
      const confirmsKey = assertions.some((a) => a.letter === correctKey);
      const mismatch = assertions.find((a) => a.letter !== correctKey) || null;
      const failed = Boolean(mismatch);
      const summary = failed
        ? `Answer key is ${correctKey}, while rationale asserts Choice ${mismatch.letter} ("${mismatch.phrase}").`
        : confirmsKey
          ? `Rationale explicitly confirms answer key ${correctKey}.`
          : `No conflicting option letter asserted against answer key ${correctKey}.`;
      checks.push({
        id: 'DET-08',
        name: 'Rationale-Key Alignment',
        severity: 'critical',
        status: failed ? 'fail' : 'pass',
        summary,
        evidence: failed ? [`Keyed answer: ${correctKey}`, `Rationale asserts: "${mismatch.phrase}"`] : [],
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
