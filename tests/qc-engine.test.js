import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  runDeterministicAudit,
  analyzePoolDiversity,
  extractQuotedSpans,
  extractAssertedOptionLetters,
  normalizeText,
  normalizeOptionForEquality,
} from '../src/engine/qc-engine.js';
import {
  SPECIMENS,
  SANDBOX_TEMPLATES,
  APPLICATIONS_BUILT,
  FIELD_NOTES,
} from '../src/data/specimens.js';
import { SITE_CONFIG } from '../src/data/site-config.js';
import {
  HYBRID_GRADER_PROMPT,
  gradeHybridResponse,
} from '../src/engine/hybrid-grader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function findCheck(audit, id) {
  return audit.checks.find((c) => c.id === id);
}

const BASE_ITEM = {
  id: 'TEST-01',
  stem: 'Which cellular process directly converts glucose into pyruvate in the cytoplasm?',
  passage:
    'Biochemistry texts explain that "glycolysis breaks each six-carbon glucose molecule into two three-carbon pyruvate molecules inside the cytosol." Section 4.2 notes 1,200 enzymatic steps.',
  hasVisualAsset: false,
  options: {
    A: 'Glycolysis splitting glucose in the cytosol',
    B: 'Oxidative phosphorylation across inner cristae',
    C: 'Calvin cycle carbon fixation inside stroma',
    D: 'Transcription of messenger RNA in nuclei',
  },
  correctKey: 'A',
  rationale: 'Choice A is correct because glycolysis breaks down glucose into pyruvate in the cytoplasm.',
  feedback: {
    B: 'Oxidative phosphorylation occurs in mitochondria after glycolysis and the citric acid cycle.',
    C: 'The Calvin cycle builds carbohydrates inside chloroplasts during photosynthesis.',
    D: 'Transcription synthesizes RNA from DNA inside the nucleus, not glucose catabolism.',
  },
};

test('Clean sandbox item passes all evaluated deterministic checks', () => {
  const audit = runDeterministicAudit(SANDBOX_TEMPLATES.clean.item);
  assert.equal(audit.verdict, 'pass', JSON.stringify(audit.checks.filter((c) => c.status === 'fail')));
  assert.equal(audit.failedCount, 0);
  assert.equal(findCheck(audit, 'DET-04').status, 'pass');
  assert.equal(findCheck(audit, 'DET-07').status, 'skip');
  assert.equal(findCheck(audit, 'DET-09').status, 'pass');
});

test('Case 01 passes BOTH RDG-HIS-14 and RDG-HIS-19 live in isolation, then catches DET-07 collision together', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-01-contradiction');

  const primaryAlone = runDeterministicAudit({ ...spec.item, siblings: [] });
  assert.equal(primaryAlone.verdict, 'pass', JSON.stringify(primaryAlone.checks.filter((c) => c.status === 'fail')));
  assert.equal(findCheck(primaryAlone, 'DET-04').status, 'pass');

  const siblingAlone = runDeterministicAudit(spec.item.siblings[0]);
  assert.equal(siblingAlone.verdict, 'pass', JSON.stringify(siblingAlone.checks.filter((c) => c.status === 'fail')));
  assert.equal(findCheck(siblingAlone, 'DET-04').status, 'pass');

  const audit = runDeterministicAudit(spec.item);
  assert.equal(audit.verdict, 'fail');
  const det07 = findCheck(audit, 'DET-07');
  assert.equal(det07.status, 'fail');
  assert.equal(det07.collisions.length, 1);
  assert.equal(det07.collisions[0].primaryKey, 'A');
  assert.equal(det07.collisions[0].siblingKey, 'C');
});

test('Case 03 blind-solve specimen passes all evaluated Layer 0 deterministic checks', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-03-blindsolve');
  const audit = runDeterministicAudit(spec.item);
  assert.equal(audit.verdict, 'pass', JSON.stringify(audit.checks.filter((c) => c.status === 'fail')));
  assert.equal(audit.failedCount, 0);
});

test('Case 04 broken item catches 6 defects and fixedItem (with visual asset) passes all evaluated checks', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-04-editable');
  const brokenAudit = runDeterministicAudit(spec.item);
  assert.equal(brokenAudit.verdict, 'fail');
  assert.equal(brokenAudit.failedCount, 6);
  for (const id of ['DET-03', 'DET-04', 'DET-05', 'DET-06', 'DET-08', 'DET-09']) {
    assert.equal(findCheck(brokenAudit, id).status, 'fail', `${id} should fail on Case 04 broken item`);
  }

  // Plain text passage alone must NOT satisfy a visual graph reference (DET-06)
  const textOnlyFix = { ...spec.fixedItem, hasVisualAsset: false };
  assert.equal(findCheck(runDeterministicAudit(textOnlyFix), 'DET-06').status, 'fail');

  const fixedAudit = runDeterministicAudit(spec.fixedItem);
  assert.equal(fixedAudit.verdict, 'pass', JSON.stringify(fixedAudit.checks.filter((c) => c.status === 'fail')));
  assert.equal(fixedAudit.failedCount, 0);
  assert.equal(findCheck(fixedAudit, 'DET-04').status, 'pass');
  assert.equal(findCheck(fixedAudit, 'DET-06').status, 'pass');
});

test('DET-02 folds prose case and Unicode minus while preserving case-sensitive chemistry, SI units, and operators', () => {
  const shouldCollide = [
    ['Mitosis', 'mitosis'],
    ['True', 'true'],
    ['INCREASES', 'Increases'],
    ['−5', '-5'],
    ['5 − 3', '5 - 3'],
    ['The cell wall', 'the cell wall'],
    ['The Cell Wall', 'the cell wall'],
    ['THE CELL WALL', 'The cell wall'],
    ['It increases', 'it increases'],
    ['It Increases', 'it increases'],
    ['In the nucleus', 'in the nucleus'],
    ['It produces ATP', 'it produces ATP'],
  ];
  for (const [a, b] of shouldCollide) {
    assert.equal(
      normalizeOptionForEquality(a),
      normalizeOptionForEquality(b),
      `Expected "${a}" and "${b}" to normalize identically`
    );
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      options: { A: a, B: b, C: 'Distinct third choice', D: 'Distinct fourth choice' },
    });
    assert.equal(findCheck(audit, 'DET-02').status, 'fail', `DET-02 should flag "${a}" vs "${b}"`);
  }

  const shouldStayDistinct = [
    ['Co', 'CO'],
    ['5 m', '5 M'],
    ['mg', 'Mg'],
    ['pH', 'PH'],
    ['Cal', 'cal'],
    ['Mbar', 'mbar'],
    ['He gas', 'he gas'],
    ['A doubles', 'a doubles'],
    ['NO', 'No'],
    ['Hg', 'HG'],
    ['x > 5', 'x < 5'],
    ['-3', '3'],
    ['50%', '50'],
  ];
  for (const [a, b] of shouldStayDistinct) {
    assert.notEqual(
      normalizeOptionForEquality(a),
      normalizeOptionForEquality(b),
      `Expected "${a}" and "${b}" to stay distinct`
    );
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      options: { A: a, B: b, C: 'Distinct third choice', D: 'Distinct fourth choice' },
    });
    assert.equal(findCheck(audit, 'DET-02').status, 'pass', `DET-02 must NOT false-fail "${a}" vs "${b}"`);
  }
});

test('DET-03 flags U3/U4 option-length cueing and skips short-phrase options (<=5 words)', () => {
  const cued = runDeterministicAudit({
    ...BASE_ITEM,
    options: {
      A: 'Glycolysis breaks down six-carbon glucose into two pyruvate molecules inside the cytosol while producing net ATP and NADH',
      B: 'Photosynthesis in chloroplasts',
      C: 'Transcription in nuclei',
      D: 'Mitosis in meristems',
    },
  });
  assert.equal(findCheck(cued, 'DET-03').status, 'fail');

  const shortOptions = runDeterministicAudit({
    ...BASE_ITEM,
    options: { A: 'Mitochondria', B: 'Ribosomes', C: 'Golgi body', D: 'Lysosomes' },
  });
  assert.equal(findCheck(shortOptions, 'DET-03').status, 'skip');
});

test('DET-04 verifies attributed passage quotes (multi-format) and skips unattributed non-citations', () => {
  const shouldFail = [
    'Per the passage, "glycolysis occurs exclusively inside the mitochondrial matrix" so A holds.',
    "The passage states 'glucose breaks down into four pyruvate molecules' in every cell.",
    'According to the excerpt, “Section 4.2 notes 12,00 enzymatic steps” overall.',
    'Per the passage, «glycolysis yields carbon dioxide directly in the cytosol» here.',
    'Per the passage:\n> glycolysis requires direct sunlight to split glucose into pyruvate\nso Choice A holds.',
    'In line 3, the phrase "mitochondrial double membrane" most nearly means what?',
  ];
  for (const rationale of shouldFail) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...BASE_ITEM, rationale }), 'DET-04').status,
      'fail',
      `DET-04 should flag fabricated quote: ${rationale}`
    );
  }

  const shouldPass = [
    'Choice A is correct. Per the passage, "glycolysis breaks each six-carbon glucose molecule into two three-carbon pyruvate molecules inside the cytosol."',
    'Choice A is correct. The passage states "glycolysis breaks each six-carbon glucose molecule ... inside the cytosol."',
    'Choice A is correct. Per the passage, "Section 4.2 notes 1,200 enzymatic steps."',
  ];
  for (const rationale of shouldPass) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...BASE_ITEM, rationale }), 'DET-04').status,
      'pass',
      `DET-04 should verify verbatim quote: ${rationale}`
    );
  }

  const shouldSkip = [
    'Choice A is correct because students call this pathway the "energy investment phase" in biology.',
    'Choice A is correct. Open the chapter titled "Cellular Respiration Fundamentals" for extra review.',
  ];
  for (const rationale of shouldSkip) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...BASE_ITEM, rationale }), 'DET-04').status,
      'skip',
      `DET-04 should skip unattributed quote: ${rationale}`
    );
  }
});

test('DET-05 catches leaked draft tokens while allowing SAT fill-in-the-blank stems and chemistry brackets', () => {
  const shouldFail = [
    { rationale: 'Choice A is correct [INSERT CCSS STANDARD] because glycolysis splits glucose.' },
    { rationale: 'Choice A is correct for [SKILL_TAG] mastery.' },
    { rationale: 'Hello {{student_name}}, Choice A is correct.' },
    { rationale: 'Choice A is correct because ______.' },
    { rationale: 'TODO: verify standard alignment before publish. Choice A is correct.' },
    { options: { ...BASE_ITEM.options, B: '<insert distractor>' } },
    { passage: 'The excerpt explains [INSERT PASSAGE TEXT] during the 1848 hearings.' },
  ];
  for (const over of shouldFail) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...BASE_ITEM, ...over }), 'DET-05').status,
      'fail',
      `DET-05 should flag: ${JSON.stringify(over)}`
    );
  }

  const shouldPass = [
    { stem: 'Because erosion exposed the underlying shale, geologists concluded that the formation ______.' },
    { stem: 'When [CO2] and [H2O] react inside chloroplasts, how does [ATP] concentration shift on [0, 10]?' },
    { stem: 'At 25°C, [H+] = 1.0 × 10^-3 M. What are [OH-], [I-], [F-], [A-], [CN-], [HS-], and [SCN-] in solution?' },
    { stem: 'For the geometric sequence {a_n} with first term a_1 = 3, find the fifth partial sum.' },
    { rationale: 'Choice A is correct; note that [H+] rises while [NADH] is oxidized (footnote [1]).' },
  ];
  for (const over of shouldPass) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...BASE_ITEM, ...over }), 'DET-05').status,
      'pass',
      `DET-05 should not false-fail: ${JSON.stringify(over)}`
    );
  }
});

test('DET-06 catches unattached visual and passage references while ignoring self-contained academic stems', () => {
  const bare = { ...BASE_ITEM, passage: '', hasVisualAsset: false };

  const shouldFailVisual = [
    'Based on the graph above, during which interval did velocity peak?',
    'In the diagram, which structure is labeled X?',
    'In the figure, angle A measures 40 degrees.',
    'In the circuit shown, what is the current through resistor R2?',
    'Which conclusion is supported by the graph?',
    'According to Figure 2, what happened after 20 minutes?',
    'Consider the scatter plot of dissolved oxygen versus depth.',
    'In the photograph, which rock layer appears oldest?',
    'According to the cartoon, what critique does the illustrator make?',
  ];
  for (const stem of shouldFailVisual) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...bare, stem }), 'DET-06').status,
      'fail',
      `DET-06 should fail visual ref without asset: ${stem}`
    );
    assert.equal(
      findCheck(runDeterministicAudit({ ...bare, stem, hasVisualAsset: true }), 'DET-06').status,
      'pass',
      `DET-06 should pass visual ref once asset attached: ${stem}`
    );
  }

  const shouldFailPassage = [
    'Which of the following best describes the main idea of the passage?',
    'In line 12, the word "stark" most nearly means what?',
    'In the second paragraph, why does the narrator hesitate?',
    'Based on Source A, how did municipal boards raise revenue?',
    'Which claim is supported by the data in the table?',
    'Read the passage and identify the primary argument.',
  ];
  for (const stem of shouldFailPassage) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...bare, stem }), 'DET-06').status,
      'fail',
      `DET-06 should fail passage ref without stimulus: ${stem}`
    );
    assert.equal(
      findCheck(runDeterministicAudit({ ...bare, stem, hasVisualAsset: true }), 'DET-06').status,
      'fail',
      `DET-06 must NOT let visual checkbox satisfy empty passage ref: ${stem}`
    );
  }

  const shouldPassSelfContained = [
    'Which of the following passage types is most commonly used in historical primary analysis?',
    'Which of the following text features helps a reader locate a topic quickly?',
    'A 2 kg book rests on the table. Which force balances its weight?',
    'A book falls from the table to the floor in 0.4 seconds.',
    'The passage of the Stamp Act in 1765 most directly led to which response?',
    'The Northwest Passage provided explorers a sought-after northern route.',
    'This document provided the legal basis for judicial review in 1803.',
    'Which element from the periodic table is a noble gas?',
    'Lowering the water table indicates which hydrological shift?',
    'What is the image distance for a convex lens with focal length 10 cm?',
    'A figure skater pulls her arms inward while spinning.',
    'A skater traces a figure 8 on the ice rink.',
    'Graph G has 5 vertices and 7 edges; how many vertices have odd degree?',
    'Source S emits sound at 440 Hz as it moves toward a listener.',
    'Bus lines 10-15 run every 20 minutes during peak hours.',
    'Temperatures shown below zero cause exposed pipes to freeze.',
    'In a database, the table lists records as rows and attributes as columns.',
  ];
  for (const stem of shouldPassSelfContained) {
    assert.equal(
      findCheck(runDeterministicAudit({ ...bare, stem }), 'DET-06').status,
      'pass',
      `DET-06 must NOT false-fail self-contained stem: ${stem}`
    );
  }
});

test('DET-08 extracts rationale-key mismatches accurately while ignoring misconception clauses, article A, and musical keys', () => {
  const mismatchWithKeyB = [
    'A is the correct answer.',
    'The answer is C.',
    'C is correct because glycolysis happens in the cytosol.',
    'Option D correctly identifies the enzymatic pathway.',
    'This makes C the correct answer for this item.',
    'The answer is not B but C.',
    'Answer: C',
    '**C** is the best answer.',
    'Therefore, Choice C.',
  ];
  for (const rationale of mismatchWithKeyB) {
    const audit = runDeterministicAudit({ ...BASE_ITEM, correctKey: 'B', rationale });
    assert.equal(findCheck(audit, 'DET-08').status, 'fail', `DET-08 should flag mismatch for key B: ${rationale}`);
  }

  const alignedWithKeyC = [
    'Many students believe option B is correct; however, the answer is C.',
    'A common error is thinking that choice A is correct. The answer is C.',
    'B is correct only in prokaryotes. In eukaryotes, C is correct.',
    'Although B seems tempting, the answer is C.',
    'The correct answer: A mitochondrion produces ATP, so Choice C is correct.',
    'Choice C is correct because C major and D minor share no key signature here.',
    'A catalyst is the best accelerator for this step; Choice C captures that mechanism.',
    'Choice B correctly identifies the theme but misses the second half; choice C is correct.',
  ];
  for (const rationale of alignedWithKeyC) {
    const audit = runDeterministicAudit({ ...BASE_ITEM, correctKey: 'C', rationale });
    assert.equal(findCheck(audit, 'DET-08').status, 'pass', `DET-08 should pass aligned key C: ${rationale}`);
  }

  assert.equal(extractAssertedOptionLetters('A is the correct answer.')[0]?.letter, 'A');
});

test('DET-07 catches polarity/antonym/distractor/contrast conflicts while passing agreeing facets and paraphrases', () => {
  // Sandbox contradiction preset fails DET-07, then clears when primary reconciles to Choice A
  const sbConflict = runDeterministicAudit(SANDBOX_TEMPLATES.contradiction.item);
  assert.equal(findCheck(sbConflict, 'DET-07').status, 'fail', 'Sandbox contradiction preset must fail DET-07');
  const sbReconciled = runDeterministicAudit({
    ...SANDBOX_TEMPLATES.contradiction.item,
    correctKey: 'A',
    rationale: SANDBOX_TEMPLATES.contradiction.item.rationale.replace('Choice B', 'Choice A'),
  });
  assert.equal(findCheck(sbReconciled, 'DET-07').status, 'pass', 'Reconciled sandbox item must pass DET-07');
  assert.equal(sbReconciled.verdict, 'pass');

  const quote = '"the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies"';
  const case01 = SPECIMENS.find((s) => s.id === 'case-01-contradiction').item;

  // Agreeing facet ("who was required to fund?") -> PASS
  const whoAgree = runDeterministicAudit({
    ...case01,
    siblings: [
      {
        id: 'RDG-HIS-20',
        stem: 'According to the passage, who was required to fund lock expansion?',
        options: { A: 'Local freight boards', B: 'State treasurers', C: 'Federal courts', D: 'Railroad syndicates' },
        correctKey: 'A',
        rationale: `Choice A is correct because the passage states ${quote}.`,
      },
    ],
  });
  assert.equal(findCheck(whoAgree, 'DET-07').status, 'pass', 'Agreeing "who" sibling must not false-fail DET-07');

  // Agreeing paraphrase -> PASS
  const paraphraseAgree = runDeterministicAudit({
    ...case01,
    siblings: [
      {
        id: 'RDG-HIS-21',
        stem: 'How did the canal commission instruct lock expansion to be paid for?',
        options: {
          A: 'By levying tonnage tolls via local freight boards',
          B: 'By selling western timber parcels',
          C: 'By issuing emergency city IOUs',
          D: 'By taxing private passenger ferries',
        },
        correctKey: 'A',
        rationale: `Choice A is correct because the passage states ${quote}.`,
      },
    ],
  });
  assert.equal(findCheck(paraphraseAgree, 'DET-07').status, 'pass', 'Agreeing paraphrase must not false-fail DET-07');

  // Antonym flips (rose/fell, increased/decreased, approved/rejected, last/first) -> FAIL
  const antonymPairs = [
    ['Shipping costs rose sharply after 1848', 'Shipping costs fell sharply after 1848'],
    ['Canal tonnage increased steadily after 1848', 'Canal tonnage decreased steadily after 1848'],
    ['The commission approved new debt levies', 'The commission rejected new debt levies'],
    ['Agricultural irrigation canals receive last priority', 'Agricultural irrigation canals receive first priority'],
  ];
  for (const [kA, kB] of antonymPairs) {
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      rationale: `Choice A is correct because the passage states ${quote}.`,
      options: { A: kA, B: 'Unrelated choice two', C: 'Unrelated choice three', D: 'Unrelated choice four' },
      correctKey: 'A',
      siblings: [
        {
          id: 'SIB-ANT',
          stem: BASE_ITEM.stem,
          options: { A: kB, B: 'Unrelated choice two', C: 'Unrelated choice three', D: 'Unrelated choice four' },
          correctKey: 'A',
          rationale: `Choice A is correct because the passage states ${quote}.`,
        },
      ],
    });
    assert.equal(findCheck(audit, 'DET-07').status, 'fail', `DET-07 should catch antonym conflict: "${kA}" vs "${kB}"`);
  }
});

test('DET-09 catches duplicate and canned distractor feedback (including option-prefixed boilerplate) and skips when fewer than two entries exist', () => {
  const canned = runDeterministicAudit({
    ...BASE_ITEM,
    feedback: { B: 'Incorrect. Review the passage and try again.', C: 'Incorrect. Try again.', D: 'Specific biological explanation.' },
  });
  assert.equal(findCheck(canned, 'DET-09').status, 'fail');

  const optionPrefixedCanned = runDeterministicAudit({
    ...BASE_ITEM,
    feedback: {
      B: 'Option B is incorrect. Review the passage.',
      C: 'That is incorrect.',
      D: 'Wrong answer.',
    },
  });
  assert.equal(findCheck(optionPrefixedCanned, 'DET-09').status, 'fail');

  const sparse = runDeterministicAudit({ ...BASE_ITEM, feedback: { B: 'Only one distractor feedback string.' } });
  assert.equal(findCheck(sparse, 'DET-09').status, 'skip');
});

test('Case 05 bank items pass single-item QC live while failing pool diversity; 1-item pool skips', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-05-monoculture');
  for (const item of spec.poolItems) {
    assert.equal(runDeterministicAudit(item).verdict, 'pass', `${item.id} should pass single-item QC`);
  }
  const pool = analyzePoolDiversity(spec.poolItems);
  assert.equal(pool.verdict, 'fail');
  assert.ok(pool.meanPairwise >= 0.32);
  assert.equal(pool.maxOpeningReusePct, 100);
  assert.equal(pool.uniqueOpenings, 1);
  assert.equal(analyzePoolDiversity([spec.poolItems[0]]).verdict, 'skip');
  assert.equal(analyzePoolDiversity([]).verdict, 'skip');
});

test('Hybrid Grader (APP 02) resolves canonical passes and known errors at $0 and escalates unlisted valid phrasing', () => {
  assert.equal(gradeHybridResponse(HYBRID_GRADER_PROMPT.presets[0].text).route, 'deterministic_pass');
  assert.equal(gradeHybridResponse(HYBRID_GRADER_PROMPT.presets[1].text).route, 'deterministic_error');

  const escalateCases = [
    HYBRID_GRADER_PROMPT.presets[2].text,
    'The sensor failed during calibration, but the backup unit took over immediately.',
    'The sensor failed during calibration, yet the backup unit took over immediately.',
    'The sensor failed during calibration; however, the backup unit took over immediately.',
  ];
  for (const txt of escalateCases) {
    assert.equal(gradeHybridResponse(txt).route, 'llm_escalate');
  }
});

test('Linear O(n) timing holds across all fields and M1 adversarial 100k shapes, and normalizeText keeps exact decimals', () => {
  assert.equal(normalizeText('Section 4.2. Passage lists 1,200.00 samples!'), 'section 4.2 passage lists 1,200.00 samples');
  assert.deepEqual(extractQuotedSpans('Compare "mitosis" versus how text defines "meiosis" here.'), []);

  const cases = [
    { label: 'spaces-rationale', patch: { rationale: ' '.repeat(100000) } },
    { label: 'newlines-rationale', patch: { rationale: '\n'.repeat(100000) } },
    { label: 'brackets-rationale', patch: { rationale: '['.repeat(100000) + ']' } },
    { label: 'blockquote-rationale', patch: { rationale: '> '.repeat(50000) } },
    { label: 'slashes-stem', patch: { stem: '/'.repeat(100000) + '{x}' } },
    { label: 'lt-option', patch: { options: { ...BASE_ITEM.options, A: '<'.repeat(100000) } } },
    { label: 'lt-passage', patch: { passage: '<'.repeat(100000) } },
    { label: 'dots-option', patch: { options: { ...BASE_ITEM.options, A: '.'.repeat(100000) + 'a' } } },
    { label: 'erb-option', patch: { options: { ...BASE_ITEM.options, A: '<%'.repeat(50000) } } },
    { label: 'ineq-passage', patch: { passage: 'x < 5 and '.repeat(10000) } },
    { label: 'guillemet-rationale', patch: { rationale: '«'.repeat(100000) + '»' } },
    { label: 'shown-below-newlines', patch: { stem: 'shown below' + '\n'.repeat(100000) } },
    { label: 'shown-below-to-x', patch: { stem: 'shown below to x '.repeat(6000) } },
    { label: 'answer-is-nbsp', patch: { rationale: 'The answer is' + '\u00a0'.repeat(100000) + 'x' } },
    { label: 'so-nbsp', patch: { rationale: 'so' + '\u00a0'.repeat(100000) + 'x' } },
    { label: 'therefore-nbsp', patch: { rationale: 'therefore' + '\u00a0'.repeat(100000) + 'x' } },
    {
      label: 'click-spaces-quotes-200k',
      patch: { stem: (`"abcdefgh ijklmnop qrs" click${' '.repeat(58)}x `).repeat(2200) },
    },
    {
      label: 'tap-spaces-empty-quotes-200k',
      patch: { stem: (`tap${' '.repeat(58)}!""'' `).repeat(2900) },
    },
  ];
  for (const c of cases) {
    const t0 = performance.now();
    runDeterministicAudit({ ...BASE_ITEM, ...c.patch });
    const dt = performance.now() - t0;
    assert.ok(dt < 250, `Adversarial O(n) input "${c.label}" took ${dt.toFixed(1)}ms (>250ms)`);
  }
});

test('Importmap ?v= token parity and all three appshot PNG assets exist on disk', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssMatch = html.match(/href="\.\/styles\.css\?v=(\d+)"/);
  const mainMatch = html.match(/src="\.\/src\/main\.js\?v=(\d+)"/);
  assert.ok(cssMatch && mainMatch);
  assert.equal(mainMatch[1], cssMatch[1]);
  const version = cssMatch[1];

  const mapMatch = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  const imports = JSON.parse(mapMatch[1]).imports;
  const walkJs = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkJs(full));
      else if (ent.name.endsWith('.js')) out.push('./' + path.relative(ROOT, full).replace(/\\/g, '/'));
    }
    return out;
  };
  for (const mod of walkJs(path.join(ROOT, 'src')).filter((m) => m !== './src/main.js')) {
    assert.equal(imports[mod], `${mod}?v=${version}`);
  }

  assert.equal(APPLICATIONS_BUILT.length, 3);
  for (const app of APPLICATIONS_BUILT) {
    assert.ok(app.appshot?.src, `${app.id} must define appshot.src`);
    assert.ok(app.appshot.src.endsWith(`?v=${version}`), `${app.id} appshot must carry ?v=${version}`);
    const cleanRel = app.appshot.src.replace(/\?v=\d+$/, '');
    const fullPath = path.join(ROOT, cleanRel);
    assert.ok(fs.existsSync(fullPath), `Missing appshot asset: ${cleanRel}`);
    assert.ok(fs.statSync(fullPath).size > 20000, `Appshot file looks unexpectedly empty: ${cleanRel}`);
  }
});

test('Voice, zero em-dash, safe-DOM, honest EdTech scope, and local confidentiality denylist gates hold across all public files', () => {
  assert.equal(FIELD_NOTES.length, 4);
  for (const note of FIELD_NOTES.slice(0, 3)) {
    assert.ok(note.body.join(' ').includes("'"), `Note ${note.id} should keep natural contractions`);
  }
  assert.equal(findCheck(runDeterministicAudit(BASE_ITEM), 'DET-08').name, 'Rationale-Key Alignment');
  for (const field of ['email', 'linkedinUrl', 'xUrl', 'substackUrl', 'githubUrl']) {
    assert.ok(SITE_CONFIG[field], `SITE_CONFIG.${field} must be populated`);
  }
  // Pin static no-JS HTML contact fallback links to SITE_CONFIG so both never drift
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const expectedHref of [
    `mailto:${SITE_CONFIG.email}`,
    SITE_CONFIG.linkedinUrl,
    SITE_CONFIG.xUrl,
    SITE_CONFIG.substackUrl,
    SITE_CONFIG.githubUrl,
  ]) {
    assert.ok(
      indexHtml.includes(`href="${expectedHref}"`),
      `index.html no-JS contact fallback missing ${expectedHref}`
    );
  }
  const publicFiles = [
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'styles.css'),
    path.join(ROOT, 'README.md'),
    path.join(ROOT, 'src/data/site-config.js'),
    path.join(ROOT, 'src/data/specimens.js'),
    path.join(ROOT, 'src/engine/qc-engine.js'),
    path.join(ROOT, 'src/engine/hybrid-grader.js'),
    path.join(ROOT, 'src/ui/dom.js'),
    path.join(ROOT, 'src/ui/visual-diagrams.js'),
    path.join(ROOT, 'src/ui/inspector.js'),
    path.join(ROOT, 'src/ui/apps-showcase.js'),
    path.join(ROOT, 'src/main.js'),
  ];

  const bannedPatterns = [
    /\u2014/,
    /\bit['’]s\s+not\s+[^.,;]{2,50}[,-]\s*it['’]s\b/i,
    /\bisn['’]t\s+[^.,;]{2,50}[,-]\s*it['’]s\b/i,
    /\bnot\s+just\s+[^.,;]{2,40}[,-]\s*it['’]s\b/i,
    /\binstead\s+of\b/i,
    /\brather\s+than\b/i,
    /\bdelve\b/i,
    /\btapestry\b/i,
    /\btestament\b/i,
    /\bunderscor(?:es|ing)\b/i,
    /\bintricacies\b/i,
    /\bmultifaceted\b/i,
    /\bit\s+is\s+important\s+to\s+note\b/i,
    /\bit['’]s\s+important\s+to\s+note\b/i,
    /\bin\s+order\s+to\b/i,
    /\bplays\s+a\s+(?:key|pivotal)\s+role\b/i,
    /\bnot\s+only\s+that\b/i,
    /\bwhen\s+it\s+comes\s+to\b/i,
    /\bneedless\s+to\s+say\b/i,
    /\bthe\s+hard\s+part\s+isn['’]t\b/i,
    /\bthe\s+real\s+question\s+is\b/i,
    /\bhere['’]s\s+the\s+part\s+nobody\b/i,
    /\bthe\s+easy\s+half\b/i,
    /\bthe\s+hard\s+half\b/i,
    /\bstructural\s+pluralism\b/i,
    /\bgrade\s+its\s+own\s+homework\b/i,
    /\bearned\s+the\s+expensive\s+way\b/i,
    /\bSystems\s+Built\b/i,
    /\bCalibration\s+Lab\b/i,
    /\bProduction\s+Patterns\b/i,
    /paper-grain/i,
    /Newsreader/i,
    /Enable optional contact links in/i,
    /~80%/,
    /captured\s+judge\s+trace/i,
    /\bHarborline\b/i,
    /\bmarine\s+cargo\b/i,
    /\bDOC-FIN-07\b/,
    /\bKB-SLA-14\b/,
  ];

  const unsafeDom = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/;

  for (const file of publicFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    for (const re of bannedPatterns) {
      assert.equal(re.test(content), false, `Banned pattern ${re} found in ${rel}`);
    }
    if (file.endsWith('.js')) {
      assert.equal(unsafeDom.test(content), false, `Unsafe DOM API found in ${rel}`);
    }
  }

  const localDenylistPath = path.join(ROOT, 'tmp/confidentiality-denylist.txt');
  if (fs.existsSync(localDenylistPath)) {
    const terms = fs
      .readFileSync(localDenylistPath, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));

    const allTrackedFiles = [...publicFiles, path.join(ROOT, 'tests/qc-engine.test.js')];
    for (const file of allTrackedFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      for (const term of terms) {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.equal(new RegExp(escaped, 'i').test(content), false, `Confidential term matched in ${rel}`);
      }
    }
  }
});
