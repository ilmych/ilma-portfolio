/**
 * Deterministic-First Hybrid Grading Engine (pure ES module, zero DOM dependencies).
 * Rule layer grades strictly verified exact patterns and unambiguous mechanical errors at $0;
 * semantic or stylistic variations escalate to the LLM rubric.
 */

export const HYBRID_GRADER_PROMPT = {
  id: 'HYBRID-LANG-01',
  taskLabel: 'Comma-Splice Revision · Hybrid Rule-First Grader',
  sourceSentence:
    'The sensor failed during calibration, the backup unit took over immediately.',
  instruction:
    'Fix the comma splice below—strictly verified repairs and known mechanical defects grade locally at $0; novel rewrites escalate to the LLM rubric.',
  presets: [
    {
      id: 'accept',
      label: 'Canonical fix ($0 accept)',
      text: 'The sensor failed during calibration; the backup unit took over immediately.',
    },
    {
      id: 'known-error',
      label: 'Known error ($0 diagnosis)',
      text: 'The sensor failed during calibration, the backup unit took over immediately.',
    },
    {
      id: 'escalate',
      label: 'Novel phrasing (LLM escalate)',
      text: 'Immediately after the primary sensor failed during calibration, control shifted to the backup unit.',
    },
  ],
};

function normalizeOuterQuotesAndSpaces(text) {
  return String(text ?? '')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .trim();
}

// Strict case-sensitive, punctuation-exact canonical repairs (zero mechanics regressions accepted).
const CANONICAL_ACCEPTS = [
  // Semicolon join
  /^The sensor failed during calibration; the backup unit took over immediately\.$/,
  // Two sentences (period + capitalized second sentence)
  /^The sensor failed during calibration\. The backup unit took over immediately\.$/,
  // Coordinating conjunction (so / and)
  /^The sensor failed during calibration, (?:so|and) the backup unit took over immediately\.$/,
  // Conjunctive adverb with semicolon + comma
  /^The sensor failed during calibration; (?:therefore|consequently|as a result), the backup unit took over immediately\.$/,
  // Leading subordinating clause
  /^(?:When|After|Because|Since) the sensor failed during calibration, the backup unit took over immediately\.$/,
  // Trailing subordinating clause
  /^The backup unit took over immediately (?:when|after|because|since) the sensor failed during calibration\.$/,
];

// Unambiguous mechanical errors only (semantic choices like ", but" escalate to LLM rubric).
const KNOWN_ERROR_RULES = [
  {
    code: 'ERR_COMMA_SPLICE_UNCHANGED',
    test: (s) =>
      /^the sensor failed during calibration,\s*the backup unit took over immediately\.?$/i.test(s),
    headline: 'Comma splice still present',
    diagnosis:
      'Two independent clauses remain joined by a bare comma. Use a semicolon, a period, ", so", or a subordinating clause.',
  },
  {
    code: 'ERR_FUSED_RUNON',
    test: (s) =>
      /^the sensor failed during calibration\s+the backup unit took over immediately\.?$/i.test(s),
    headline: 'Fused run-on sentence',
    diagnosis:
      'Removing the comma without adding a clause boundary merges two independent clauses into a run-on.',
  },
  {
    code: 'ERR_MISSING_CAPITAL_AFTER_PERIOD',
    test: (s) =>
      /^The sensor failed during calibration\.\s+the backup unit took over immediately\.?$/.test(s),
    headline: 'Lowercase start after period',
    diagnosis:
      'Splitting into two sentences fixes the splice, but the second sentence must start with a capital "The".',
  },
  {
    code: 'ERR_CAPITAL_AFTER_SEMICOLON',
    test: (s) =>
      /^The sensor failed during calibration;\s+The backup unit took over immediately\.?$/.test(s),
    headline: 'Unexpected capital after semicolon',
    diagnosis:
      'Use a lowercase "the" after a semicolon unless the next word is a proper noun.',
  },
  {
    code: 'ERR_CONJUNCTIVE_ADVERB_SPLICE',
    test: (s) =>
      /^the sensor failed during calibration,\s*(?:however|therefore|consequently|thus),?\s+the backup unit took over immediately\.?$/i.test(s),
    headline: 'Conjunctive adverb comma splice',
    diagnosis:
      'Conjunctive adverbs ("therefore", "however", "consequently") cannot join two independent clauses after a comma—place a semicolon before them.',
  },
  {
    code: 'ERR_MISSING_END_PUNCTUATION',
    test: (s) => !s.endsWith('.') && CANONICAL_ACCEPTS.some((re) => re.test(`${s}.`)),
    headline: 'Missing terminal period',
    diagnosis:
      'Clause boundary is fixed, but the revised sentence needs a closing period.',
  },
  {
    code: 'ERR_TOO_SHORT_FRAGMENT',
    test: (s) => s.length > 0 && s.split(/\s+/).length < 5,
    headline: 'Incomplete revision',
    diagnosis:
      'Response is too short to preserve both the calibration failure and the backup handoff.',
  },
];

/**
 * Grade a response through strict Layer 0 deterministic rules first; escalate all
 * novel phrasing and semantic/stylistic judgments to the LLM rubric.
 */
export function gradeHybridResponse(rawInput) {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const input = normalizeOuterQuotesAndSpaces(rawInput);

  if (!input) {
    const elapsedMs = Number(Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start).toFixed(2));
    return {
      route: 'empty',
      verdict: 'empty',
      ruleId: 'INPUT_EMPTY',
      badge: 'AWAITING INPUT · $0',
      headline: 'Enter a revision to test routing',
      detail: 'Type a revised sentence or pick a preset on the left to inspect deterministic vs. LLM routing.',
      llmTokens: 0,
      costUsd: 0,
      elapsedMs,
    };
  }

  for (const re of CANONICAL_ACCEPTS) {
    if (re.test(input)) {
      const elapsedMs = Number(Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start).toFixed(2));
      return {
        route: 'deterministic_pass',
        verdict: 'pass',
        ruleId: 'RULE_CANONICAL_ACCEPT',
        badge: 'DETERMINISTIC PASS · $0',
        headline: 'Matched verified acceptance pattern locally.',
        detail:
          'Separates the two independent clauses cleanly with exact punctuation and capitalization. Graded in-process with zero model tokens.',
        llmTokens: 0,
        costUsd: 0,
        elapsedMs,
      };
    }
  }

  for (const rule of KNOWN_ERROR_RULES) {
    if (rule.test(input)) {
      const elapsedMs = Number(Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start).toFixed(2));
      return {
        route: 'deterministic_error',
        verdict: 'fail',
        ruleId: rule.code,
        badge: 'KNOWN ERROR CAUGHT · $0',
        headline: rule.headline,
        detail: rule.diagnosis,
        llmTokens: 0,
        costUsd: 0,
        elapsedMs,
      };
    }
  }

  const elapsedMs = Number(Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start).toFixed(2));
  return {
    route: 'llm_escalate',
    verdict: 'escalate',
    ruleId: 'ROUTE_LLM_RUBRIC',
    badge: 'ESCALATE TO LLM RUBRIC',
    headline: 'Outside strict rule bank — routed to rubric LLM.',
    detail:
      'Does not match a strict canonical pattern or known mechanical error. Only responses reaching this branch invoke the rubric model, keeping deterministic matches and known errors at $0.',
    llmTokens: '~380 est.',
    costUsd: 0.002,
    elapsedMs,
    rubricPayload: {
      promptId: HYBRID_GRADER_PROMPT.id,
      checks: ['clause_boundary_valid', 'meaning_preserved', 'mechanics_clean'],
      candidate: input,
    },
  };
}
