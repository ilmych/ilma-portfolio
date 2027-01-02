import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DOCUMENT_VERIFIER_PRESETS,
  runDeterministicAudit,
  analyzePoolDiversity,
  extractQuotedSpans,
  extractAssertedOptionLetters,
  extractNegatedOptionLetters,
  normalizeText,
  normalizeCitationText,
  verifyCitationMatch,
  verifyDocumentClaims,
  normalizeOptionForEquality,
} from '../src/engine/qc-engine.js';
import {
  ENZYME_TRIALS,
  HERO_CHART_CASE,
  getEnzymeChartSummary,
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

test('Clean sandbox item passes all evaluated deterministic checks with plausible distractors', () => {
  const clean = SANDBOX_TEMPLATES.clean.item;
  assert.ok(!/oasis/i.test(clean.options.D), 'Clean example distractor D must not contradict stem');
  const audit = runDeterministicAudit(clean);
  assert.equal(audit.verdict, 'pass', JSON.stringify(audit.checks.filter((c) => c.status === 'fail')));
  assert.equal(audit.failedCount, 0);
  assert.equal(findCheck(audit, 'DET-01').summary, 'Required fields present for 4-option item keyed to A.');
  assert.equal(findCheck(audit, 'DET-04').status, 'pass');
  assert.equal(findCheck(audit, 'DET-07').status, 'skip');
  assert.equal(findCheck(audit, 'DET-09').status, 'pass');
});

test('Case 01 passes BOTH RDG-HIS-14 and RDG-HIS-19 live in isolation, then catches DET-07 collision together', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-01-contradiction');
  assert.ok(!/two questions apart/i.test(spec.whyItMatters), 'Must not claim unsupported question distance');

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

test('Case 03 blind-solve specimen passes all evaluated deterministic checks', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-03-blindsolve');
  const audit = runDeterministicAudit(spec.item);
  assert.equal(audit.verdict, 'pass', JSON.stringify(audit.checks.filter((c) => c.status === 'fail')));
  assert.equal(audit.failedCount, 0);
  assert.ok(spec.sourceExcerpt.includes('urchins that ate young kelp'));
});

test('Editable default item catches 6 defects and passage-only fixedItem passes cleanly with no nonexistent graph', () => {
  assert.equal(SPECIMENS[0].id, 'case-04-editable', 'Editable question must be the first/default tab');
  const spec = SPECIMENS[0];
  const brokenAudit = runDeterministicAudit(spec.item);
  assert.equal(brokenAudit.verdict, 'fail');
  assert.equal(brokenAudit.failedCount, 6);
  for (const id of ['DET-03', 'DET-04', 'DET-05', 'DET-06', 'DET-08', 'DET-09']) {
    assert.equal(findCheck(brokenAudit, id).status, 'fail', `${id} should fail on editable broken draft`);
  }

  assert.equal(spec.fixedItem.hasVisualAsset, false);
  assert.ok(!/graph|figure/i.test(spec.fixedItem.stem), 'Passage-only example must not reference a nonexistent graph');
  const fixedAudit = runDeterministicAudit(spec.fixedItem);
  assert.equal(fixedAudit.verdict, 'pass', JSON.stringify(fixedAudit.checks.filter((c) => c.status === 'fail')));
  assert.equal(fixedAudit.failedCount, 0);
  assert.equal(findCheck(fixedAudit, 'DET-04').status, 'pass');
  assert.ok(findCheck(fixedAudit, 'DET-04').summary.includes('verbatim'));
  assert.equal(findCheck(fixedAudit, 'DET-06').status, 'pass');
});

test('DET-02 folds prose case, preserves science/operators, and counts only supplied options when blanks exist (M2)', () => {
  const partialBlank = runDeterministicAudit({
    ...BASE_ITEM,
    options: { A: '', B: 'Oxidative phosphorylation', C: '', D: 'Transcription in nuclei' },
  });
  const det02Partial = findCheck(partialBlank, 'DET-02');
  assert.equal(det02Partial.status, 'pass');
  assert.ok(det02Partial.summary.includes('2 supplied options (2 blank)'), `Bad partial summary: ${det02Partial.summary}`);
  assert.ok(!/all (?:4|four)/i.test(det02Partial.summary));

  const oneOption = runDeterministicAudit({
    ...BASE_ITEM,
    options: { A: 'Only one option', B: '', C: '', D: '' },
  });
  assert.equal(findCheck(oneOption, 'DET-02').status, 'skip');

  const shouldCollide = [
    ['Mitosis', 'mitosis'],
    ['True', 'true'],
    ['INCREASES', 'Increases'],
    ['−5', '-5'],
    ['5 − 3', '5 - 3'],
    ['The cell wall', 'the cell wall'],
    ['The Cell Wall', 'the cell wall'],
    ['THE CELL WALL', 'The cell wall'],
    ['Use the chart to estimate the final reading.', 'USE THE CHART TO ESTIMATE THE FINAL READING.'],
    ['Use the chart to estimate the final reading.', 'use the chart to estimate the final reading.'],
    ['Add the total mass of the two samples.', 'ADD THE TOTAL MASS OF THE TWO SAMPLES.'],
    ['Re-read the question before calculating the final value.', 'RE-READ THE QUESTION BEFORE CALCULATING THE FINAL VALUE.'],
    ['Use the chart.', 'USE THE CHART.'],
    ["Don't skip step 1.", "DON'T SKIP STEP 1."],
    ['Use all 5 samples.', 'USE ALL 5 SAMPLES.'],
    ['Round to the nearest 10th.', 'ROUND TO THE NEAREST 10TH.'],
    ['The result is a 3:2 ratio.', 'THE RESULT IS A 3:2 RATIO.'],
    ['I’m using the wrong scale.', 'I’M USING THE WRONG SCALE.'],
    ['Use a 3-sided figure.', 'USE A 3-SIDED FIGURE.'],
    ['Choose a 5-minute interval.', 'CHOOSE A 5-MINUTE INTERVAL.'],
    ['Use a -5% change.', 'USE A -5% CHANGE.'],
    ['Use 5 as the base.', 'USE 5 AS THE BASE.'],
    ['Plot 9 at the origin.', 'PLOT 9 AT THE ORIGIN.'],
    ['Give each group a 5-minute break.', 'GIVE EACH GROUP A 5-MINUTE BREAK.'],
    ['Make a 2-to-1 ratio.', 'MAKE A 2-TO-1 RATIO.'],
    ['Give the first team a point.', 'GIVE THE FIRST TEAM A POINT.'],
    ['Assign the second team a color.', 'ASSIGN THE SECOND TEAM A COLOR.'],
    ['Give Team 1 a point.', 'GIVE TEAM 1 A POINT.'],
    ['Give Room 2B a key.', 'GIVE ROOM 2B A KEY.'],
    ['Give the winner of Round 1 a point.', 'GIVE THE WINNER OF ROUND 1 A POINT.'],
    ['Give the red and blue team a point.', 'GIVE THE RED AND BLUE TEAM A POINT.'],
    ['Give the red, white, and blue team a point.', 'GIVE THE RED, WHITE, AND BLUE TEAM A POINT.'],
    ['Give the control and treatment group a label.', 'GIVE THE CONTROL AND TREATMENT GROUP A LABEL.'],
    ['In 2024 a storm hit.', 'IN 2024 A STORM HIT.'],
    ['Give teams 3 and 4 a point.', 'Give teams 3 and 4 A point.'],
    ['Give Group 2 a battery.', 'Give Group 2 A battery.'],
    ['In 1066 a battle took place.', 'In 1066 A battle took place.'],
    ['On June 15, 1215 a charter was signed.', 'ON JUNE 15, 1215 A CHARTER WAS SIGNED.'],
    ['In the 1920s a boom occurred.', 'IN THE 1920S A BOOM OCCURRED.'],
    ['Give teams 1-3 a bonus.', 'GIVE TEAMS 1-3 A BONUS.'],
    ['Give groups 1 through 4 a point.', 'Give groups 1 through 4 A point.'],
    ['Give teams 3 to 5 a bonus.', 'Give teams 3 to 5 A bonus.'],
    ['Give group 3 a current meter.', 'Give group 3 A current meter.'],
    ['Give team 4 a DC motor.', 'Give team 4 A DC motor.'],
    ['On 8 May 1945 a celebration began.', 'On 8 May 1945 A celebration began.'],
    ['At 9:30 a bell rang.', 'At 9:30 A bell rang.'],
    ['A decrease occurred in both plots.', 'a decrease occurred in both plots.'],
    ['A rise in temperature dried the soil.', 'a rise in temperature dried the soil.'],
    ['A drop of water evaporated.', 'a drop of water evaporated.'],
  ];
  for (const [a, b] of shouldCollide) {
    assert.equal(normalizeOptionForEquality(a), normalizeOptionForEquality(b));
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      options: { A: a, B: b, C: 'Distinct third choice', D: 'Distinct fourth choice' },
    });
    assert.equal(findCheck(audit, 'DET-02').status, 'fail');
  }

  // Pairwise mechanical ALL-CAPS prose collides with BOTH uppercase and lowercase variable A while keeping mixed-case distinct
  for (const [a, b, expectStatus] of [
    ['Read the value of A from the chart.', 'READ THE VALUE OF A FROM THE CHART.', 'fail'],
    ['Read the value of a from the graph.', 'READ THE VALUE OF A FROM THE GRAPH.', 'fail'],
    ['Read the value of A from the chart.', 'Read the value of a from the chart.', 'pass'],
  ]) {
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      options: { A: a, B: b, C: 'Distinct third choice', D: 'Distinct fourth choice' },
    });
    assert.equal(findCheck(audit, 'DET-02').status, expectStatus);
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
    ['The length is 2 pm.', 'The length is 2 Pm.'],
    ['The length is 2 nm.', 'The length is 2 Nm.'],
    ['The current is 5 A.', 'The current is 5 a.'],
    ['Use a 5 A fuse.', 'Use a 5 a fuse.'],
    ['Use a 2 A battery.', 'Use a 2 a battery.'],
    ['Use a 4 A DC motor.', 'Use a 4 a DC motor.'],
    ['Use wire A for this trial.', 'Use wire a for this trial.'],
    ['The variable A represents the area.', 'The variable a represents the area.'],
    ['The variable A must be positive.', 'The variable a must be positive.'],
    ['The variable A can be any real number.', 'The variable a can be any real number.'],
    ['The variable A will double.', 'The variable a will double.'],
    ['The variable A lies between 2 and 5.', 'The variable a lies between 2 and 5.'],
    ['Solve for A first.', 'Solve for a first.'],
    ['A travels farther.', 'a travels farther.'],
    ['A slows down first.', 'a slows down first.'],
    ['Find A using substitution.', 'Find a using substitution.'],
    ['Use A as the denominator.', 'Use a as the denominator.'],
    ['Use A instead of B.', 'Use a instead of B.'],
    ['At 5 A the fuse blows.', 'At 5 a the fuse blows.'],
    ['Compare 5 A with 10 A.', 'Compare 5 a with 10 a.'],
    ['In the lab, Group A doubled.', 'In the lab, Group a doubled.'],
    ['Give Group A a point.', 'Give Group a a point.'],
    ['Compare the red team and Group A.', 'Compare the red team and Group a.'],
  ];
  for (const [a, b] of shouldStayDistinct) {
    assert.notEqual(normalizeOptionForEquality(a), normalizeOptionForEquality(b));
    const audit = runDeterministicAudit({
      ...BASE_ITEM,
      options: { A: a, B: b, C: 'Distinct third choice', D: 'Distinct fourth choice' },
    });
    assert.equal(findCheck(audit, 'DET-02').status, 'pass');
  }
});

test('DET-03 flags option-length imbalance and skips short-phrase options (<=5 words)', () => {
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
  assert.equal(findCheck(cued, 'DET-03').name, 'Option-Length Balance');

  const shortOptions = runDeterministicAudit({
    ...BASE_ITEM,
    options: { A: 'Mitochondria', B: 'Ribosomes', C: 'Golgi body', D: 'Lysosomes' },
  });
  assert.equal(findCheck(shortOptions, 'DET-03').status, 'skip');
});

test('DET-04 rejects ALL H1 false-pass classes through complete audit path (ellipses, grouped digits, spaced minus, short numeric, units, raw spacing)', () => {
  const h1RejectCases = [
    {
      label: 'ellipsis short numeric mismatch (42% vs 79%)',
      passage: 'In the final survey, crop yield fell to 42% of the previous harvest.',
      rationale: 'Choice A is correct. The passage states "crop yield fell to … 79%".',
    },
    {
      label: 'grouped digits (1,200 vs 200)',
      passage: 'Crystals were held at 1,200 degrees during annealing.',
      rationale: 'Choice A is correct. The passage states "200 degrees" during annealing.',
    },
    {
      label: 'spaced Unicode minus (− 12 vs 12)',
      passage: 'The measurements stayed at − 12 degrees overnight.',
      rationale: 'Choice A is correct. The passage states "12 degrees" overnight.',
    },
    {
      label: 'spaced ASCII minus (- 12 vs 12)',
      passage: 'The measurements stayed at - 12 degrees overnight.',
      rationale: 'Choice A is correct. The passage states "12 degrees" overnight.',
    },
    {
      label: 'adjacent minus (-12 vs 12)',
      passage: 'Temperatures dropped to -12 degrees along the ridge.',
      rationale: 'Choice A is correct. Per the passage, "12 degrees" along the ridge.',
    },
    {
      label: 'short numeric quote missing percent ("42" vs "42%")',
      passage: 'The final result of the survey was 42%.',
      rationale: 'Choice A is correct. The passage states "42".',
    },
    {
      label: 'case-sensitive unit mismatch (5 mg vs 5 Mg)',
      passage: 'Each sample received 5 mg of salt before mixing.',
      rationale: 'Choice A is correct. Per the passage, "5 Mg of salt" was added.',
    },
    {
      label: 'operator flip (x < 12 vs x > 12)',
      passage: 'The final result of the survey was x < 12.',
      rationale: 'Choice A is correct. The passage states "The final result of the survey was x > 12."',
    },
    {
      label: 'decimal truncation via trailing period ("12." vs "12.5")',
      passage: 'At dawn the meter recorded 12.5 degrees.',
      rationale: 'Choice A is correct. The passage states "At dawn the meter recorded 12."',
    },
    {
      label: 'NBSP after Unicode minus ("−\\u00a012" vs "12")',
      passage: 'The measurements stayed at −\u00a012 degrees overnight.',
      rationale: 'Choice A is correct. The passage states "12 degrees".',
    },
    {
      label: 'narrow NBSP thousands separator ("1\\u202f200" vs "200")',
      passage: 'Crystals were held at 1\u202f200 degrees during annealing.',
      rationale: 'Choice A is correct. The passage states "200 degrees".',
    },
    {
      label: 'spaced percent sign ("42 %" vs "42")',
      passage: 'The final survey reported 42 % adoption across sites.',
      rationale: 'Choice A is correct. The passage states "42".',
    },
    {
      label: 'straight single-quoted numeric citation (\'79%\' vs \'42%\')',
      passage: 'The final survey reported 42% adoption across sites.',
      rationale: "Choice A is correct. The passage states '79%'.",
    },
    {
      label: 'signed after equals (T=− 12 vs 12)',
      passage: 'The measurements stayed at T=− 12 degrees.',
      rationale: 'Choice A is correct. The passage states "12 degrees".',
    },
    {
      label: 'signed with newline and 8 spaces (T=−\\n12 / −        12 vs 12)',
      passage: 'The measurements stayed at −        12 degrees.',
      rationale: 'Choice A is correct. The passage states "12 degrees".',
    },
    {
      label: 'leading decimal sign (−.5 vs .5)',
      passage: 'At dawn the meter recorded −.5 degrees.',
      rationale: 'Choice A is correct. The passage states ".5 degrees".',
    },
    {
      label: 'grouped prefix comma (1,200 vs "Crystals were held at 1,")',
      passage: 'Crystals were held at 1,200 degrees.',
      rationale: 'Choice A is correct. The passage states "Crystals were held at 1,".',
    },
    {
      label: 'fraction and exponent (1/2 and 10^2 vs 2)',
      passage: 'At dawn the meter recorded 1/2 degrees and 10^2 Pa.',
      rationale: 'Choice A is correct. The passage states "2 degrees".',
    },
    {
      label: 'single-quoted seconds (\'12s\' vs 42s)',
      passage: 'The reported duration was 42s for this experiment.',
      rationale: "Choice A is correct. The passage states '12s'.",
    },
    {
      label: 'coordinated adjacent quotes (\'42%\' and \'79%\')',
      passage: 'In the final survey, crop yield fell to 42% of the previous harvest.',
      rationale: "Choice A is correct. The passage states '42%' and '79%'.",
    },
    {
      label: 'negative currency (−$12 vs $12)',
      passage: 'The balance changed by −$12 million overnight.',
      rationale: 'Choice A is correct. The passage states "$12 million".',
    },
    {
      label: 'decimal truncation (12 vs 12.5)',
      passage: 'Temperatures fell to 12.5 degrees before sunrise.',
      rationale: 'Choice A is correct. The passage states "fell to 12".',
    },
    {
      label: 'Unicode currency prefix (₹825 vs 825)',
      passage: 'The grant was ₹825 per student.',
      rationale: 'Choice A is correct. The passage states "825 per student".',
    },
    {
      label: 'spaced currency prefix ($ 825 and €\\u00a0825 vs 825)',
      passage: 'The grant was €\u00a0825 per student.',
      rationale: 'Choice A is correct. The passage states "825 per student".',
    },
    {
      label: 'country & ISO currency prefix/suffix (US$825, USD 825, 825 € vs 825)',
      passage: 'The grant was 825 € per student.',
      rationale: 'Choice A is correct. The passage states "825".',
    },
    {
      label: 'multi-space, newline, and hair-space digit groups (3  625 / 3\\n625 / 3\\u200a625)',
      passage: 'The sample included 3\u200a625 cells.',
      rationale: 'Choice A is correct. The passage states "625 cells".',
    },
    {
      label: 'spaced fraction and fraction slash (3 / 8 and 3⁄8 vs 8)',
      passage: 'The dose was 3 / 8 units and 3⁄8 molar.',
      rationale: 'Choice A is correct. The passage states "8 units".',
    },
    {
      label: 'Unicode superscript, caret power, scientific e/times/parenthesized exponent (10², 10^−4, 7.1e-4, 7.1 × 10⁴, 10^(-4))',
      passage: 'The dose was 10² units, 10^−4 Pa, 7.1e-4 M, 7.1 × 10⁴ g, and 10^(-4) L.',
      rationale: 'Choice A is correct. The passage states "10".',
    },
    {
      label: 'mixed fraction and vulgar fraction (3 1/2 and 3½ vs 3)',
      passage: 'The beam measured 3 1/2 meters and 3½ inches.',
      rationale: 'Choice A is correct. The passage states "1/2 meters".',
    },
    {
      label: 'inequality / approximation prefix (< 0.05, ≤ 12, ≈ 12 vs bare number)',
      passage: 'The p-value was < 0.05 and the mass was ≈ 12 grams.',
      rationale: 'Choice A is correct. The passage states "0.05".',
    },
    {
      label: 'temperature scale truncation (12°C vs 12°)',
      passage: 'The sample reached 12°C in trial 1.',
      rationale: 'Choice A is correct. The passage states "12°".',
    },
    {
      label: 'coordinated quotes after "According to the passage," ("35%" and "41%")',
      passage: 'The study reports a rate of 35% in the final sample.',
      rationale: 'Choice A is correct. According to the passage, “35%” and “41%” were measured.',
    },
    {
      label: 'long first quote coordinated with fabricated short second quote',
      passage: 'The researcher took measurements in each of the seven districts at the same time every morning and recorded the total daily precipitation at the end of each week throughout the rainy season. The reading was 35 mm.',
      rationale: 'Choice A is correct. The passage states “The researcher took measurements in each of the seven districts at the same time every morning and recorded the total daily precipitation at the end of each week throughout the rainy season” and “41 mm”.',
    },
    {
      label: 'post-attributed coordinated quotes ("41%" and "35%", according to the passage)',
      passage: 'The study reports a rate of 35% in the final sample.',
      rationale: 'Choice A is correct. “41%” and “35%”, according to the passage.',
    },
    {
      label: 'long multiline single-quoted citation with wrong final number',
      passage: 'The team measured the water level in the cylinder and noted the reading.\nThe final reading was 28 seconds.',
      rationale: "Choice A is correct. The passage states 'The team measured the water level in the cylinder and noted the reading.\nThe final reading was 82 seconds.'.",
    },
    {
      label: 'plural possessive inside single-quoted citation (students’ / teachers’ / researchers’ / classes’)',
      passage: 'For the year, the students’ mean rose to 71%.',
      rationale: 'Choice A is correct. The passage states ‘the students’ mean rose to 81%’.',
    },
    {
      label: 'tight variable comparison (p<0.025, p<=0.025, p≈0.025 vs 0.025)',
      passage: 'The result was significant at p<0.025.',
      rationale: 'Choice A is correct. The passage states “0.025”.',
    },
    {
      label: 'single-line-wrapped mixed fraction (4\\n3/8 vs 3/8)',
      passage: 'The recipe calls for 4\n3/8 cups of flour.',
      rationale: 'Choice A is correct. The passage states “3/8 cups of flour”.',
    },
    {
      label: 'compact scientific x notation (6.4x10^7 vs 7)',
      passage: 'The mass was 6.4x10^7 grams.',
      rationale: 'Choice A is correct. The passage states “7 grams”.',
    },
    {
      label: 'full ISO-4217 currency prefix & suffix (PKR 438, KES 438, 438 BDT vs 438)',
      passage: 'The textbook allowance was PKR 438 and 438 BDT per class.',
      rationale: 'Choice A is correct. The passage states “438”.',
    },
    {
      label: 'compound comparison x<y and y>15 does not confuse HTML tag detector',
      passage: 'The accepted test scores satisfy x<y and y>15 points.',
      rationale: 'Choice A is correct. The passage states “15”.',
    },
    {
      label: 'signed spaced ISO currency (PKR − 630 vs − 630)',
      passage: 'The grant changed by PKR − 630 per term.',
      rationale: 'Choice A is correct. The passage states “− 630”.',
    },
    {
      label: 'grouped/large whole part mixed fraction (1,250\\n5/16 vs 5/16)',
      passage: 'The measured mass was 1,250\n5/16 grams.',
      rationale: 'Choice A is correct. The passage states “5/16 grams”.',
    },
    {
      label: 'line-wrapped American-style comma-inside-quotes list catches fabricated final item',
      passage: 'The first survey recorded 44% in autumn and 52% in winter.',
      rationale: 'Choice A is correct. The passage lists “52%,”\n“winter,” and “88%.”',
    },
    {
      label: 'single-quoted possessive ending in plural noun with trailing phrase catches fabricated number',
      passage: 'Last year, the students’ average rose by 12 points following the intervention.',
      rationale: 'Choice A is correct. The passage states ‘the students’ average rose by 92 points’ following the intervention.',
    },
    {
      label: 'affirmative "not only ... but also" checks first citation too',
      passage: 'The survey found 46% in spring and 63% in autumn.',
      rationale: 'Choice A is correct. The passage not only reports “86%” but also mentions “63%”.',
    },
    {
      label: 'ambiguous ISO currency TRY in non-keyword monetary sentence (charged TRY 750 for admission)',
      passage: 'The museum charged TRY 750 for admission.',
      rationale: 'Choice A is correct. The passage states “750”.',
    },
    {
      label: 'spaced <p and p>27 is not confused with HTML boolean attributes',
      passage: 'A valid pair satisfies a <p and p>27 points.',
      rationale: 'Choice A is correct. The passage states “27”.',
    },
    {
      label: 'isolated vulgar fraction quote (⅞) from mixed number fails rather than skipping',
      passage: 'The measured length was 2,475\n  ⅞ inches.',
      rationale: 'Choice A is correct. The passage states “⅞”.',
    },
    {
      label: 'paired sentence-level attribution catches fabricated second quote (reports "46%" for May and "83%" for June)',
      passage: 'In May, 46% of families walked to school. In June, 63% of families walked to school.',
      rationale: 'Choice A is correct. The passage reports “46%” for May and “83%” for June.',
    },
    {
      label: 'negation inside earlier quote ("the river did not flood") does not suppress subsequent citation',
      passage: 'After 12 mm of rain, the river did not flood.',
      rationale: 'Choice A is correct. The passage states “the river did not flood” and reports “92 mm of rain”.',
    },
    {
      label: 'indirect clause attribution ("states that the June figure was \\"83%\\"") and affirmative "not X but Y" correction',
      passage: 'In May, 46% of families walked to school. In June, 63% of families walked to school.',
      rationale: 'Choice A is correct. According to the passage, the June figure was not “46%” but “83%”.',
    },
    {
      label: 'anaphoric "it" follow-up sentence checks fabricated quote',
      passage: 'In May, 46% of families walked to school. In June, 63% of families walked to school.',
      rationale: 'Choice A is correct. The passage states “63%” for June. For May, it states “86%”.',
    },
    {
      label: 'parenthetical ", not X, and Y" (outside & American inside-quote comma) still checks fabricated Y',
      passage: 'On Monday, the class collected 24 cans. On Tuesday, the class collected 38 cans.',
      rationale: 'Choice A is correct. The passage gives “24 cans” for Monday, not “48 cans”, and “58 cans” for Tuesday.',
    },
    {
      label: 'American inside-quote comma in parenthetical ", not X," still checks fabricated Y',
      passage: 'On Monday, the class collected 24 cans. On Tuesday, the class collected 38 cans.',
      rationale: 'Choice A is correct. The passage gives “24 cans” for Monday, not “48 cans,” and “58 cans” for Tuesday.',
    },
    {
      label: 'affirmative passage report of negative physical bound ("did not rise above") checks fabricated bound',
      passage: 'The tank held 12 liters at noon. The water level did not rise above 18 liters that afternoon.',
      rationale: 'Choice A is correct. The passage states that the water level did not rise above “28 liters”.',
    },
    {
      label: 'paired affirmative quote + negative physical bound ("never exceeded") checks fabricated bound',
      passage: 'The tank held 12 liters at noon. The water level did not rise above 18 liters that afternoon.',
      rationale: 'Choice A is correct. The passage reports “12 liters” at noon and says that the water level never exceeded “28 liters”.',
    },
    {
      label: 'affirmative passage report of negative inclusion ("did not include") checks fabricated noun',
      passage: 'On Tuesday, the class collected 38 cans. The total did not include bottles.',
      rationale: 'Choice A is correct. The passage says that the total did not include “jars”.',
    },
    {
      label: 'According to the passage compound negative inclusion checks fabricated noun',
      passage: 'On Saturday, the class packed 25 kits. The count did not include boxes.',
      rationale: 'Choice A is correct. According to the passage, the class packed “25 kits” on Saturday and the count did not include “crates”.',
    },
    {
      label: 'According to the passage factual exclusion verb ("excluded") checks fabricated noun',
      passage: 'On Saturday, the class packed 25 kits. The count excluded boxes.',
      rationale: 'Choice A is correct. According to the passage, the count excluded “crates”.',
    },
    {
      label: 'parenthetical negation with focus adverb/nor/and not/either resumes outer affirmative attribution',
      passage: 'On Friday, the class packed 16 kits. On Saturday, the class packed 25 kits.',
      rationale: 'Choice A is correct. The passage gives “16 kits” for Friday, not “15 kits” or even “14 kits”, and “35 kits” for Saturday.',
    },
    {
      label: 'embedded non-passage subject inside passage report ("The passage says the answer key gives") still verifies',
      passage: 'The answer key gives 25 kits for Saturday.',
      rationale: 'Choice A is correct. The passage says the answer key gives “35 kits”.',
    },
    {
      label: 'shared factual subject across and/but ("measured 27 liters and did not include snowmelt") verifies fabricated noun',
      passage: 'The class measured 27 liters of water on Tuesday and did not include rainwater.',
      rationale: 'Choice A is correct. The passage says that the class measured “27 liters” and did not include “snowmelt”.',
    },
    {
      label: 'embedded contrastive that-clause ("states that one student wrote 27 liters but another wrote 37 liters") verifies both',
      passage: 'One student wrote 27 liters and another wrote 25 liters.',
      rationale: 'Choice A is correct. The passage states that one student wrote “27 liters” but another wrote “37 liters”.',
    },
    {
      label: 'coordinated that-clause pronoun ("says that the count was 46 bottles and that it excluded jars") verifies fabricated noun',
      passage: 'The science club collected 46 bottles at the river. The count excluded cans and items found on the trail.',
      rationale: 'Choice A is correct. The passage says that the count was "46 bottles" and that it excluded "jars".',
    },
    {
      label: 'contrastive corrective clauses ("never gives X but does give Y", "never mentions X, only Y") verify fabricated Y',
      passage: 'The science club collected 46 bottles at the river.',
      rationale: 'Choice A is correct. The passage never gives "64 bottles" but does give "99 bottles".',
    },
    {
      label: 'comma-only corrective clause ("never mentions X, only Y") verifies fabricated Y',
      passage: 'The science club collected 46 bottles at the river.',
      rationale: 'Choice A is correct. The passage never mentions "64 bottles", only "99 bottles".',
    },
    {
      label: 'coordinated factual pronoun without "that" ("says the shipment was X and it excluded Y") verifies Y',
      passage: 'The library received 72 books on Friday. The shipment excluded magazines and maps.',
      rationale: 'Choice A is correct. The passage says the shipment was "72 books" and it excluded "newspapers".',
    },
    {
      label: 'anaphoric "It does, however, list Y" with parenthetical discourse adverb verifies Y',
      passage: 'The library received 72 books on Friday. The shipment excluded magazines and maps.',
      rationale: 'Choice A is correct. The text does not list "92 books". It does, however, list "62 books".',
    },
    {
      label: 'passage-attributed "According to the passage, the answer is Y" verifies fabricated Y',
      passage: 'The library received 72 books on Friday. The shipment excluded magazines and maps.',
      rationale: 'Choice A is correct. According to the passage, the answer is "62 books". "92 books" contradicts that figure.',
    },
    {
      label: 'contrastive "but it did not include" and "but it contained no" preserve outer factual subject',
      passage: 'The shipment contained 72 books and no magazines.',
      rationale: 'Choice A is correct. The passage says the shipment was "72 books" but it did not include "newspapers".',
    },
    {
      label: 'factual "but it contained no Y" verifies fabricated Y',
      passage: 'The shipment contained 72 books and no magazines.',
      rationale: 'Choice A is correct. The passage says the shipment held "72 books", but it contained no "newspapers".',
    },
    {
      label: 'passage-attributed "According to the passage, the correct answer is Y" verifies fabricated Y',
      passage: 'The shipment contained 72 books and no magazines.',
      rationale: 'Choice A is correct. According to the passage, the correct answer is "62 books".',
    },
    {
      label: 'post-quote appearance attribution ("The phrase Y appears in the passage.") verifies fabricated Y',
      passage: 'The shipment contained 72 books and no magazines.',
      rationale: 'Choice A is correct. The phrase "62 books" appears in the passage.',
    },
    {
      label: 'adverbial & passive post-quote occurrence attribution ("also appear", "appear twice", "is taken directly from") verifies fabricated Y',
      passage: 'The aquarium received twelve seahorses on Monday. The shipment included a feeding guide.',
      rationale: 'Choice A is correct. The passage mentions "twelve seahorses". The words "twenty seahorses" also appear in the passage.',
    },
    {
      label: 'factual existential negation ("but there were no Y") preserves outer factual subject and verifies fabricated Y',
      passage: 'The aquarium received twelve seahorses on Monday. The shipment included a feeding guide.',
      rationale: 'Choice A is correct. The passage reports that the shipment included "twelve seahorses", but there were no "spare filters".',
    },
    {
      label: 'direct reported factual non-existence ("The passage says there were no Y") verifies fabricated Y',
      passage: 'The field team located eight active nests on the east cliff in May. Nothing hatched until June.',
      rationale: 'Choice A is correct. The passage states "eight active nests". The passage says there were no "abandoned burrows".',
    },
    {
      label: 'post-quote passage attribution ("appears near the end of the passage", "is a direct quotation from") verifies fabricated Y',
      passage: 'The field team located eight active nests on the east cliff in May. Nothing hatched until June.',
      rationale: 'Choice A is correct. The passage states "eight active nests". The phrase "ten empty nests" appears near the end of the passage.',
    },
    {
      label: 'passage resumes speaking after external relative clause ("Unlike choice C, which lists X, the passage states Y")',
      passage: 'The field team located eight active nests on the east cliff in May. Nothing hatched until June.',
      rationale: 'Choice A is correct. Unlike choice C, which lists "ten empty nests", the passage states "four broken eggs".',
    },
    {
      label: 'open-verb reported factual no ("noticed no", "revealed no", "reports no") verifies fabricated Y',
      passage: 'The volunteers inspected the pier after the storm. They counted twelve loose boards on the north side and marked each one with chalk.',
      rationale: 'Choice A is correct. According to the passage, the group noticed no "broken railings".',
    },
    {
      label: 'cleft post-quote passage verb ("Y is what the passage actually says") verifies fabricated Y',
      passage: 'The volunteers inspected the pier after the storm. They counted twelve loose boards on the north side and marked each one with chalk.',
      rationale: 'Choice A is correct. "fifteen loose boards" is what the passage actually says.',
    },
    {
      label: 'option + primary passage attribution ("appears in option C as well as in the passage", "in choice C is quoted directly from the passage") verifies fabricated Y',
      passage: 'The volunteers inspected the pier after the storm. They counted twelve loose boards on the north side and marked each one with chalk.',
      rationale: 'Choice A is correct. "twenty loose boards" appears in option C as well as in the passage.',
    },
  ];

  for (const tc of h1RejectCases) {
    const audit = runDeterministicAudit({ ...BASE_ITEM, passage: tc.passage, rationale: tc.rationale });
    const det04 = findCheck(audit, 'DET-04');
    assert.equal(det04.status, 'fail', `H1 regression (${tc.label}): expected DET-04 fail, got ${det04.status} (${det04.summary})`);
  }

  // Matched valid H1 controls must PASS cleanly (no over-blocking)
  const h1PassCases = [
    {
      label: 'Swiss digit-group apostrophe inside straight & smart single quotes',
      passage: "The census lists 1'250 residents and 1’250 households.",
      rationale: "Choice A is correct. The passage states '1'250 residents' and ‘1’250 households’.",
    },
    {
      label: 'Adjacent trial number does not steal currency prefix from $825',
      passage: 'In Trial 1 $825 was spent.',
      rationale: 'Choice A is correct. The passage states "Trial 1" and "$825 was spent".',
    },
    {
      label: 'Paragraph break separates two numbers (not grouped)',
      passage: 'See Trial 1\n\n625 cells were counted.',
      rationale: 'Choice A is correct. The passage states "625 cells".',
    },
    {
      label: 'Step colon does not merge with following count',
      passage: 'Step 3: 8 units were added.',
      rationale: 'Choice A is correct. The passage states "8 units".',
    },
    {
      label: 'Complete multiline single-quoted citation matches',
      passage: 'The team measured the water level in the cylinder and noted the reading.\nThe final reading was 28 seconds.',
      rationale: "Choice A is correct. The passage states 'The team measured the water level in the cylinder and noted the reading.\nThe final reading was 28 seconds.'.",
    },
    {
      label: 'Negated contrast quote is not misattributed',
      passage: 'The study reports a rate of 35% in the final sample.',
      rationale: 'Choice A is correct. The passage states "35%", not "41%".',
    },
    {
      label: 'Negated coordinated alternatives do not regain attribution (reports "32%", not "93%" or "94%")',
      passage: 'The survey found 32% in April, 39% in May, and 51% in June.',
      rationale: 'Choice A is correct. The passage reports “32%”, not “93%” or “94%”.',
    },
    {
      label: 'Valid plural possessive inside single-quoted citation passes cleanly',
      passage: 'For the year, the students’ mean rose to 71%.',
      rationale: 'Choice A is correct. The passage states ‘the students’ mean rose to 71%’.',
    },
    {
      label: 'Tight equality (p=0.025) allows quoting "0.025"',
      passage: 'The result was significant at p=0.025.',
      rationale: 'Choice A is correct. The passage states “0.025”.',
    },
    {
      label: 'Later unquoted plural possessive does not swallow single-quoted word',
      passage: 'The topic was wetlands in this chapter.',
      rationale: "Choice A is correct. The passage mentions 'wetlands' in the researchers' introduction.",
    },
    {
      label: 'Uppercase English ALL / TRY before non-monetary count is not treated as currency',
      passage: 'The directions say to count ALL 5 groups, find the sum of ALL 7 numbers, and list the TOP 4 scores per class.',
      rationale: 'Choice A is correct. The passage states “5 groups”, “7 numbers”, and “4 scores”.',
    },
    {
      label: 'Distractor attribution ("option B gives", "while the student wrote") does not trigger false DET-04 fail',
      passage: 'On Monday, the class collected 24 cans. On Tuesday, the class collected 38 cans.',
      rationale: 'Choice A is correct. The passage reports “38 cans” for Tuesday, whereas option B gives “48 cans” and the student wrote “58 cans”.',
    },
    {
      label: 'Post-quote rejection ("so X is incorrect", "cannot be X", "rules out X") does not trigger false DET-04 fail',
      passage: 'On Monday, the class collected 24 cans. On Tuesday, the class collected 38 cans.',
      rationale: 'Choice A is correct. The passage reports “38 cans” for Tuesday, which rules out “48 cans”, so the answer cannot be “58 cans” and “62 cans” is incorrect.',
    },
    {
      label: 'Parenthetical ", not X," followed by valid Y passes cleanly',
      passage: 'On Monday, the class collected 24 cans. On Tuesday, the class collected 38 cans.',
      rationale: 'Choice A is correct. The passage gives “24 cans” for Monday, not “48 cans,” and “38 cans” for Tuesday.',
    },
    {
      label: 'Valid negative physical bound ("did not rise above 18 liters") passes cleanly',
      passage: 'The tank held 12 liters at noon. The water level did not rise above 18 liters that afternoon.',
      rationale: 'Choice A is correct. The passage states that the water level did not rise above “18 liters”.',
    },
    {
      label: 'Quantified distractor rejection ("rules out both X and Y", "making both X and Y incorrect") passes cleanly',
      passage: 'On Saturday, the class packed 25 kits.',
      rationale: 'Choice A is correct. The passage gives “25 kits”, which rules out both “35 kits” and “41 kits”.',
    },
    {
      label: 'External speakers in follow-up clauses ("while a student answered", "the worksheet says", "but C says", "student response reads") pass cleanly',
      passage: 'On Saturday, the class packed 25 kits.',
      rationale: 'Choice A is correct. The passage states “25 kits”, while a student answered “35 kits”, the worksheet says “41 kits”, and C says “50 kits”.',
    },
    {
      label: 'Magnitude & imperative rejections ("cross out", "ten too many", "an overestimate") pass cleanly',
      passage: 'On Saturday, the class packed 25 kits.',
      rationale: 'Choice A is correct. The passage gives “25 kits”, which makes “35 kits” an overestimate, so “41 kits” is ten too many and cross out “50 kits”.',
    },
    {
      label: 'External artifact verbs & modal/adverb rejections ("worksheet shows", "are both wrong", "would be too much") pass cleanly',
      passage: 'The class measured 27 liters of water on Tuesday.',
      rationale: 'Choice A is correct. The passage gives “27 liters”, whereas the worksheet shows “37 liters”, so “37 liters” and “45 liters” are both wrong and “50 liters” would be too much.',
    },
    {
      label: 'External board tables, modal overstate, falls short, and is not the stated total pass cleanly',
      passage: 'The science club collected 46 bottles at the river.',
      rationale: 'Choice A is correct. The passage states "46 bottles", but the table on the board shows "64 bottles", so "64 bottles" would overstate the total, "36 bottles" falls short of the count, and "64 bottles" is not the stated total.',
    },
    {
      label: 'Contrastive corrective clauses ("never gives X but does give Y", "never mentions X, only Y") pass cleanly for valid Y',
      passage: 'The science club collected 46 bottles at the river.',
      rationale: 'Choice A is correct. The passage never gives "64 bottles" but does give "46 bottles".',
    },
    {
      label: 'External textbook/manual/booklet tables ("though the table in the separate textbook says") are excluded cleanly',
      passage: 'The library received 72 books on Friday. The shipment excluded magazines and maps.',
      rationale: 'Choice A is correct. The passage reports "72 books", but the table in the separate textbook says "92 books".',
    },
    {
      label: 'Possessive external handbook table and prepositional lab manual frame are excluded cleanly',
      passage: 'The shipment contained 72 books and no magazines.',
      rationale: 'Choice A is correct. The passage says "72 books", although the handbook’s table lists "62 books". In the lab manual, the table says "92 books".',
    },
    {
      label: 'Contrastive external choice possessive & relative clauses ("in contrast to choice C’s", "unlike choice C, which says") are excluded cleanly',
      passage: 'The aquarium received twelve seahorses on Monday. The shipment included a feeding guide.',
      rationale: 'Choice A is correct. The text says "twelve seahorses", unlike choice C, which says "twenty seahorses", and in contrast to choice B’s "thirty seahorses".',
    },
    {
      label: 'Local external antecedent before "it" ("eliminate choice C because it lists X") and reader absence ("won’t find the words") pass cleanly',
      passage: 'The field team located eight active nests on the east cliff in May. Nothing hatched until June.',
      rationale: 'Choice A is correct. The passage states "eight active nests". You won\'t find the words "ten empty nests" in the passage. We can eliminate choice C because it lists "ten empty nests".',
    },
    {
      label: 'Contrastive comparison ("Compare X in choice C with Y in the passage") keeps choice C excluded and passage quote verified',
      passage: 'The volunteers inspected the pier after the storm. They counted twelve loose boards on the north side and marked each one with chalk.',
      rationale: 'Choice A is correct. Compare "twenty loose boards" in choice C with "twelve loose boards" in the passage.',
    },
    {
      label: 'Reader-subject attribution ("We read X in the second sentence of the passage") verifies valid passage quote',
      passage: 'The volunteers inspected the pier after the storm. They counted twelve loose boards on the north side and marked each one with chalk.',
      rationale: 'Choice A is correct. We read "twelve loose boards" in the second sentence of the passage.',
    },
    {
      label: 'Sentence-level source attribution, reader can see, semicolon external wording, comparison, wrongly claims, and contrastive wording',
      passage: 'The park crew checked the nursery at sunrise. They recorded six new shoots beside the fence.',
      rationale: 'Choice A is correct. According to the last sentence, the group recorded "six new shoots". We can see "six new shoots" in the passage. Compare "six new shoots" in the passage to "nine new shoots" in choice C. Option C wrongly claims that the passage says "nine new shoots". The passage states "six new shoots"; "nine new shoots" is the wording of choice C.',
    },
    {
      label: 'Context-dependent uppercase English ISO words (TOP 5, ALL 5) match verbatim, as whitespace variants, in ellipsis excerpts, and in mixed-context quotes with real currencies (TRY)',
      passage: 'She ranked among the TOP 5 in the class. Please select ALL 5 of the choices. We chose ALL 5 finalists for the team. The TOP 5 in the race each won TRY 500 in prize money. The organizers paid TRY 5 for ALL 5 tickets in advance.',
      rationale: 'Choice A is correct. The passage states "TOP 5 in the class", "ranked … TOP 5 in the class", "TOP 5  in the class", "Please … ALL 5 of the choices", "We chose ALL 5 … for the team", "TOP 5 in the race each won TRY 500", "TOP 5 in the race each won TRY 500 … prize money", "TOP 5  in the race each won TRY 500 in prize money", "TRY 5 for ALL 5", and "paid … TRY 5 for ALL 5".',
    },
  ];
  for (const tc of h1PassCases) {
    const audit = runDeterministicAudit({ ...BASE_ITEM, passage: tc.passage, rationale: tc.rationale });
    const det04 = findCheck(audit, 'DET-04');
    assert.equal(det04.status, 'pass', `H1 control (${tc.label}): expected DET-04 pass, got ${det04.status} (${det04.summary})`);
  }

  // Standalone negated citations (every quoting verb, comma before quote, and post-quote locator) must skip
  for (const negRat of [
    'Choice A is correct. The passage does not say “93%” or “94%”.',
    'Choice A is correct. The passage does not report a rate of “88%” or “91%”.',
    'Choice A is correct. The passage does not claim “88%” or “91%”.',
    'Choice A is correct. The passage never records “88%” or “91%”.',
    'Choice A is correct. The passage does not say, “Only 86% responded.”',
    'Choice A is correct. The passage does not mention “86%” in the first paragraph.',
    'Choice A is correct. Nothing in the passage supports “86%”.',
    'Choice A is correct. You will not find “86%” in the passage.',
    'Choice A is correct. The passage contains no description of “86%”.',
    'Choice A is correct. It would be inaccurate to say that the passage reports “86%”.',
    'Choice A is correct. It is not true that the passage says “86%”.',
    'Choice A is correct. We cannot reasonably claim that the passage says “86%”.',
    'Choice A is correct. You cannot infer from the passage that the author wrote “86%”.',
    'Choice A is correct. The passage includes no further details about “86%”.',
  ]) {
    const negCoordSkip = runDeterministicAudit({
      ...BASE_ITEM,
      passage: 'The survey found 32% in April, 39% in May, and 51% in June.',
      rationale: negRat,
    });
    assert.equal(findCheck(negCoordSkip, 'DET-04').status, 'skip', `Expected skip for: ${negRat}`);
  }

  // Raw internal spacing difference ("12   degrees" vs "12 degrees") MUST NOT claim verbatim!
  const spacingAudit = runDeterministicAudit({
    ...BASE_ITEM,
    passage: 'At dawn the meter recorded 12 degrees.',
    rationale: 'Choice A is correct. The passage states "12   degrees".',
  });
  const spacingDet04 = findCheck(spacingAudit, 'DET-04');
  assert.equal(spacingDet04.status, 'pass');
  assert.ok(!spacingDet04.summary.includes('verbatim'), `Collapsed spacing must NOT say verbatim: ${spacingDet04.summary}`);
  assert.ok(spacingDet04.summary.includes('spacing, case, or edge punctuation'));

  // Valid ellipsis excerpt with short numeric tail ("42%") passes as excerpt (not verbatim)
  const validExcerpt = runDeterministicAudit({
    ...BASE_ITEM,
    passage: 'In the final survey, crop yield fell to 42% of the previous harvest.',
    rationale: 'Choice A is correct. The passage states "crop yield fell to … 42%".',
  });
  const exDet04 = findCheck(validExcerpt, 'DET-04');
  assert.equal(exDet04.status, 'pass');
  assert.ok(exDet04.summary.includes('excerpt') && !exDet04.summary.includes('verbatim'));

  // Single non-numeric attributed quote reports why it was skipped rather than "no attributed citations"
  const tinyAlpha = runDeterministicAudit({
    ...BASE_ITEM,
    passage: 'The sample uses variable x throughout.',
    rationale: 'Choice A is correct. The passage states "x" throughout.',
  });
  const tinyDet04 = findCheck(tinyAlpha, 'DET-04');
  assert.equal(tinyDet04.status, 'skip');
  assert.ok(tinyDet04.summary.includes('single non-numeric character'));

  // Field provenance (M4): stem quote targets 'stem' + 'passage', NOT 'rationale'
  const stemQuoteAudit = runDeterministicAudit({
    ...BASE_ITEM,
    stem: 'The passage states "nitrate runoff increased by 42 percent". What changed?',
    passage: 'Field surveys showed nitrate runoff dropped by 42 percent over three seasons.',
    rationale: 'Choice A is correct based on the reported reduction.',
  });
  const stemDet04 = findCheck(stemQuoteAudit, 'DET-04');
  assert.equal(stemDet04.status, 'fail');
  assert.ok(stemDet04.fieldIssues.some((fi) => fi.field === 'stem'));
  assert.ok(!stemDet04.fieldIssues.some((fi) => fi.field === 'rationale'));

  assert.equal(normalizeCitationText('−12  Degrees'), '-12 degrees');
  assert.notEqual(normalizeCitationText('5 mg'), normalizeCitationText('5 Mg'));

  // Cross-domain attribution probes (clinical, legal, policy)
  const crossDomainProbes = [
    {
      passage: 'Discharge summary: Discontinue lisinopril 10 mg daily.',
      rationale: 'Choice A is correct. Per the summary, "Lisinopril was continued at 20 mg".',
    },
    {
      passage: 'Clinical note: Discontinue lisinopril 10 mg daily.',
      rationale: 'Choice A is correct. The note says "Lisinopril was continued".',
    },
    {
      passage: 'Patient chart: No acute distress noted.',
      rationale: 'Choice A is correct. The chart documents "severe acute distress".',
    },
    {
      passage: 'Opinion: statutory damages do not apply to unregistered works.',
      rationale: 'Choice A is correct. The court ruled "statutory damages apply to unregistered works".',
    },
    {
      passage: 'Section 4.2 requires escalation within 3 business days.',
      rationale: 'Choice A is correct. Under the policy, "escalation within 30 business days".',
    },
  ];
  for (const probe of crossDomainProbes) {
    assert.equal(findCheck(runDeterministicAudit({ ...BASE_ITEM, ...probe }), 'DET-04').status, 'fail');
  }
  // Compliance preset passes cleanly
  assert.equal(runDeterministicAudit(SANDBOX_TEMPLATES.compliance.item).verdict, 'pass');
});

test('DET-05 catches active field placeholders, excludes hidden keyed-answer feedback (M4), and allows chemistry brackets', () => {
  // M4: placeholder left in feedback[correctKey] (hidden in UI) must not cause an uneditable ghost failure
  const hiddenKeyFb = runDeterministicAudit({
    ...BASE_ITEM,
    correctKey: 'A',
    feedback: { ...BASE_ITEM.feedback, A: '[TODO hidden key feedback]' },
  });
  assert.equal(findCheck(hiddenKeyFb, 'DET-05').status, 'pass');

  const activeDistractorFb = runDeterministicAudit({
    ...BASE_ITEM,
    correctKey: 'B',
    rationale: 'Choice B is correct because oxidative phosphorylation runs in mitochondria.',
    feedback: { ...BASE_ITEM.feedback, A: '[TODO active distractor feedback]' },
  });
  assert.equal(findCheck(activeDistractorFb, 'DET-05').status, 'fail');
  assert.ok(findCheck(activeDistractorFb, 'DET-05').fieldIssues.some((fi) => fi.field === 'fb-A'));

  const shouldPass = [
    { stem: 'Because erosion exposed the underlying shale, geologists concluded that the formation ______.' },
    { stem: 'At 25°C, [H+] = 1.0 × 10^-3 M. What are [OH-], [I-], [CO2], and [ATP]?' },
    { stem: 'For the geometric sequence {a_n} with first term a_1 = 3, find the fifth partial sum.' },
    { stem: 'In what year was Super Bowl XXX played in Tempe?' },
  ];
  for (const over of shouldPass) {
    assert.equal(findCheck(runDeterministicAudit({ ...BASE_ITEM, ...over }), 'DET-05').status, 'pass');
  }
  for (const leak of ['Choice A is correct. TBD', 'Choice A is correct. FIXME', 'Choice A is correct. XXX', 'Choice A is correct. TODO add standard']) {
    assert.equal(findCheck(runDeterministicAudit({ ...BASE_ITEM, rationale: leak }), 'DET-05').status, 'fail');
  }
});

test('DET-06 catches unattached visual/passage/table refs and provides fallbackField for passage-only editors (M4)', () => {
  const visualInStem = runDeterministicAudit({
    ...BASE_ITEM,
    stem: 'According to the graph above, what happened to nitrate runoff levels?',
    hasVisualAsset: false,
  });
  const det06 = findCheck(visualInStem, 'DET-06');
  assert.equal(det06.status, 'fail');
  assert.equal(det06.fieldIssues[0].field, 'visual');
  assert.equal(det06.fieldIssues[0].fallbackField, 'stem');

  const tableProseFail = runDeterministicAudit({
    ...BASE_ITEM,
    stem: 'Based on Table 2, which rate rose fastest across trials?',
    passage: 'This is a plain prose paragraph describing general trends over three years without any tabular layout.',
    hasVisualAsset: false,
  });
  assert.equal(findCheck(tableProseFail, 'DET-06').status, 'fail');

  const tableMdPass = runDeterministicAudit({
    ...BASE_ITEM,
    stem: 'Based on Table 2, which rate rose fastest across trials?',
    passage: '| Trial | Rate |\n| --- | --- |\n| T1 | 14 |\n| T2 | 22 |',
    hasVisualAsset: false,
  });
  assert.equal(findCheck(tableMdPass, 'DET-06').status, 'pass');

  const withVisual = findCheck(
    runDeterministicAudit({ ...BASE_ITEM, stem: 'Based on the graph above, which value peaked?', hasVisualAsset: true }),
    'DET-06'
  );
  assert.equal(withVisual.status, 'pass');
  assert.ok(withVisual.summary.includes('self-reported'));
});

test('DET-08 extracts rationale-key mismatches accurately while ignoring misconception clauses, article A, and musical keys', () => {
  const mismatchWithKeyB = [
    'A is the correct answer.',
    'The answer is C.',
    'Option D correctly identifies the enzymatic pathway.',
    'The answer is not B but C.',
    '**C** is the best answer.',
  ];
  for (const rationale of mismatchWithKeyB) {
    assert.equal(findCheck(runDeterministicAudit({ ...BASE_ITEM, correctKey: 'B', rationale }), 'DET-08').status, 'fail');
  }

  const alignedWithKeyC = [
    'Many students believe option B is correct; however, the answer is C.',
    'Although B seems tempting, the answer is C.',
    'Choice C is correct because C major and D minor share no key signature here.',
    'Choice B correctly identifies the theme but misses the second half; choice C is correct.',
  ];
  for (const rationale of alignedWithKeyC) {
    assert.equal(findCheck(runDeterministicAudit({ ...BASE_ITEM, correctKey: 'C', rationale }), 'DET-08').status, 'pass');
  }

  assert.equal(extractAssertedOptionLetters('A is the correct answer.')[0]?.letter, 'A');
});

test('DET-07 catches polarity/antonym/contrast conflicts while passing agreeing facets', () => {
  const sbConflict = runDeterministicAudit(SANDBOX_TEMPLATES.contradiction.item);
  assert.equal(findCheck(sbConflict, 'DET-07').status, 'fail');
  const sbReconciled = runDeterministicAudit({
    ...SANDBOX_TEMPLATES.contradiction.item,
    correctKey: 'A',
    rationale: SANDBOX_TEMPLATES.contradiction.item.rationale.replace('Choice B', 'Choice A'),
  });
  assert.equal(findCheck(sbReconciled, 'DET-07').status, 'pass');
  assert.equal(sbReconciled.verdict, 'pass');
});

test('DET-09 preserves math symbols/signs in feedback comparisons (M2), avoids quality overclaims, and reports blanks', () => {
  // M2: "For this graph, x < 5." vs "For this graph, x > 5." must NOT be called identical!
  const mathFbAudit = runDeterministicAudit({
    ...BASE_ITEM,
    feedback: {
      B: 'For this graph, x < 5.',
      C: 'For this graph, x > 5.',
      D: 'For this graph, x = -5.',
    },
  });
  assert.equal(findCheck(mathFbAudit, 'DET-09').status, 'pass');

  const signFbAudit = runDeterministicAudit({
    ...BASE_ITEM,
    feedback: {
      B: 'The temperature was -5 degrees.',
      C: 'The temperature was 5 degrees.',
      D: 'The temperature stayed at 0 degrees.',
    },
  });
  assert.equal(findCheck(signFbAudit, 'DET-09').status, 'pass');

  const fruitDet09 = findCheck(
    runDeterministicAudit({ ...BASE_ITEM, feedback: { B: 'Bananas.', C: 'Oranges.', D: 'Pears.' } }),
    'DET-09'
  );
  assert.equal(fruitDet09.status, 'pass');
  assert.ok(!/misconception-specific/i.test(fruitDet09.summary));
  assert.ok(fruitDet09.summary.includes('3 of 3 distractor fields filled'));

  const partialDet09 = findCheck(
    runDeterministicAudit({ ...BASE_ITEM, feedback: { B: 'Mitochondria do this later.', C: '', D: 'Nuclei transcribe RNA.' } }),
    'DET-09'
  );
  assert.equal(partialDet09.status, 'pass');
  assert.ok(partialDet09.summary.includes('2 of 3 distractor fields filled') && partialDet09.summary.includes('Option C blank'));

  // M2: mixed-case prose & hyphenated words fold while single-letter units/variables stay distinct
  const mixedProseDupe = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Look at the scale.', C: 'Look AT THE SCALE.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(mixedProseDupe.status, 'fail', 'Mixed-case prose duplicate must fail DET-09');

  const twoWordDupe = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Do it.', C: 'DO IT.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(twoWordDupe.status, 'fail', 'Two-word ALL-CAPS duplicate must fail DET-09');

  const hyphenDupe = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Re-read the second clause.', C: 'RE-READ THE SECOND CLAUSE.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(hyphenDupe.status, 'fail', 'Hyphenated ALL-CAPS duplicate must fail DET-09');

  const unitCasePass = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'USE 5 m.', C: 'USE 5 M.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(unitCasePass.status, 'pass', 'USE 5 m. vs USE 5 M. must stay distinct');

  const varCasePass = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'SOLVE FOR x.', C: 'SOLVE FOR X.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(varCasePass.status, 'pass', 'SOLVE FOR x. vs SOLVE FOR X. must stay distinct');

  // Exact identical vs case/whitespace-only duplicate wording distinction (M2)
  const allCapsDupe = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Look at the scale.', C: 'LOOK AT THE SCALE.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(allCapsDupe.status, 'fail', 'ALL-CAPS sentence duplicate must fail DET-09');
  assert.ok(allCapsDupe.evidence[0].startsWith('Duplicate feedback'));

  const paddingDupe = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Check the sign.', C: ' Check the sign. ', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(paddingDupe.status, 'fail');
  assert.ok(
    paddingDupe.evidence[0].startsWith('Duplicate feedback'),
    `Leading/trailing whitespace diff must not say Identical: ${paddingDupe.evidence[0]}`
  );

  const exactIdentical = findCheck(
    runDeterministicAudit({
      ...BASE_ITEM,
      feedback: { B: 'Check the sign.', C: 'Check the sign.', D: 'Distinct explanation.' },
    }),
    'DET-09'
  );
  assert.equal(exactIdentical.status, 'fail');
  assert.ok(exactIdentical.evidence[0].startsWith('Identical feedback'));

  const caseDupe = findCheck(
    runDeterministicAudit({ ...BASE_ITEM, feedback: { B: 'Check the graph carefully.', C: 'check the graph carefully', D: 'Distinct.' } }),
    'DET-09'
  );
  assert.equal(caseDupe.status, 'fail');
  assert.ok(caseDupe.evidence[0].startsWith('Duplicate feedback'));
});

test('Bank drift items pass single-item QC live while failing pool opening-reuse check; 1-item pool skips', () => {
  const spec = SPECIMENS.find((s) => s.id === 'case-05-monoculture');
  const poolKeys = new Set();
  for (const item of spec.poolItems) {
    assert.equal(runDeterministicAudit(item).verdict, 'pass', `${item.id} should pass single-item QC`);
    poolKeys.add(item.correctKey);
  }
  assert.equal(poolKeys.size, 4, 'Bank drift pool items should vary answer keys across A/B/C/D');
  const pool = analyzePoolDiversity(spec.poolItems);
  assert.equal(pool.verdict, 'fail');
  assert.equal(pool.maxOpeningReusePct, 100);
  assert.equal(pool.uniqueOpenings, 1);
  assert.equal(pool.repeatedOpening, 'what is the main function of');
  assert.equal(analyzePoolDiversity([spec.poolItems[0]]).verdict, 'skip');
});

test('Hybrid grader matches greenhouse-fans preview, gives rule-specific explanations, and makes zero fake model claims', () => {
  assert.ok(HYBRID_GRADER_PROMPT.sourceSentence.includes('greenhouse fans'));

  const dep = gradeHybridResponse('When the greenhouse fans stalled at noon, the seedlings wilted within an hour.');
  assert.equal(dep.route, 'deterministic_pass');
  assert.ok(dep.detail.includes('dependent') && !dep.detail.includes('two independent clauses'));

  const esc = gradeHybridResponse(HYBRID_GRADER_PROMPT.presets[2].text);
  assert.equal(esc.route, 'llm_escalate');
  assert.equal(esc.badge, 'Would need model review');
  assert.ok(esc.detail.includes('This demo stops here. Your text stays in this tab.'));
  assert.equal('llmTokens' in esc, false);
  assert.equal('costUsd' in esc, false);
});

test('Linear O(n) timing holds across single-field adversarial shapes AND two-dimensional passage × distinct-quote scaling (M1)', () => {
  assert.equal(normalizeText('Section 4.2. Passage lists 1,200.00 samples!'), 'section 4.2 passage lists 1,200.00 samples');
  assert.deepEqual(extractQuotedSpans('Compare "mitosis" versus how text defines "meiosis" here.'), []);

  // M1: Scale BOTH passage length AND unmatched attributed quote count (500 -> 1000 -> 2000 -> 4000)
  const makeTwoDimItem = (n, distinct = false) => {
    const passage = 'alpha beta gamma delta eps '.repeat(n);
    const chunks = [];
    for (let i = 0; i < n; i += 1) {
      const q = distinct ? `unmatched citation value number ${String(i).padStart(5, '0')} end` : 'unmatched citation forty characters long';
      chunks.push(`Per the passage, "${q}".`);
    }
    return { ...BASE_ITEM, passage, rationale: chunks.join(' ') };
  };

  // Warmup (shared CI runners have lower single-core clocks; linear ratios stay strictly enforced)
  const ciScale = process.env.CI ? 3.5 : 1;
  runDeterministicAudit(makeTwoDimItem(200, true));

  const t1000Repeated = (() => {
    const t0 = performance.now();
    const a = runDeterministicAudit(makeTwoDimItem(4000, false));
    assert.equal(findCheck(a, 'DET-04').status, 'fail');
    return performance.now() - t0;
  })();
  assert.ok(t1000Repeated < 200 * ciScale, `4000x4000 repeated quotes took ${t1000Repeated.toFixed(1)}ms (>${200 * ciScale}ms)`);

  const t1000Distinct = (() => {
    const t0 = performance.now();
    const a = runDeterministicAudit(makeTwoDimItem(1000, true));
    assert.equal(findCheck(a, 'DET-04').status, 'fail');
    return performance.now() - t0;
  })();
  const t2000Distinct = (() => {
    const t0 = performance.now();
    const a = runDeterministicAudit(makeTwoDimItem(2000, true));
    assert.equal(findCheck(a, 'DET-04').status, 'fail');
    return performance.now() - t0;
  })();
  assert.ok(t2000Distinct < 350 * ciScale, `2000x2000 distinct quotes took ${t2000Distinct.toFixed(1)}ms (>${350 * ciScale}ms)`);
  assert.ok(
    t2000Distinct < Math.max(t1000Distinct * 3.1, 120),
    `2D citation scaling looks superlinear: 1000=${t1000Distinct.toFixed(1)}ms vs 2000=${t2000Distinct.toFixed(1)}ms`
  );

  // Overlapping nested-letter and repeated-word citations must stay strictly linear O(n)
  const makeOverlapItem = (n, unit) => {
    const passage = unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
    let rationale = '';
    for (let i = Math.ceil(14 / unit.trim().length); ; i += 1) {
      const add = `The passage states "${unit.repeat(i).trim()}". `;
      if (rationale.length + add.length > n) break;
      rationale += add;
    }
    return { ...BASE_ITEM, passage, rationale };
  };
  for (const [label, unit, expectedStatus] of [
    ['nested-letter', 'x', 'fail'],
    ['repeated-word', 'go ', 'pass'],
  ]) {
    runDeterministicAudit(makeOverlapItem(4096, unit));
    const tSmall = (() => {
      const t0 = performance.now();
      const a = runDeterministicAudit(makeOverlapItem(16384, unit));
      assert.equal(findCheck(a, 'DET-04').status, expectedStatus);
      return performance.now() - t0;
    })();
    const tLarge = (() => {
      const t0 = performance.now();
      const a = runDeterministicAudit(makeOverlapItem(65536, unit));
      assert.equal(findCheck(a, 'DET-04').status, expectedStatus);
      return performance.now() - t0;
    })();
    assert.ok(tLarge < 250 * ciScale, `${label} 65536 took ${tLarge.toFixed(1)}ms (>${250 * ciScale}ms)`);
    assert.ok(
      tLarge < Math.max(tSmall * 6.0, 90 * ciScale),
      `${label} 4x size looks superlinear: 16k=${tSmall.toFixed(1)}ms vs 65k=${tLarge.toFixed(1)}ms`
    );
  }

  // Blocked excerpt segments and invalid numeric starts must also stay strictly linear O(n)
  for (const [label, makeItem, expectedStatus] of [
    [
      'blocked-excerpt',
      (n) => {
        const passage = 'go '.repeat(Math.ceil(n / 3)).slice(0, n).trimEnd();
        let rationale = '';
        for (let i = 1; ; i += 1) {
          const add = `The passage states "never found … ${'go '.repeat(i).trim()}". `;
          if ((rationale + add).length > n) break;
          rationale += add;
        }
        return { ...BASE_ITEM, passage, rationale };
      },
      'fail',
    ],
    [
      'punctuation-blocked',
      (n) => {
        const passage = '#'.repeat(n);
        let rationale = '';
        for (let i = 1; ; i += 1) {
          const add = `The passage states "missing prefix … ${'#'.repeat(i)}". `;
          if ((rationale + add).length > n) break;
          rationale += add;
        }
        return { ...BASE_ITEM, passage, rationale };
      },
      'fail',
    ],
    [
      'numeric-left',
      (n) => {
        const passage = '$5 go '.repeat(Math.ceil(n / 6)).slice(0, n).trimEnd();
        let rationale = '';
        for (let i = 3; ; i += 1) {
          const add = `The passage states "${'$5 go '.repeat(i).slice(1).trim()}". `;
          if ((rationale + add).length > n) break;
          rationale += add;
        }
        return { ...BASE_ITEM, passage, rationale };
      },
      'fail',
    ],
  ]) {
    runDeterministicAudit(makeItem(4096));
    const tSmall = (() => {
      const t0 = performance.now();
      const a = runDeterministicAudit(makeItem(16384));
      assert.equal(findCheck(a, 'DET-04').status, expectedStatus);
      return performance.now() - t0;
    })();
    const tLarge = (() => {
      const t0 = performance.now();
      const a = runDeterministicAudit(makeItem(65536));
      assert.equal(findCheck(a, 'DET-04').status, expectedStatus);
      return performance.now() - t0;
    })();
    assert.ok(tLarge < 250 * ciScale, `${label} 65536 took ${tLarge.toFixed(1)}ms (>${250 * ciScale}ms)`);
    assert.ok(
      tLarge < Math.max(tSmall * 6.0, 90 * ciScale),
      `${label} 4x size looks superlinear: 16k=${tSmall.toFixed(1)}ms vs 65k=${tLarge.toFixed(1)}ms`
    );
  }

  // Oversized invalid citations (>100,000 chars) must fail DET-04 and never be silently dropped
  const oversizedAudit = runDeterministicAudit({
    ...BASE_ITEM,
    passage: 'The report describes clean water and stable soil.',
    rationale: `Choice A is correct. The passage states "clean water and stable soil". The passage states "${'z'.repeat(100001)}".`,
  });
  assert.equal(findCheck(oversizedAudit, 'DET-04').status, 'fail');
  assert.equal(oversizedAudit.verdict, 'fail');

  // Single-field adversarial shapes
  const shapes = [
    { label: 'spaces', patch: { rationale: ' '.repeat(100000) } },
    { label: 'brackets', patch: { rationale: '['.repeat(100000) + ']' } },
    { label: 'shown-below', patch: { stem: 'shown below' + '\n'.repeat(100000) } },
    { label: 'answer-is-nbsp', patch: { rationale: 'The answer is' + '\u00a0'.repeat(100000) + 'x' } },
    { label: 'tap-spaces-quotes', patch: { stem: (`tap${' '.repeat(58)}!""'' `).repeat(2900) } },
  ];
  for (const s of shapes) {
    const t0 = performance.now();
    runDeterministicAudit({ ...BASE_ITEM, ...s.patch });
    assert.ok(performance.now() - t0 < 250 * ciScale, `Adversarial shape ${s.label} exceeded ${250 * ciScale}ms`);
  }
});

test('Importmap ?v= token parity, derived chart data, static HTML content, JS-off safe attributes, and PNG assets hold', () => {
  const summary = getEnzymeChartSummary(ENZYME_TRIALS);
  assert.equal(summary.peak.trial, 'T2');
  assert.equal(summary.last.drawn, 11);
  assert.equal(summary.errorCount, 2);
  assert.ok(!summary.textOnlyHeadline.includes('11'), 'Text-only headline must not reveal drawn value 11');
  assert.ok(summary.withChartHeadline.includes('24') && summary.withChartHeadline.includes('11'));
  assert.ok(HERO_CHART_CASE.stem.includes('Figure 1'));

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

  // L5: static HTML must keep Copy hidden/disabled and omit empty tablist/tabpanel roles until JS mounts
  assert.ok(html.includes('id="btn-copy-email" data-testid="btn-copy-email" hidden disabled'));
  assert.ok(!html.includes('id="specimen-tabs" role="tablist"'));
  assert.ok(!html.includes('id="inspector-stage" role="tabpanel"'));
  // L2: Note 1 lists all 9 checks including required fields
  assert.ok(html.includes('required fields, duplicate options, length balance, unverified quotes, leaked placeholders, missing references, sibling conflicts, key drift, and stock feedback'));

  assert.equal(APPLICATIONS_BUILT.length, 3);
  for (const app of APPLICATIONS_BUILT) {
    assert.ok(app.appshot.src.endsWith(`?v=${version}`));
    assert.ok(html.includes(app.appshot.src));
    assert.ok(html.includes(app.title));
    assert.ok(html.includes(app.detail), `Static HTML and specimens.js drifted on ${app.id} detail`);
    const cleanRel = app.appshot.src.replace(/\?v=\d+$/, '');
    assert.ok(fs.existsSync(path.join(ROOT, cleanRel)));
  }
  assert.equal(FIELD_NOTES.length, 2);
  for (const note of FIELD_NOTES) {
    assert.ok(html.includes(note.title));
  }
  assert.ok(html.includes('https://www.sciencedirect.com/science/article/pii/S294988212500091X'));
  assert.ok(html.includes(`https://ilmacohadzic.vercel.app/assets/og-card.png?v=${version}`));
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/og-card.png')));
  assert.ok(html.includes(`./assets/Ilma-Cohadzic-Resume.pdf?v=${version}`));
  assert.ok(fs.existsSync(path.join(ROOT, 'assets/Ilma-Cohadzic-Resume.pdf')));
  assert.ok(html.includes('https://theverificationlayer.substack.com/p/an-agents-final-message-leaves-out'));
});

test('R2 adversarial regressions: negation-truncated quotes, key negation, unit spacing, numeric sibling conflicts, and export metadata', () => {
  const base = SANDBOX_TEMPLATES.clean.item;
  const run = (overrides) =>
    runDeterministicAudit({
      ...base,
      ...overrides,
      options: { ...base.options, ...(overrides.options || {}) },
      feedback: { ...base.feedback, ...(overrides.feedback || {}) },
    });

  // DET-02: unit spacing and leading-zero decimal folding while preserving SI case
  assert.equal(run({ options: { A: '5 mg', B: '5mg', C: '10 mg', D: '15 mg' } }).checks.find((c) => c.id === 'DET-02').status, 'fail');
  assert.equal(run({ options: { A: '.5', B: '0.5', C: '1.5', D: '2.5' } }).checks.find((c) => c.id === 'DET-02').status, 'fail');
  assert.equal(run({ options: { A: '5 m', B: '5 M', C: '10 m', D: '15 m' } }).checks.find((c) => c.id === 'DET-02').status, 'pass');
  assert.equal(run({ options: { A: '5 mg', B: '5 Mg', C: '10 mg', D: '15 mg' } }).checks.find((c) => c.id === 'DET-02').status, 'pass');

  // DET-04: negation-truncated verbatim quotes fail; full negated quotes pass; clinical/legal attribution recognized
  const negTrunc = run({
    passage: 'Discharge Orders: Do not co-administer apixaban with ketoconazole.',
    rationale: 'Choice A is correct. The discharge note states "co-administer apixaban with ketoconazole."',
  }).checks.find((c) => c.id === 'DET-04');
  assert.equal(negTrunc.status, 'fail');
  assert.match(negTrunc.summary, /negation/i);

  const negFull = run({
    passage: 'Discharge Orders: Do not co-administer apixaban with ketoconazole.',
    rationale: 'Choice A is correct. The discharge note states "Do not co-administer apixaban with ketoconazole."',
  }).checks.find((c) => c.id === 'DET-04');
  assert.equal(negFull.status, 'pass');

  const asDoc = run({
    passage: 'Total reserves stood at $4.2 million in Q3.',
    rationale: 'Choice A is correct. As documented: "$9.9 million in Q3."',
  }).checks.find((c) => c.id === 'DET-04');
  assert.equal(asDoc.status, 'fail');

  // DET-05: bare TODO, lowercase todo:, TKTK, and ???
  for (const leak of ['TODO', 'todo: check', 'TKTK', '???']) {
    assert.equal(
      run({ rationale: `Choice A is correct. ${leak}` }).checks.find((c) => c.id === 'DET-05').status,
      'fail',
      `DET-05 should catch ${leak}`
    );
  }

  // DET-06: "Under the policy excerpt" with missing passage
  assert.equal(
    run({
      passage: '',
      stem: 'Under the policy excerpt, within how many business days must a Tier-2 dispute exceeding $10,000 be escalated to Compliance?',
    }).checks.find((c) => c.id === 'DET-06').status,
    'fail'
  );

  // DET-07: complementary stems pass; numeric obligation conflict fails
  const compPass = run({
    stem: 'Which country ranked first in rail mileage?',
    correctKey: 'A',
    options: { A: 'Britain ranked first', B: 'France ranked first', C: 'Spain ranked first', D: 'Italy ranked first' },
    rationale: 'Choice A is correct. The passage notes "Britain led Europe while France ranked second in rail mileage."',
    siblings: [
      {
        id: 'SIB-COMP',
        stem: 'Which country ranked below Britain in rail mileage?',
        correctKey: 'B',
        options: { A: 'Britain ranked first', B: 'France ranked second', C: 'Spain ranked third', D: 'Italy ranked fourth' },
        rationale: 'Choice B is correct. The passage notes "Britain led Europe while France ranked second in rail mileage."',
      },
    ],
  }).checks.find((c) => c.id === 'DET-07');
  assert.equal(compPass.status, 'pass');

  const numFail = run({
    stem: 'Under Section 4.2, how long must audit records be retained?',
    correctKey: 'A',
    options: {
      A: 'For 7 years under Section 4.2',
      B: 'For 1 year under Section 4.2',
      C: 'For 6 months under Section 4.2',
      D: 'For 10 days under Section 4.2',
    },
    rationale: 'Choice A is correct. The policy states "audit records must be retained under Section 4.2."',
    siblings: [
      {
        id: 'SIB-NUM',
        stem: 'Under Section 4.2, what is the retention period for audit records?',
        correctKey: 'A',
        options: {
          A: 'For 3 years under Section 4.2',
          B: 'For 1 year under Section 4.2',
          C: 'For 6 months under Section 4.2',
          D: 'For 10 days under Section 4.2',
        },
        rationale: 'Choice A is correct. The policy states "audit records must be retained under Section 4.2."',
      },
    ],
  }).checks.find((c) => c.id === 'DET-07');
  assert.equal(numFail.status, 'fail');

  // DET-08: explicit key negation & lowercase assertions
  assert.equal(extractNegatedOptionLetters('Choice A is incorrect.')[0].letter, 'A');
  assert.equal(run({ correctKey: 'A', rationale: 'Choice A is incorrect.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'B', rationale: 'Option B is wrong because the dates differ.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'A', rationale: 'Therefore, choice c is correct.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'A', rationale: 'Because of the timeline, (c) best fits.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'A', rationale: 'Choice C is actually supported by the evidence.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'B', rationale: 'Choice A is incorrect. Choice B is correct.' }).checks.find((c) => c.id === 'DET-08').status, 'pass');

  // Export honesty metadata
  const exported = runDeterministicAudit(base, { bypassCache: true });
  assert.equal(exported.scope, 'structural_and_quote_only');
  assert.equal(exported.semanticAccuracyVerified, false);
  assert.equal(exported.cacheHit, false);
});

test('Non-MCQ Document & Claim Verifier catches negation-truncated quotes, numeric drift, and placeholders across domains', () => {
  for (const preset of Object.values(DOCUMENT_VERIFIER_PRESETS)) {
    const broken = verifyDocumentClaims(preset.source, preset.draft);
    assert.equal(broken.verdict, 'fail', `${preset.id} broken draft should fail`);
    assert.equal(broken.scope, 'structural_and_quote_only');
    assert.equal(broken.semanticAccuracyVerified, false);
    assert.equal(broken.checks.find((c) => c.id === 'DOC-01').status, 'fail', `${preset.id} broken draft should fail DOC-01`);
    assert.equal(broken.checks.find((c) => c.id === 'DOC-02').status, 'fail', `${preset.id} broken draft should fail DOC-02`);

    const fixed = verifyDocumentClaims(preset.source, preset.fixedDraft);
    assert.equal(fixed.verdict, 'pass', `${preset.id} fixed draft should pass: ${JSON.stringify(fixed.checks)}`);
    assert.equal(fixed.failedCount, 0);
  }
  const clinicalBroken = verifyDocumentClaims(DOCUMENT_VERIFIER_PRESETS.clinical.source, DOCUMENT_VERIFIER_PRESETS.clinical.draft);
  assert.equal(clinicalBroken.checks.find((c) => c.id === 'DOC-03').status, 'fail');

  // R3 adversarial probes: percentages, leading decimals, ISO currencies, clinical units, durations, legal negations & carve-outs
  const checkDoc = (src, draft, id, exp, label) => {
    const res = verifyDocumentClaims(src, draft);
    assert.equal(res.checks.find((c) => c.id === id).status, exp, label);
  };
  checkDoc('Policy caps annual fees at 2.5% and requires written notice within 30 days.', 'Annual fees are capped at 25% with written notice within 30 days.', 'DOC-02', 'fail', '2.5% -> 25% fee jump');
  checkDoc('Master agreement: Late payments accrue interest at 5% per month.', 'Late payments accrue interest at 50% per month.', 'DOC-02', 'fail', '5% -> 50%');
  checkDoc('Master agreement: Late payments accrue interest at 5 percent per month.', 'Late payments accrue interest at 50 percent per month.', 'DOC-02', 'fail', '5 percent -> 50 percent');
  checkDoc('Policy caps transfers at USD 10,000 within 30 days.', 'Policy caps transfers at USD 90,000 within 30 days.', 'DOC-02', 'fail', 'ISO currency drift');
  checkDoc('Tier-2 disputes exceeding $10,000 must escalate within 3 business days.', 'Tier-2 disputes exceeding $10k must escalate within 3 business days.', 'DOC-02', 'pass', '$10k == $10,000');
  checkDoc('Aggregate vendor liability shall not exceed $1,000,000 under any claim.', 'Aggregate vendor liability shall not exceed $1M.', 'DOC-02', 'pass', '$1M == $1,000,000');
  checkDoc('Discharge orders: Administer digoxin .5 mg once daily for chronic atrial fibrillation.', 'Give digoxin 5 mg once daily.', 'DOC-02', 'fail', '.5 mg -> 5 mg 10x overdose');
  checkDoc('Discharge orders: Administer digoxin .5 mg once daily for chronic atrial fibrillation.', 'Give digoxin 0.5 mg once daily.', 'DOC-02', 'pass', '.5 mg == 0.5 mg');
  checkDoc('Discharge orders: Administer regular insulin 5 units subcutaneously before meals.', 'Give regular insulin 50 units before meals.', 'DOC-02', 'fail', 'insulin units drift');
  checkDoc('Discharge orders: Continue levothyroxine 50 µg once every morning before breakfast.', 'Continue levothyroxine 50 mcg once daily.', 'DOC-02', 'pass', 'ug == mcg');
  checkDoc('Discharge orders: Continue losartan 100.0 mg orally once daily for hypertension.', 'Continue losartan 100 mg once daily.', 'DOC-02', 'pass', '100.0 mg == 100 mg');
  checkDoc('Either party may terminate on 30-day written notice to the other.', 'Either party may terminate on 60-day written notice.', 'DOC-02', 'fail', 'hyphenated duration drift');
  checkDoc('Either party may terminate upon thirty (30) days written notice.', 'Either party may terminate upon 30 days written notice.', 'DOC-02', 'pass', 'spelled parenthetical == digits');
  checkDoc('Discharge orders: Do not\nco-administer apixaban with ketoconazole for any patient.', 'Summary states "co-administer apixaban with ketoconazole".', 'DOC-01', 'fail', 'newline negation truncation');
  checkDoc('Employees must not under any circumstances share customer credentials with external vendors.', 'Policy allows "share customer credentials with external vendors".', 'DOC-01', 'fail', 'must not under any circumstances');
  checkDoc('Clinical note: Warfarin should not be co-administered with high-dose ibuprofen.', 'Summary states "co-administered with high-dose ibuprofen".', 'DOC-01', 'fail', 'should not be');
  checkDoc('Clinical note: Combining apixaban with ketoconazole is contraindicated in renal disease.', 'Summary states "Combining apixaban with ketoconazole".', 'DOC-01', 'fail', 'trailing is contraindicated');
  checkDoc('Master agreement: Neither party shall be liable for consequential damages under this contract.', 'Agreement states "shall be liable for consequential damages".', 'DOC-01', 'fail', 'neither party');
  checkDoc('License agreement: Under no circumstances may the Licensee sublicense, assign, or transfer the software to an affiliate.', 'Agreement states "assign, or transfer the software to an affiliate".', 'DOC-01', 'fail', 'under no circumstances');
  checkDoc('License agreement: Licensee shall not assign this Agreement without prior written consent.', "Summary cites 'assign this Agreement without prior written consent'.", 'DOC-01', 'fail', 'single-quoted truncated quote');
  checkDoc('Discharge orders: Do not co-administer apixaban with ketoconazole in cardiology patients.', 'The orders do not prohibit doctors to "co-administer apixaban with ketoconazole".', 'DOC-01', 'fail', 'double-negative bypass');
  checkDoc('Master agreement: Vendor shall retain audit logs for seven (7) years after termination.', 'Section 4 states "[Provider] shall retain audit logs for ... seven (7) years".', 'DOC-01', 'pass', 'bracketed legal edit passes');

  // R3 DET-07 distinct branches, DET-08 multi-assertion / passage supports / refuted claim, and hybrid double-space
  const base = SANDBOX_TEMPLATES.clean.item;
  const run = (overrides) =>
    runDeterministicAudit({
      ...base,
      ...overrides,
      options: { ...base.options, ...(overrides.options || {}) },
      feedback: { ...base.feedback, ...(overrides.feedback || {}) },
    });
  assert.equal(
    run({
      stem: 'Under Section 4.2, how long must the west branch retain audit logs?',
      correctKey: 'A',
      options: { A: 'For 7 years', B: 'For 1 year', C: 'For 6 months', D: 'For 10 days' },
      rationale: 'Choice A is correct. The policy states "the west branch retains audit logs for 7 years and the east branch for 3 years."',
      siblings: [
        {
          id: 'SIB-EAST',
          stem: 'Under Section 4.2, how long must the east branch retain audit logs?',
          correctKey: 'A',
          options: { A: 'For 3 years', B: 'For 1 year', C: 'For 6 months', D: 'For 10 days' },
          rationale: 'Choice A is correct. The policy states "the west branch retains audit logs for 7 years and the east branch for 3 years."',
        },
      ],
    }).checks.find((c) => c.id === 'DET-07').status,
    'pass'
  );
  assert.equal(run({ correctKey: 'B', rationale: 'Choice B is correct. Choice C is also correct.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'B', rationale: 'The passage supports C because nitrate stayed flat across three seasons.' }).checks.find((c) => c.id === 'DET-08').status, 'fail');
  assert.equal(run({ correctKey: 'B', rationale: 'Choice B is correct. The claim that Choice C is correct is false.' }).checks.find((c) => c.id === 'DET-08').status, 'pass');
  assert.equal(gradeHybridResponse('The greenhouse fans stalled at noon;  the seedlings wilted within an hour.').verdict, 'pass');
  assert.equal(gradeHybridResponse('"The greenhouse fans stalled at noon; the seedlings wilted within an hour."').verdict, 'pass');
});

function assertDoc02(source, draft, status, count) {
  const audit = verifyDocumentClaims(source, draft);
  const check = findCheck(audit, 'DOC-02');
  const label = `${source.slice(0, 80)} -> ${draft.slice(0, 80)}`;
  assert.equal(check.status, status, label);
  assert.equal(audit.quantityCount, count, label);
  return check;
}

test('DOC-02 checks both ordered bounds and both blood pressure readings', () => {
  for (const [source, draft] of [
    ['10-20 mg', '5-20 mg'],
    ['10–20 mg', '10–30 mg'],
    ['10-20 mg', '20-10 mg'],
    ['10-20 mg or 30-40 mg', '10-40 mg'],
    ['5 mg loading, then 10-20 mg', '5-20 mg'],
    ['10 TO 20 mg', '5 TO 20 mg'],
    ['between 10 and 20 mg', 'between 5 and 20 mg'],
    ['3 to 5 business days', '1 to 5 business days'],
    ['3 to 5 business days', '3 to 5 calendar days'],
    ['2.5 to 5%', '2 to 5%'],
    ['$10,000–$25,000', '$11,000–$25,000'],
    ['$10k-$25k', '$10k-$26k'],
    ['$10,000 and $25,000', '$10,000–$25,000'],
    ['$1-2 million', '$1-$2M'],
    ['USD 10-20', 'USD 5-20'],
    ['USD 10-20', 'USD 10 to 20 EUR'],
    ['USD 10', 'The fee USD 10 to 5 applies.'],
    ['10-20 USD', '5-20 USD'],
    ['120/80 mmHg', '140/80 mmHg'],
    ['120/80 mm Hg', '140/80 mm Hg'],
    ['120/80 mmHg', '120/90 mmHg'],
    ['120/80 mmHg', '80/120 mmHg'],
    ['120/80 mmHg and 140/90 mmHg', '140/80 mmHg'],
    ['1-2 mg/kg', '1-2 mg'],
    ['1-2 mg/kg', '1 mg to 2 mg/kg'],
    ['1-2 mg/kg', '1 mg/kg to 2 mg'],
    ['5-10 mg', '5-10 Mg'],
    ['25-50 bps', '0.25-5%'],
  ]) {
    assertDoc02(source, draft, 'fail', 2);
  }
  assertDoc02('10-20 mg', '20 mg', 'fail', 1);
  const check = assertDoc02('Give 10-20 mg.', 'Give 5-20 mg.', 'fail', 2);
  assert.deepEqual(check.evidence, ['Draft figure not in source: 5-20 mg', 'Source figures found: 10-20 mg']);
});

test('DOC-02 recognizes equivalent intervals with shared units, currency and rates', () => {
  for (const [source, draft] of [
    ['10-20 mg', '10 to 20 mg'],
    ['10–20 mg', '10-20 mg'],
    ['10 - 20 mg', '10 mg to 20 mg'],
    ['10mg-20mg', 'between 10 and 20 mg'],
    ['10-20 mg', '10 TO 20 mg'],
    ['2-3-day', '2 to 3 days'],
    ['3 to 5 business days', '3–5 business days'],
    ['three (3) to five (5) business days', '3–5 Business Days'],
    ['2.5 to 5%', '2.50%-5%'],
    ['$10,000–$25,000', '$10k-$25k'],
    ['$10-25k', '$10,000-$25,000'],
    ['$1-2 million', '$1M to $2M'],
    ['$500-1k', '$500 to $1,000'],
    ['USD 10-20', 'USD 10 to USD 20'],
    ['USD 10-20/month', 'USD 10 to 20 USD per month'],
    ['10-20 USD', 'USD 10–20'],
    ['120/80 mmHg', '120 / 80 mmHg'],
    ['120/80 mmHg', '120/80 mm Hg'],
    ['.5–1 g/dL', '500 to 1,000 mg/dL'],
    ['500 mg to 1 g', '0.5-1 g'],
    ['25-50 bps', '0.25-0.5%'],
    ['$100-$200/month', '$100 per month to $200 per month'],
    ['-5 to -3 mg', '-5–-3 mg'],
    ['-5--2%', '-5 to -2%'],
  ]) {
    assertDoc02(source, draft, 'pass', 2);
    assertDoc02(draft, source, 'pass', 2);
  }
});

test('DOC-02 keeps negative scalars signed and ignores identifiers and untyped numbers', () => {
  for (const amount of ['5.2%', '3 mg', '.5 mg/kg', '50 bps']) {
    assertDoc02(`-${amount}`, `-${amount}`, 'pass', 1);
    assertDoc02(amount, `-${amount}`, 'fail', 1);
    assertDoc02(`-${amount}`, amount, 'fail', 1);
  }
  const ids = 'Section 4.2, Article 2-4, Tier-2, CYP3A4, V2, A5mg, 2025-01-02, 10/20.';
  assertDoc02('', ids, 'skip', 0);
  assertDoc02('10–20 mg', `${ids} Give 10-20 mg.`, 'pass', 2);
  assertDoc02('30-day notice', 'thirty (30) days', 'pass', 1);
  assertDoc02('-5.2% and -3 mg', '-5.2% -3 mg', 'pass', 2);
  assertDoc02('-5.2%', '2025 -5.2%', 'pass', 1);
  assertDoc02('Case 1 USD 50/hour', 'Case 1 USD 60/hour', 'fail', 1);
  assertDoc02('-.5%', '−0.5 percent', 'pass', 1);
  assertDoc02('$-100', '-$100', 'pass', 1);
  assertDoc02('', '§ 4.2 days are counted from signing. See Sections 3-4 and CYP3A4.', 'skip', 0);
  assertDoc02('30 days', 'Move from Phase 2 to 30 days of monitoring.', 'pass', 1);
  assertDoc02('$500', 'Pay $500 to 3 vendors.', 'pass', 1);
  assertDoc02('$3', 'Pay $3 to 5 vendors.', 'pass', 1);
  assertDoc02('$500', 'Pay $500 to 3 people.', 'pass', 1);
  assertDoc02('5 mg for 2 days', 'Limit 5 mg to 2 days.', 'pass', 2);
  assertDoc02('5 mg', 'Limit 5 mg to 2 days.', 'fail', 2);
  assertDoc02('5 mg', 'Give 5 mg per protocol.', 'pass', 1);
  assertDoc02('$100', '$100 per the agreement.', 'pass', 1);
});

test('DOC-02 separates schedule labels, years and recipient counts from quantitative bounds', () => {
  for (const [text, scalar, invented] of [
    ['Reduce the dose on day 3 to 5 mg daily.', 'Reduce the dose to 5 mg daily.', '3 to 5 mg'],
    ['Week 2 – 10 mg daily.', 'Week 2 dose is 10 mg daily.', '2–10 mg'],
    ['Year 2 - $25,000.', 'The Year 2 fee is $25,000.', '$2-$25,000'],
    ['Rates rose in 2024 to 5%.', 'Rates rose to 5%.', '2024 to 5%'],
    ['Transfer $10,000 to 3 accounts.', 'Transfer $10,000.', '$10,000-$3'],
    ['Send USD 100 to 2 employees.', 'Send USD 100.', 'USD 100-2'],
  ]) {
    assertDoc02(text, scalar, 'pass', 1);
    assertDoc02(scalar, text, 'pass', 1);
    assertDoc02(text, invented, 'fail', 2);
  }
  assertDoc02('Week 1 – 5 mg; Week 2 – 10 mg daily.', '5 mg and 10 mg', 'pass', 2);
  assertDoc02('Year 1 - $10,000; Year 2 - $25,000.', '$10,000 and $25,000', 'pass', 2);
  assertDoc02('Week 2 – 10 to 20 mg', '10-20 mg', 'pass', 2);
  assertDoc02('Pay $10 to 25 per month.', '$10-$25/month', 'pass', 2);
  assertDoc02('Rates rose in 2024 to 5%.', 'Rates rose in 2024 to 6%.', 'fail', 1);
  assertDoc02('Rates rose in June 2024 to 5%.', '5%', 'pass', 1);
  assertDoc02('Take twice a day 5 to 10 mg', 'Take twice a day 1 to 10 mg', 'fail', 2);
  assertDoc02('Take twice a day 5 to 10 mg', '5-10 mg', 'pass', 2);
  assertDoc02('USD 100/EUR 90', 'USD 100/EUR 95', 'fail', 2);
  assertDoc02('USD 100/EUR 90', 'USD 100 and EUR 90', 'pass', 2);
  assertDoc02('100 USD/90 EUR', '100 USD/95 EUR', 'fail', 2);
  assertDoc02('100 USD/90 EUR', 'USD 100/EUR 90', 'pass', 2);
  assertDoc02('100 USD/20k EUR', '100 USD/50k EUR', 'fail', 2);
  assertDoc02('100 USD/20k EUR', 'USD 100 and EUR 20,000', 'pass', 2);
  // Scaled untyped prefixes linked to non-currency quantities must still check the following quantity.
  assertDoc02('10k to 5%', '10k to 8%', 'fail', 1);
  assertDoc02('10k-20 mg', '10k-50 mg', 'fail', 1);
  assertDoc02('10k-20k to 3 days', '10k-20k to 7 days', 'fail', 1);
  assertDoc02('10k-20 mg', '20 mg', 'pass', 1);
  // Scaled recipient counts must not become currency intervals or rescale the first amount.
  for (const [text, scalar, invented] of [
    ['Pay $500 to 5k vendors.', 'Pay $500.', '$500-$5,000'],
    ['Distribute $500 to 5 thousand users.', 'Distribute $500.', '$500-$5,000'],
    ['Pay $50 to 5k vendors.', 'Pay $50.', '$50,000'],
    ['Pay $500 to 10-20 vendors.', 'Pay $500.', '$500-$20'],
  ]) {
    assertDoc02(text, scalar, 'pass', 1);
    assertDoc02(scalar, text, 'pass', 1);
    assertDoc02(text, invented, 'fail', invented.includes('-') ? 2 : 1);
  }
  assertDoc02('Pay $10-25k to 5k vendors.', '$10,000-$25,000', 'pass', 2);
  assertDoc02('Give 5-10 mg - 20 - 30.', '5-10 mg', 'pass', 2);
  assertDoc02('Give 5-10 mg - 20 - 30.', '1-10 mg', 'fail', 2);
});

test('DOC-02 preserves dose chains, suffix currency magnitudes, and hedged between-ranges', () => {
  // Multi-step dose titration chains keep every dose bound visible.
  assertDoc02('Titrate 5-10-20 mg daily.', 'Titrate 1-10-20 mg daily.', 'fail', 3);
  assertDoc02('Titrate 5-10-20 mg daily.', 'Titrate 5-15-20 mg daily.', 'fail', 3);
  assertDoc02('Titrate 5 to 10 to 20 mg daily.', 'Titrate 1 to 10 to 20 mg daily.', 'fail', 3);
  assertDoc02('Titrate 5-10-20 mg daily.', 'Titrate 5 to 10 to 20 mg daily.', 'pass', 3);
  assertDoc02('Titrate 5 mg - 10 - 20 mg daily.', 'Titrate 5-10-20 mg daily.', 'pass', 3);
  assertDoc02('Budget $10-$20-$50k.', 'Budget $5-$20-$50k.', 'fail', 3);
  assertDoc02('Budget $10-20-50k.', 'Budget $10k-$20k-$50k.', 'pass', 3);
  // ISO dates before "to <qty>" stay excluded.
  assertDoc02('Effective 2026-01-02 to 5 mg.', '5 mg', 'pass', 1);
  assertDoc02('Effective 2026-01-02 to 5 mg.', '10 mg', 'fail', 1);
  // Suffix currency magnitudes (single and ranged).
  assertDoc02('Limit is 20 million USD.', 'Limit is 5 million USD.', 'fail', 1);
  assertDoc02('Limit is 20 million USD.', 'Limit is USD 20,000,000.', 'pass', 1);
  assertDoc02('Cap is 5 billion EUR.', 'Cap is 2 billion EUR.', 'fail', 1);
  assertDoc02('Cap is 5 billion EUR.', 'Cap is EUR 5B.', 'pass', 1);
  assertDoc02('Threshold is 20k USD.', 'Threshold is 50k USD.', 'fail', 1);
  assertDoc02('Threshold is 20k USD.', 'Threshold is USD 20,000.', 'pass', 1);
  assertDoc02('Budget 10-20 million USD.', 'Budget 5-20 million USD.', 'fail', 2);
  assertDoc02('Budget 10-20 million USD.', 'Budget USD 10M-20M.', 'pass', 2);
  assertDoc02('Budget 10k-20k USD.', 'Budget 5k-20k USD.', 'fail', 2);
  assertDoc02('Budget 10k-20k USD.', 'Budget USD 10,000 to USD 20,000.', 'pass', 2);
  assertDoc02('20k runners finished.', '50k runners finished.', 'skip', 0);
  // Hedged "between ... and ..." ranges still capture the lower bound.
  assertDoc02('Give between about 10 and 20 mg.', 'Give between about 5 and 20 mg.', 'fail', 2);
  assertDoc02('Give between approximately 10 and 20 mg.', 'Give between approximately 5 and 20 mg.', 'fail', 2);
  assertDoc02('Give between about 10 and 20 mg.', 'Give 10-20 mg.', 'pass', 2);
  assertDoc02('Give between approximately 10 and 20 mg.', 'Give 10 to 20 mg.', 'pass', 2);
  assertDoc02('Cap between roughly $10,000 and $25,000.', 'Cap between roughly $5,000 and $25,000.', 'fail', 2);
});

test('DOC-02 distinguishes a word hyphen from a signed currency amount', () => {
  const check = assertDoc02('A sub-$900 fee applies.', 'A sub-$500 fee applies.', 'fail', 1);
  assert.deepEqual(check.evidence, ['Draft figure not in source: $500', 'Source figures found: $900']);
  assertDoc02('$500', 'A sub-$500 fee applies.', 'pass', 1);
  assertDoc02('-$500', 'A sub-$500 fee applies.', 'fail', 1);
  assertDoc02('A credit line $50,000', 'A credit line $90,000', 'fail', 1);
});

test('DOC-02 preserves each denominator and reports the full changed rate', () => {
  for (const [source, draft] of [
    ['5 mg/kg', '5 mg'],
    ['5 mg PER kg', '5 mg'],
    ['5-mg/kg', '5 mg'],
    ['100 mg/m²', '100 mg'],
    ['5 mg/kg/day/min/s/dose', '5 mg/kg/day/min/s'],
    ['5 mg/mL', '5 mg/dL'],
    ['5 mg/5 mL', '5 mg'],
    ['5 mg/5 mL', '5 mg/2 mL'],
    ['3 g/24 hours', '3 g'],
    ['60 mL/min/1.73 m2', '60 mL/min'],
    ['2 mcg/kg/min', '2 mcg/kg'],
    ['2 mcg/kg/min', '2 mcg/kg/hr'],
    ['5 mg/kg', '5 mg/kg/second'],
    ['5 mg/kg', '5 mg/kg/dose'],
    ['3 mmol/L', '3 mmol'],
    ['4 mEq/L', '4 mEq'],
    ['1 g/dL', '1,000 mg'],
    ['7 IU/mL', '7 IU'],
    ['5 mg/day', '5 mg/hour'],
    ['10 mg/kg/d', '10 mg/kg/wk'],
    ['5 mg/tablet', '5 mg/capsule'],
    ['5 mg/vial', '5 mg'],
    ['5 mg/kg/infusion', '5 mg/kg'],
    ['10 IU/spray', '10 IU/actuation'],
    ['10 mg/kg/device', '10 mg/kg'],
    ['$100/constructor', '$100'],
    ['$5/transaction', '$5/filing'],
    ['50 mL/hr', '50 mL'],
    ['$100/month', '$100'],
    ['$100/month', '$100/year'],
    ['$20/user/month', '$20/month'],
    ['$2 million per occurrence', '$2 million per claim'],
    ['$5,000 per quarter', '$5,000 per employee'],
    ['$5,000 per calendar year', '$5,000 per calendar month'],
    ['USD 50/hour', 'USD 50/day'],
    ['5%/year', '5%'],
    ['5% per year', '5% per month'],
  ]) {
    const check = assertDoc02(source, draft, 'fail', 1);
    assert.ok(check.evidence.some((line) => line.includes(draft)), draft);
    assertDoc02(draft, source, 'fail', 1);
  }
});

test('DOC-02 accepts equivalent rate spellings and exact metric and basis point conversions', () => {
  for (const [source, draft] of [
    ['$100/month', '$100 per month'],
    ['$100/mo', '$100 per month'],
    ['$20/user/month', '$20 per user per month'],
    ['$2 million per occurrence', '$2M/occurrence'],
    ['$5,000 per calendar year', '$5k/calendar-year'],
    ['5 mg/tablet', '5 mg per tablet'],
    ['5 mg/vial', '5 mg per vial'],
    ['10 mg/sachet', '10 mg per sachet'],
    ['$5/transaction', '$5 per transaction'],
    ['10 mg/kg/d', '10 mg/kg per day'],
    ['10 mg/kg/wk', '10 mg/kg per week'],
    ['USD 50/hour', 'USD 50 per hr'],
    ['5%/year', '5 percent per year'],
    ['5%/yr', '5% per annum'],
    ['50 mL/hr', '50 mL/h'],
    ['50 mL/sec', '50 mL per second'],
    ['2 mcg/kg/min', '2 µg / kg / minute'],
    ['5 mg/kg', '5 mg  /  kg'],
    ['100 mg/m²', '100 mg/m2'],
    ['3 g/24 hours', '3000 mg per 24 hrs'],
    ['1 g/100 mL', '1000 mg/dL'],
    ['60 mL/min/1.73 m2', '60 mL/min/1.730m²'],
    ['1,000 mg', '1 g'],
    ['0.5 g', '500 mg'],
    ['1,000 mcg', '1 mg'],
    ['50 µg', '50 mcg'],
    ['50 μg', '50 mcg'],
    ['500 milligrams', '0.5 grams'],
    ['50 ug', '.05 mg'],
    ['1,000 mL', '1 L'],
    ['100 mL', '1 dL'],
    ['500 µL', '0.5 mL'],
    ['50 bps', '0.5%'],
    ['50 BPS', '0.5%'],
    ['100 bps', '1%'],
    ['25 basis points', '0.25%'],
    ['-50 bps/year', '-.5% per year'],
    ['1 g/dL', '1,000 mg/dL'],
    ['10 mg/dL', '100 mg/L'],
    ['1 g/L', '1 mg/mL'],
    ['0 mg', '0.000 g'],
    ['0.125 mg/kg', '125 mcg/kg'],
  ]) {
    assertDoc02(source, draft, 'pass', 1);
    assertDoc02(draft, source, 'pass', 1);
  }
});

test('DOC-02 keeps SI case, scale, currency and exact decimal differences', () => {
  for (const [source, draft] of [
    ['5 mg', '5 Mg'],
    ['5 mg', '5 MG'],
    ['5 kg', '5 KG'],
    ['5 mL', '5 ML'],
    ['5 mL', '5 Ml'],
    ['5 mg/mL', '5 mg/ML'],
    ['5 mmol/L', '5 Mmol/L'],
    ['5 mEq/L', '5 MEq/L'],
    ['5 mHz', '5 MHz'],
    ['5 mW', '5 MW'],
    ['5 mV', '5 MV'],
    ['5 mPa', '5 MPa'],
    ['1 mg', '1 mcg'],
    ['1 L', '1 dL'],
    ['1 g/dL', '1,000 mg/L'],
    ['1 mg/kg', '1000 mcg'],
    ['50 bps', '50%'],
    ['USD 50/hour', 'EUR 50/hour'],
    ['1 g', '1000.0000000001 mg'],
    ['$10,000,000,000.01', '$10,000,000,000.02'],
  ]) {
    assertDoc02(source, draft, 'fail', 1);
    assertDoc02(draft, source, 'fail', 1);
  }
});

test('DOC-02 scans large mixed documents and long unitless digit runs in linear time', () => {
  const row = 'Section 4.2: CYP3A4, 10–20 mg/kg, 120/80 mmHg, $100/month, 50 bps. ';
  const equivalent = '10 to 20 mg per kg, 120 / 80 mm Hg, $100 per month, 0.5%. ';
  assertDoc02(row.repeat(1024), equivalent.repeat(1024), 'pass', 6 * 1024);
  const scan = (n) => {
    const text = row.repeat(n) + '9'.repeat(64 * n) + 'x. ';
    assert.ok(text.length >= 50 * 1024);
    const start = performance.now();
    assertDoc02(text + '3-5 business days', text + '1-5 business days', 'fail', 6 * n + 2);
    return performance.now() - start;
  };
  scan(512);
  const small = Math.min(scan(512), scan(512), scan(512));
  const large = Math.min(scan(2048), scan(2048), scan(2048));
  assert.ok(large < small * 9 + 15, `DOC-02 at 4x size took ${large} ms vs ${small} ms`);
});

test('DOC-02 scans adversarial 64 KiB inputs through the final figure', () => {
  const limit = process.env.CI ? 1400 : 400;
  for (const [label, prefix, count] of [
    ['grouped digits', '1' + ',000'.repeat(16384), 0],
    ['dash chain', '1-'.repeat(32768), 0],
    ['slash chain', '1/'.repeat(32768), 0],
    ['unit spacing', '1 mg' + ' '.repeat(65536) + 'x', 1],
    ['compound rate', '1 mg' + '/kg'.repeat(22000), 1],
    ['distinct ranges', Array.from({ length: 5000 }, (_, i) => `${i}-${i + 1} mg/kg`).join(' '), 10000],
  ]) {
    assert.ok(prefix.length >= 65536, label);
    const source = prefix + '; 25-50 bps';
    const draft = prefix + '; 24-50 bps';
    const start = performance.now();
    const check = assertDoc02(source, draft, 'fail', count + 2);
    const elapsed = performance.now() - start;
    assert.deepEqual(check.evidence.slice(0, -1), ['Draft figure not in source: 24-50 bps']);
    assert.ok(elapsed < limit, `${label} took ${elapsed.toFixed(1)} ms`);
  }
});

test('Public copy hygiene, safe-DOM, and privacy checks', () => {
  for (const field of ['email', 'linkedinUrl', 'xUrl', 'substackUrl', 'githubUrl']) {
    assert.ok(SITE_CONFIG[field]);
  }
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const expectedHref of [
    `mailto:${SITE_CONFIG.email}`,
    SITE_CONFIG.linkedinUrl,
    SITE_CONFIG.xUrl,
    SITE_CONFIG.substackUrl,
    SITE_CONFIG.githubUrl,
  ]) {
    assert.ok(indexHtml.includes(`href="${expectedHref}"`));
  }

  const publicFiles = [
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'styles.css'),
    path.join(ROOT, 'README.md'),
    path.join(ROOT, 'src/data/site-config.js'),
    path.join(ROOT, 'src/data/specimens.js'),
    path.join(ROOT, 'src/engine/normalize.js'),
    path.join(ROOT, 'src/engine/quote-extraction.js'),
    path.join(ROOT, 'src/engine/aho-corasick.js'),
    path.join(ROOT, 'src/engine/checks.js'),
    path.join(ROOT, 'src/engine/document-verifier.js'),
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
    /pre-emit\s+critique/i,
    /P5\s+H5\s+E5/,
    /\bHallmark\b/,
    /\bit['’]s\s+not\s+[^.,;]{2,50}[,-]\s*it['’]s\b/i,
    /\bisn['’]t\s+[^.,;]{2,50}[,-]\s*it['’]s\b/i,
    /\bnot\s+just\s+[^.,;]{2,40}[,-]\s*it['’]s\b/i,
    /\binstead\s+of\b/i,
    /\brather\s+than\b/i,
    /\bdelve\b/i,
    /\btapestry\b/i,
    /\btestament\b/i,
    /\bMost\s+teams\b/,
    /Routed\s+to\s+rubric\s+LLM/i,
    /~380\s+est\./,
    /warm\s+vellum/i,
    /Enable optional contact links in/i,
    /~80%/,
    /\bHarborline\b/i,
    /\bmarine\s+cargo\b/i,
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
