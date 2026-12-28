/**
 * Synthetic EdTech assessment cases modeled on real QC failure classes,
 * shared chart data, application profiles, and short working notes.
 */

export const ENZYME_TRIALS = [
  { trial: 'T1', label: 'Trial 1', claimed: '14', drawn: 14, mismatch: false },
  { trial: 'T2', label: 'Trial 2', claimed: 'rising', drawn: 22, mismatch: false },
  { trial: 'T3', label: 'Trial 3', claimed: 'rising', drawn: 16, mismatch: true },
  { trial: 'T4', label: 'Trial 4', claimed: '24', drawn: 11, mismatch: true },
];

export function getEnzymeChartSummary(trials = ENZYME_TRIALS) {
  const first = trials[0];
  const last = trials[trials.length - 1];
  const peak = trials.reduce((best, row) => (row.drawn > best.drawn ? row : best), trials[0]);
  const claimedPeakVal = Number(last.claimed);
  const valueMismatch = Number.isFinite(claimedPeakVal) && claimedPeakVal !== last.drawn;
  const trendMismatch = peak.trial !== last.trial;
  const errorCount = (valueMismatch ? 1 : 0) + (trendMismatch ? 1 : 0);

  return {
    first,
    last,
    peak,
    claimedPeakVal,
    errorCount,
    textOnlyHeadline: `The answer key says ${last.claimed}. A text check passed it.`,
    withChartHeadline: `The answer key says ${last.claimed}. The chart says ${last.drawn}.`,
    headline: `The answer key says ${last.claimed}. The chart says ${last.drawn}.`,
    claim: `Authored key (A): Enzyme rate rose steadily from ${first.claimed} μmol/min in ${first.label} to a peak of ${last.claimed} μmol/min in ${last.label}.`,
    rationale: `Choice A is correct because the rate climbed steadily from ${first.claimed} μmol/min in ${first.label} to a peak of ${last.claimed} μmol/min in ${last.label}.`,
    withChartBadge: `With chart: ${errorCount} error${errorCount === 1 ? '' : 's'}`,
    withChartNote: `Scripted example. Reading the plotted bars catches ${errorCount === 2 ? 'both errors' : `${errorCount} error${errorCount === 1 ? '' : 's'}`}: ${last.label} is drawn at ${last.drawn} (not ${last.claimed}), and the peak was ${peak.label} (${peak.drawn}).`,
  };
}

export const HERO_CHART_CASE = {
  id: 'SCI-BIO-07',
  stem: 'Based on Figure 1, how did enzyme catalysis rate change across Trials 1 through 4?',
  textOnlyBadge: 'Text only: passed',
  textOnlyNote:
    'Scripted example. Without the image, the stem, answer key, and rationale agree with each other, so a text-only check returned pass.',
};

export const SPECIMENS = [
  {
    id: 'case-04-editable',
    tabLabel: 'Edit a question',
    subject: 'Editable draft · SCI-ENV-12',
    runMode: 'Live in browser',
    whyItMatters: 'Every check updates as you type.',
    layerCaught: 'Local checks',
    editable: true,
    item: {
      id: 'SCI-ENV-12',
      stem: 'Based on the passage, how did marsh nitrate levels change after seasonal wetland restoration?',
      passage: '',
      hasVisualAsset: false,
      options: {
        A: 'Nitrate runoff rose sharply across every growing season',
        B: 'Nitrate runoff dropped by 42 percent across three consecutive growing seasons as restored marsh sediments filtered agricultural outflow before reaching the estuary',
        C: 'Nitrate runoff stayed flat across all three seasons',
        D: 'Nitrate runoff doubled during winter storm peaks',
      },
      correctKey: 'B',
      rationale:
        'Per the passage, "wetland soils permanently trap 100% of atmospheric nitrogen" [INSERT STANDARD]. Therefore, Choice C is the correct answer.',
      feedback: {
        A: 'Incorrect. Review the passage and try again.',
        C: 'A 42 percent reduction across three seasons rules out a flat reading.',
        D: 'Incorrect. Review the passage and try again.',
      },
    },
    fixedItem: {
      id: 'SCI-ENV-12',
      stem: 'Based on the passage, how did marsh nitrate levels change after seasonal wetland restoration?',
      passage:
        'Field measurements taken across three growing seasons show that "restored marsh sediments reduced dissolved nitrate runoff by 42 percent before outflow reached the estuary."',
      hasVisualAsset: false,
      options: {
        A: 'Nitrate runoff rose sharply across all three seasons',
        B: 'Nitrate runoff dropped by 42 percent across three seasons',
        C: 'Nitrate runoff stayed unchanged across all three seasons',
        D: 'Nitrate runoff doubled after winter storm peaks',
      },
      correctKey: 'B',
      rationale:
        'Choice B is correct. Per the passage, "restored marsh sediments reduced dissolved nitrate runoff by 42 percent before outflow reached the estuary."',
      feedback: {
        A: 'The passage reports a 42 percent reduction in nitrate runoff, not an increase.',
        C: 'A 42 percent reduction across three seasons rules out an unchanged reading.',
        D: 'Winter storm doubling is not reported in the field measurements.',
      },
    },
  },

  {
    id: 'case-01-contradiction',
    tabLabel: 'Sibling conflict',
    subject: 'Reading item bank',
    runMode: 'Live in browser',
    headline: 'One key says tolls. The other says bonds.',
    whyItMatters:
      'Both questions pass every single-item check alone, then contradict each other on the exact same quoted sentence.',
    layerCaught: 'Cross-item check',
    sourceTitle: 'Shared passage sentence',
    sourceExcerpt:
      'During the 1848 legislative hearings on enlarging the western canal locks, state treasurers opposed issuing new debt. Ultimately, "the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies," shifting construction costs directly onto commercial shipping.',
    highlightedSpan:
      'the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies',
    item: {
      id: 'RDG-HIS-14',
      stem: 'Based on the passage, how did the canal commission mandate that the 1848 lock expansion be funded?',
      passage:
        'During the 1848 legislative hearings on enlarging the western canal locks, state treasurers opposed issuing new debt. Ultimately, "the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies," shifting construction costs directly onto commercial shipping.',
      options: {
        A: 'Through tonnage tolls collected by local freight boards',
        B: 'Through state bond levies approved by treasurers',
        C: 'Through direct federal harbor grants to western counties',
        D: 'Through private railroad right-of-way leases',
      },
      correctKey: 'A',
      rationale:
        'Choice A is correct. The passage states that "the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies."',
      feedback: {
        B: 'The passage notes that the commission chose tonnage tolls, not state bond levies.',
        C: 'Federal harbor grants are not mentioned as a funding mechanism in the excerpt.',
        D: 'Railroad leases do not appear in the passage as the source of expansion funds.',
      },
      siblings: [
        {
          id: 'RDG-HIS-19',
          stem: 'According to the passage, which financing mechanism did the canal commission adopt for lock expansion?',
          passage:
            'During the 1848 legislative hearings on enlarging the western canal locks, state treasurers opposed issuing new debt. Ultimately, "the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies," shifting construction costs directly onto commercial shipping.',
          options: {
            A: 'Municipal property assessments along the towpath',
            B: 'Emergency federal canal subsidies',
            C: 'State bond levies issued by the canal commission',
            D: 'Private bank loans underwritten by merchants',
          },
          correctKey: 'C',
          rationale:
            'Choice C is correct because the passage quotes "the canal commission required local freight boards to fund lock expansion through tonnage tolls, not state bond levies."',
          feedback: {
            A: 'Property assessments along the towpath are not described in the excerpt.',
            B: 'Federal subsidies are not named as the commission financing mechanism.',
            D: 'Merchant bank loans are not cited in the legislative hearings passage.',
          },
        },
      ],
    },
    pipelineStages: [
      {
        layer: 'Cross-item',
        name: 'Shared-span key check',
        status: 'fail',
        note: 'Both items quote the same sentence with opposite keyed answers: RDG-HIS-14 keys tonnage tolls (A); RDG-HIS-19 keys state bond levies (C).',
      },
      {
        layer: 'Release gate',
        name: 'Bank quarantine',
        status: 'blocked',
        note: 'Blocked before publish until the conflicting sibling is fixed.',
      },
    ],
  },

  {
    id: 'case-03-blindsolve',
    tabLabel: 'Blind solve',
    subject: 'Reading comprehension',
    runMode: 'Scripted replay (local checks live)',
    headline: 'Two answers fit the passage.',
    whyItMatters:
      'Show a judge the answer key first and it often defends a flawed key. Hiding the key and asking three model families to solve blind flags ambiguous items for rewrite.',
    layerCaught: '3-family blind solve',
    verdictLabel: 'Two answers fit',
    sourceTitle: 'Passage excerpt',
    sourceExcerpt:
      'Long-term surveys along the northern reef trace kelp forest recovery to two coupled mechanisms. Reintroduced sea otters sharply reduced purple urchins that ate young kelp, while seasonal cold-water upwelling currents delivered dissolved nitrates that accelerated kelp spore recruitment across cleared rock.',
    item: {
      id: 'RDG-ECO-31',
      stem: 'According to the passage, which factor contributed to the recovery of coastal kelp forests along the northern reef?',
      passage:
        'Long-term surveys along the northern reef trace kelp forest recovery to two coupled mechanisms. Reintroduced sea otters sharply reduced purple urchins that ate young kelp, while seasonal cold-water upwelling currents delivered dissolved nitrates that accelerated kelp spore recruitment across cleared rock.',
      options: {
        A: 'Artificial reef concrete blocks installed near harbor walls',
        B: 'Predation by reintroduced sea otters reducing urchin grazing',
        C: 'Warm surface currents expanding tropical coral cover',
        D: 'Cold-water upwelling currents accelerating kelp spore recruitment',
      },
      correctKey: 'B',
      rationale:
        'Choice B is correct. The passage explains that reintroduced sea otters reduced purple urchins that ate young kelp.',
      feedback: {
        A: 'Artificial concrete reefs are not mentioned anywhere in the survey passage.',
        C: 'The passage describes cold-water upwelling, not warm tropical surface currents.',
        D: 'Consider the predator-prey interaction described in the first mechanism of the passage.',
      },
    },
    supportedOptions: [
      {
        key: 'B',
        role: 'Draft key',
        votes: '1 of 3 blind solvers',
        evidence:
          'Directly supported by: "Reintroduced sea otters sharply reduced purple urchins that ate young kelp."',
      },
      {
        key: 'D',
        role: 'Also supported',
        votes: '2 of 3 blind solvers',
        evidence:
          'Directly supported by: "seasonal cold-water upwelling currents delivered dissolved nitrates that accelerated kelp spore recruitment." The stem asks for "which factor" without narrowing to predation.',
      },
    ],
    blindDisagreementNote: 'Disagreement flags ambiguity for rewrite; vote count alone never proves uniqueness.',
    pipelineStages: [
      {
        layer: 'Local checks',
        name: 'Deterministic checks (live)',
        status: 'pass',
        note: 'Required fields, distinct options, balanced lengths, aligned rationale, and distinct feedback all pass.',
      },
      {
        layer: 'Blind solve',
        name: 'Key-hidden multi-family replay',
        status: 'fail',
        note: 'Solvers split across B and D because both mechanisms are stated verbatim in the same sentence.',
      },
      {
        layer: 'Release gate',
        name: 'Item quarantine',
        status: 'blocked',
        note: 'Blocked before student release; routed for distractor rewrite so only one choice fits.',
      },
    ],
  },

  {
    id: 'case-05-monoculture',
    tabLabel: 'Bank drift',
    subject: 'Question-bank wording',
    runMode: 'Live in browser',
    headline: 'All four questions pass single-item QC. Every stem starts with the same six words.',
    whyItMatters:
      'Single-item checks cannot see the bank around a question. Swap one organelle name inside the same opening frame and every question passes while the lesson turns repetitive.',
    layerCaught: 'Pool wording check',
    verdictLabel: 'Repeated wording',
    poolItems: [
      {
        id: 'BIO-101',
        stem: 'What is the main function of the mitochondria in a eukaryotic cell?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'Producing ATP through cellular respiration in cells',
          B: 'Storing genetic material inside nuclear chromatin strands',
          C: 'Packaging new proteins for cellular membrane export',
          D: 'Digesting worn organelles with hydrolytic acid enzymes',
        },
        correctKey: 'A',
        rationale: 'Choice A is correct because mitochondria synthesize ATP through aerobic cellular respiration.',
        feedback: {
          B: 'Chromatin storage happens inside the nucleus, not in mitochondria.',
          C: 'Protein sorting and packaging are handled by the Golgi apparatus.',
          D: 'Acidic digestion of worn organelles is performed by lysosomes.',
        },
      },
      {
        id: 'BIO-104',
        stem: 'What is the main function of the chloroplasts in a eukaryotic cell?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'Digesting worn organelles with hydrolytic acid enzymes',
          B: 'Assembling ribosomal subunits inside dense nuclear bodies',
          C: 'Converting light energy into sugars in cells',
          D: 'Anchoring spindle fibers during mitotic cell division',
        },
        correctKey: 'C',
        rationale: 'Choice C is correct because chloroplasts capture light energy inside thylakoids to synthesize sugars.',
        feedback: {
          A: 'Acidic digestion of worn organelles is performed by lysosomes.',
          B: 'Ribosomal subunit assembly takes place inside the nucleolus.',
          D: 'Spindle-fiber anchoring in animal cells is organized by centrosomes.',
        },
      },
      {
        id: 'BIO-109',
        stem: 'What is the main function of the ribosomes in a eukaryotic cell?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'Pumping protons across folded inner membranes',
          B: 'Building polypeptide chains from amino acids',
          C: 'Maintaining water turgor inside central vacuoles',
          D: 'Breaking down very-long-chain fatty acid molecules',
        },
        correctKey: 'B',
        rationale: 'Choice B is correct because ribosomes link amino acids into polypeptides during translation.',
        feedback: {
          A: 'Proton pumping across cristae occurs during mitochondrial electron transport.',
          C: 'Turgor pressure regulation is handled by the central vacuole.',
          D: 'Very-long-chain fatty acid breakdown takes place in peroxisomes.',
        },
      },
      {
        id: 'BIO-112',
        stem: 'What is the main function of the lysosomes in a eukaryotic cell?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'Transcribing messenger RNA from nuclear DNA strands',
          B: 'Capturing solar energy inside stacked thylakoid membranes',
          C: 'Regulating selective ion transport across outer membranes',
          D: 'Breaking down damaged organelles and cellular debris',
        },
        correctKey: 'D',
        rationale: 'Choice D is correct because lysosomes recycle damaged cellular material with hydrolytic enzymes.',
        feedback: {
          A: 'Transcription of mRNA from DNA templates occurs inside the nucleus.',
          B: 'Light capture by chlorophyll occurs in chloroplasts, not lysosomes.',
          C: 'Selective ion diffusion is controlled by plasma-membrane channel proteins.',
        },
      },
    ],
  },
];

export const SANDBOX_TEMPLATES = {
  broken: {
    label: 'Broken example',
    item: {
      id: 'CUSTOM-01',
      stem: 'Based on the diagram above, why does stomatal closure slow carbon fixation during drought?',
      passage: '',
      hasVisualAsset: false,
      options: {
        A: 'It limits carbon dioxide diffusion into leaf air spaces',
        B: 'It limits carbon dioxide diffusion into leaf air spaces.',
        C: 'It increases root water uptake during midday heat',
        D: 'It converts stored starch directly into atmospheric oxygen',
      },
      correctKey: 'A',
      rationale:
        'Per the passage, "guard cells completely halt photosynthesis for seven days" [INSERT SKILL TAG]. Therefore, Choice C is the correct answer.',
      feedback: {
        B: 'Incorrect. Review the passage and try again.',
        C: 'Incorrect. Review the passage and try again.',
        D: 'Starch breakdown does not directly release atmospheric oxygen.',
      },
      siblings: [],
    },
  },
  contradiction: {
    label: 'Conflicting keys',
    item: {
      id: 'CUSTOM-PAIR-A',
      stem: 'According to the excerpt, how did the 1911 watershed compact allocate dry-season reservoir releases?',
      passage:
        'The 1911 Watershed Compact stated that "downstream municipal water boards hold first priority over agricultural irrigation canals during drought years."',
      hasVisualAsset: false,
      options: {
        A: 'Downstream municipal water boards receive first priority',
        B: 'Agricultural irrigation canals receive first priority',
        C: 'Hydroelectric turbine operators split all inflows evenly',
        D: 'Upstream mining districts control all summer gates',
      },
      correctKey: 'B',
      rationale:
        'Choice B is correct because the excerpt states that "downstream municipal water boards hold first priority over agricultural irrigation canals during drought years."',
      feedback: {
        A: 'Check which user group the clause places first during drought years.',
        B: 'The compact places municipal boards ahead of agricultural irrigation canals during drought years.',
        C: 'Hydroelectric splits are not part of the 1911 drought priority rule.',
        D: 'Mining districts are not granted summer gate priority in the excerpt.',
      },
      siblings: [
        {
          id: 'CUSTOM-PAIR-B',
          stem: 'Under the 1911 watershed compact excerpt, who holds first priority during drought years?',
          passage:
            'The 1911 Watershed Compact stated that "downstream municipal water boards hold first priority over agricultural irrigation canals during drought years."',
          options: {
            A: 'Downstream municipal water boards receive first priority',
            B: 'Agricultural irrigation canals receive first priority',
            C: 'State barge authorities hold summer lock rights',
            D: 'Private timber mills receive reserve discharges',
          },
          correctKey: 'A',
          rationale:
            'Choice A is correct citing "downstream municipal water boards hold first priority over agricultural irrigation canals during drought years."',
          feedback: {
            B: 'The compact places municipal boards ahead of irrigation canals in drought years.',
            C: 'Barge authorities are not named in the drought allocation clause.',
            D: 'Timber mills are not granted discharge priority in the excerpt.',
          },
        },
      ],
    },
  },
  compliance: {
    label: 'Compliance policy',
    item: {
      id: 'COMP-FIN-04',
      stem: 'Under the policy excerpt, within how many business days must a Tier-2 dispute exceeding $10,000 be escalated to Compliance?',
      passage:
        'Section 4.2 of the Escalation Policy states that "all Tier-2 payment disputes exceeding $10,000 must be escalated to Compliance within 3 business days of initial intake."',
      hasVisualAsset: false,
      options: {
        A: 'Within 3 business days of initial intake',
        B: 'Within 10 business days of initial intake',
        C: 'Within 30 business days of quarterly settlement',
        D: 'Only after external audit sign-off closes',
      },
      correctKey: 'A',
      rationale:
        'Choice A is correct. Under the policy, "all Tier-2 payment disputes exceeding $10,000 must be escalated to Compliance within 3 business days of initial intake."',
      feedback: {
        B: 'Section 4.2 requires escalation within 3 business days, not 10 business days.',
        C: 'Quarterly settlement timelines do not govern Tier-2 dispute escalation.',
        D: 'Escalation happens within 3 business days of initial intake, before external audit sign-off.',
      },
      siblings: [],
    },
  },
  clean: {
    label: 'Clean example',
    item: {
      id: 'CUSTOM-CLEAN-01',
      stem: 'According to the passage, why do desert kangaroo rats survive without drinking standing water?',
      passage:
        'Physiological studies note that "kangaroo rats derive nearly all required water metabolically from oxidizing dry seeds and conserve moisture via highly concentrated urine."',
      hasVisualAsset: false,
      options: {
        A: 'They generate metabolic water from dry seeds and conserve moisture',
        B: 'They lick morning dew off desert grasses before sunrise',
        C: 'They store rainwater inside fat tissue across dry months',
        D: 'They absorb moisture from damp burrow soil through their skin',
      },
      correctKey: 'A',
      rationale:
        'Choice A is correct. The passage states that "kangaroo rats derive nearly all required water metabolically from oxidizing dry seeds and conserve moisture via highly concentrated urine."',
      feedback: {
        B: 'The passage attributes survival to oxidizing dry seeds, not collecting morning dew.',
        C: 'Water comes from seed metabolism during digestion, not stored rainwater in fat tissue.',
        D: 'Kangaroo rats do not absorb soil moisture through their skin; they produce water metabolically from dry seeds.',
      },
      siblings: [],
    },
  },
};

export const APPLICATIONS_BUILT = [
  {
    id: 'app-timed-exam',
    stack: 'Production · Node 22, SQLite WAL, Docker',
    title: 'Timed exams',
    appshot: {
      src: './assets/appshot-timed-exam.png?v=49',
      alt: 'Timed exams screen showing a split reading passage and question workspace, server timer at 26:14, eliminated choice D, and Q14 queued locally while reconnecting',
      caption: 'Split reading view with server timer (26:14) and Q14 queued locally while reconnecting.',
    },
    summary:
      'The server keeps time. If Wi-Fi drops, the app queues answers locally with idempotency keys and blocks submission until the server confirms every write.',
    detail:
      'an idle-session reaper closes abandoned runs while cohort switches automatically recompute module deadlines.',
  },
  {
    id: 'app-hybrid-runtime',
    stack: 'Production · Node 22, built-in node:sqlite, zero npm deps',
    title: 'Writing practice',
    appshot: {
      src: './assets/appshot-hybrid-language.png?v=49',
      alt: 'Writing practice screen showing the greenhouse fans comma-splice prompt, a semicolon revision graded locally, and an open Look back reference drawer',
      caption: 'Comma-splice revision editor with local feedback and open reference notes.',
    },
    summary:
      'I wrote deterministic rules for the sentence errors I could predict. Unfamiliar rewrites escalate to an isolated model grader in production.',
    detail:
      'Curriculum authors drop JSON lesson packs into the repo and run a local schema check before merging, without waiting on engineering.',
    hasLiveHybridGrader: true,
  },
  {
    id: 'app-dual-graph',
    stack: 'Prototype · Python, dual-graph model',
    title: 'Adaptive reading prototype',
    appshot: {
      src: './assets/appshot-dual-graph.png?v=49',
      alt: 'Adaptive reading prototype showing Lesson 3 of 5 Storm Surge Buffers on the left and a matching 5-lesson pathway with 2 of 5 read and Lesson 3 in progress on the right',
      caption: 'Lesson 3 (Storm Surge Buffers) with 5-lesson path and look-back.',
    },
    summary:
      'Did the reader miss what an estuary is, or how the grass slows the water? Those need different follow-ups.',
    detail:
      'Missing background terms trigger a short pre-teach card before the passage; missed reasoning triggers a focused repair question on the text.',
  },
];

export const FIELD_NOTES = [
  {
    id: 'note-human-qc',
    title: 'I kept paying people to find the same mistake. So I wrote a check for it.',
  },
  {
    id: 'note-monoculture',
    title: 'All four questions passed. They start with the same six words.',
  },
];
