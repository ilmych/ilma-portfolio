/**
 * Rule-first hybrid grading demo (pure ES module, zero DOM dependencies).
 * Grades listed valid patterns and known mechanical errors locally in this tab.
 * Unlisted phrasing stops at "Would need model review" without sending any network request.
 */

export const HYBRID_GRADER_PROMPT = {
  id: 'HYBRID-LANG-01',
  taskLabel: 'Comma splice',
  sourceSentence:
    'The greenhouse fans stalled at noon, the seedlings wilted within an hour.',
  instruction:
    'Fix the comma splice above. Listed patterns and common errors grade locally; other wording stops at model review.',
  presets: [
    {
      id: 'accept',
      label: 'Semicolon',
      text: 'The greenhouse fans stalled at noon; the seedlings wilted within an hour.',
    },
    {
      id: 'known-error',
      label: 'Original',
      text: 'The greenhouse fans stalled at noon, the seedlings wilted within an hour.',
    },
    {
      id: 'escalate',
      label: 'Other wording',
      text: 'Within an hour of the greenhouse fans stalling at noon, the seedlings wilted.',
    },
  ],
};

function normalizeOuterQuotesAndSpaces(text) {
  let s = String(text ?? '')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

const CANONICAL_ACCEPT_RULES = [
  {
    code: 'RULE_SEMICOLON',
    re: /^The greenhouse fans stalled at noon; the seedlings wilted within an hour\.$/,
    headline: 'Matched semicolon rule',
    detail: () => 'A semicolon joins two related independent clauses without a conjunction.',
  },
  {
    code: 'RULE_PERIOD_SPLIT',
    re: /^The greenhouse fans stalled at noon\. The seedlings wilted within an hour\.$/,
    headline: 'Matched period split rule',
    detail: () => 'A period splits the two independent clauses into two complete sentences.',
  },
  {
    code: 'RULE_COMMA_CONJUNCTION',
    re: /^The greenhouse fans stalled at noon, (so|and) the seedlings wilted within an hour\.$/,
    headline: 'Matched comma + conjunction rule',
    detail: (m) => `A comma paired with "${m[1]}" joins the two independent clauses cleanly.`,
  },
  {
    code: 'RULE_SEMICOLON_ADVERB',
    re: /^The greenhouse fans stalled at noon; (therefore|consequently|as a result), the seedlings wilted within an hour\.$/,
    headline: 'Matched semicolon + adverb rule',
    detail: (m) => `A semicolon before "${m[1]}" and a comma after it join the two independent clauses.`,
  },
  {
    code: 'RULE_SUBORDINATING_OPENING',
    re: /^(When|After|Because|Since) the greenhouse fans stalled at noon, the seedlings wilted within an hour\.$/,
    headline: 'Matched subordinating clause rule',
    detail: (m) => `"${m[1]}" makes the opening clause dependent, so a comma works between the clauses.`,
  },
  {
    code: 'RULE_SUBORDINATING_TRAILING',
    re: /^The seedlings wilted within an hour (when|after|because|since) the greenhouse fans stalled at noon\.$/,
    headline: 'Matched subordinating clause rule',
    detail: (m) => `"${m[1]}" introduces a trailing dependent clause, so no comma is needed before it.`,
  },
];

const KNOWN_ERROR_RULES = [
  {
    code: 'ERR_COMMA_SPLICE_UNCHANGED',
    test: (s) =>
      /^the greenhouse fans stalled at noon,\s*the seedlings wilted within an hour\.?$/i.test(s),
    headline: 'Comma splice still present',
    diagnosis:
      'Two independent clauses are still joined by a bare comma. Use a semicolon, a period, ", so", or a subordinating word like "When".',
  },
  {
    code: 'ERR_FUSED_RUNON',
    test: (s) =>
      /^the greenhouse fans stalled at noon\s+the seedlings wilted within an hour\.?$/i.test(s),
    headline: 'Fused run-on sentence',
    diagnosis:
      'Dropping the comma without adding a clause boundary merges two independent clauses into a run-on.',
  },
  {
    code: 'ERR_MISSING_CAPITAL_AFTER_PERIOD',
    test: (s) =>
      /^The greenhouse fans stalled at noon\.\s+the seedlings wilted within an hour\.?$/.test(s),
    headline: 'Lowercase start after period',
    diagnosis:
      'Splitting into two sentences fixes the splice, but the second sentence needs a capital "The".',
  },
  {
    code: 'ERR_CAPITAL_AFTER_SEMICOLON',
    test: (s) =>
      /^The greenhouse fans stalled at noon;\s+The seedlings wilted within an hour\.?$/.test(s),
    headline: 'Unexpected capital after semicolon',
    diagnosis:
      'Use lowercase "the" after a semicolon unless the next word is a proper noun.',
  },
  {
    code: 'ERR_CONJUNCTIVE_ADVERB_SPLICE',
    test: (s) =>
      /^the greenhouse fans stalled at noon,\s*(?:however|therefore|consequently|thus),?\s+the seedlings wilted within an hour\.?$/i.test(s),
    headline: 'Conjunctive adverb comma splice',
    diagnosis:
      'Words like "therefore", "however", and "consequently" cannot join two independent clauses after a comma. Put a semicolon before them.',
  },
  {
    code: 'ERR_MISSING_END_PUNCTUATION',
    test: (s) => !s.endsWith('.') && CANONICAL_ACCEPT_RULES.some((rule) => rule.re.test(`${s}.`)),
    headline: 'Missing closing period',
    diagnosis:
      'The clause boundary is fixed, but the revised sentence still needs a closing period.',
  },
  {
    code: 'ERR_TOO_SHORT_FRAGMENT',
    test: (s) => s.length > 0 && s.split(/\s+/).length < 5,
    headline: 'Incomplete revision',
    diagnosis:
      'Response is too short to keep both the stalled fans and the wilting seedlings.',
  },
];

export function gradeHybridResponse(rawInput) {
  const input = normalizeOuterQuotesAndSpaces(rawInput);

  if (!input) {
    return {
      route: 'empty',
      verdict: 'empty',
      ruleId: 'INPUT_EMPTY',
      badge: 'Waiting for input',
      headline: 'No revision entered',
      detail: 'Type a revision or choose an example.',
    };
  }

  for (const rule of CANONICAL_ACCEPT_RULES) {
    const match = input.match(rule.re);
    if (match) {
      return {
        route: 'deterministic_pass',
        verdict: 'pass',
        ruleId: rule.code,
        badge: 'Matched local rule',
        headline: rule.headline,
        detail: rule.detail(match),
      };
    }
  }

  for (const rule of KNOWN_ERROR_RULES) {
    if (rule.test(input)) {
      return {
        route: 'deterministic_error',
        verdict: 'fail',
        ruleId: rule.code,
        badge: 'Known error caught',
        headline: rule.headline,
        detail: rule.diagnosis,
      };
    }
  }

  return {
    route: 'llm_escalate',
    verdict: 'escalate',
    ruleId: 'NEEDS_MODEL_REVIEW',
    badge: 'Would need model review',
    headline: 'Outside the local rule list',
    detail: 'This demo stops here. Your text stays in this tab.',
    sampleRequest: {
      promptId: HYBRID_GRADER_PROMPT.id,
      checks: ['clause_boundary_valid', 'meaning_preserved', 'mechanics_clean'],
      candidate: input,
    },
  };
}
