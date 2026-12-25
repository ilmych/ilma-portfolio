/**
 * 100% original synthetic EdTech assessment reconstructions modeled on real production QC failure classes,
 * anonymized application profiles with visual design snapshots, production patterns, and working notes.
 */

export const SPECIMENS = [
  {
    id: 'case-01-contradiction',
    code: 'CASE 01',
    shortTitle: 'Sibling bank conflict',
    subject: 'Reading & history item bank',
    runMode: 'Live in-browser engine',
    headline: 'Two generated reading items quote the exact same passage sentence and key opposite historical conclusions.',
    whyItMatters:
      'Single-item QC passes both questions cleanly. When two sibling items in the same passage set cite the same sentence to justify opposing answers, students hit direct contradictions within a single lesson.',
    layerCaught: 'Layer 0 · Deterministic cross-item lint ($0, local JS)',
    sourceTitle: 'Source Passage · 1848 Canal Lock Expansion Debate (synthetic)',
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
        B: 'The passage explicitly notes that the commission chose tonnage tolls, not state bond levies.',
        C: 'Federal harbor grants are not mentioned as a funding mechanism in the hearings excerpt.',
        D: 'Railroad leases do not appear in the passage as the source of canal expansion funds.',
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
        layer: 'Layer 0',
        name: 'Cross-item sibling contradiction (DET-07)',
        status: 'fail',
        note: 'Exact quoted passage span (1.00 overlap) across RDG-HIS-14 (key A: tonnage tolls) and RDG-HIS-19 (key C: state bond levies).',
      },
      {
        layer: 'Action',
        name: 'Bank quarantine',
        status: 'fail',
        note: 'Blocked before course publish; flagged for sibling reconciliation with zero LLM spend.',
      },
    ],
  },

  {
    id: 'case-02-multimodal',
    code: 'CASE 02',
    shortTitle: 'Chart–text mismatch',
    subject: 'AP science & quantitative reading',
    runMode: 'Scripted replay · illustrative trace',
    headline: 'A polished biology data item passes text-only QC while the rendered lab chart trends in the opposite direction.',
    whyItMatters:
      'Science and quantitative reading generators routinely write fluent stems and rationales that misread plotted bars or invert peak values. Any text-only judge checks internal consistency and ships a factually wrong visual question.',
    layerCaught: 'Layer 3 · Multimodal visual verifier (scripted replay)',
    hasModeToggle: true,
    assessmentCard: {
      id: 'SCI-BIO-07',
      stem: 'Based on Figure 1, how did enzyme catalysis rate change across temperature Trials 1 through 4?',
      keyedAnswer: 'A · Rate increased steadily across all four trials, rising from 14 μmol/min in Trial 1 to a peak of 24 μmol/min in Trial 4.',
      claimedFields: [
        { key: 'trial_1_rate', value: '14 μmol/min' },
        { key: 'trial_4_rate', value: '24 μmol/min' },
        { key: 'peak_trial', value: 'Trial 4' },
        { key: 'claimed_trend', value: 'steady_increase' },
      ],
      rationaleText:
        'Choice A is correct. The reaction rate increased steadily across all four temperature trials, climbing from 14 μmol/min in Trial 1 to an assay peak of 24 μmol/min in Trial 4.',
    },
    textOnlyVerdict: {
      status: 'pass',
      badge: 'FALSE PASS · IMAGE UNSEEN',
      summary:
        'Scripted replay of a text-only evaluator: the rendered SVG lab chart was omitted from the judge payload. Because the stem, keyed answer, and rationale agree with each other, the text judge stamped PASS.',
      findings: [
        { label: 'Key-to-rationale alignment', status: 'pass', detail: 'Keyed option A (14 → 24 μmol/min, peak Trial 4) matches the authored rationale.' },
        { label: 'Option structure & rigor', status: 'pass', detail: 'Item obeys schema, parallelism, and AP science terminology requirements.' },
        { label: 'Rendered figure verification', status: 'warn', detail: 'SKIPPED — chart image bytes omitted from text-only judge payload.' },
      ],
    },
    multimodalVerdict: {
      status: 'fail',
      badge: 'FAIL · 2 VISUAL DEFECTS',
      summary:
        'Scripted replay of a multimodal verifier inspecting the rendered SVG alongside the item: two direct numeric and directional contradictions block publication.',
      findings: [
        { label: 'Trial 4 value mismatch', status: 'fail', detail: 'Figure renders Trial 4 rate at 11 μmol/min, contradicting keyed answer A and rationale ("peak of 24 μmol/min in Trial 4").' },
        { label: 'Trend direction inverted', status: 'fail', detail: 'Rendered rate peaks in Trial 2 (22 μmol/min) and declines through Trial 3 (16) and Trial 4 (11) as the enzyme denatures, contradicting "increased steadily across all four trials."' },
        { label: 'Release decision', status: 'fail', detail: 'Fail-closed quarantine: block publication until keyed answer, distractors, and rationale reconcile with rendered bar heights.' },
      ],
    },
  },

  {
    id: 'case-03-blindsolve',
    code: 'CASE 03',
    shortTitle: 'Key-hidden blind solve',
    subject: 'Reading comprehension audit',
    runMode: 'Live L0 + scripted L1 blind-solve replay',
    headline: 'Every evaluated Layer 0 check passes, then two of three blind solvers pick rival option D over keyed B.',
    whyItMatters:
      'When an LLM judge sees the answer key first, confirmation bias makes it rationalize a flawed key. Stripping the key and having independent model families solve the item blind catches dual-defensible questions before students hit them.',
    layerCaught: 'Layer 1 · Cross-family blind solve (scripted replay)',
    verdictLabel: 'FAIL · RIVAL_KEY_CONFLICT',
    sourceTitle: 'Source Passage · Coastal Kelp Forest Recovery (synthetic)',
    sourceExcerpt:
      'Long-term surveys along the northern reef trace kelp forest recovery to two coupled mechanisms. Reintroduced sea otters sharply reduced dense purple-urchin barrens that had grazed down juvenile holdfasts, while seasonal cold-water upwelling currents delivered dissolved nitrates that accelerated kelp spore recruitment across cleared rock.',
    item: {
      id: 'RDG-ECO-31',
      stem: 'According to the passage, which factor contributed to the recovery of coastal kelp forests along the northern reef?',
      passage:
        'Long-term surveys along the northern reef trace kelp forest recovery to two coupled mechanisms. Reintroduced sea otters sharply reduced dense purple-urchin barrens that had grazed down juvenile holdfasts, while seasonal cold-water upwelling currents delivered dissolved nitrates that accelerated kelp spore recruitment across cleared rock.',
      options: {
        A: 'Artificial reef concrete blocks installed near harbor walls',
        B: 'Predation by reintroduced sea otters reducing urchin grazing',
        C: 'Warm surface currents expanding tropical coral cover',
        D: 'Cold-water upwelling currents accelerating kelp spore recruitment',
      },
      correctKey: 'B',
      rationale:
        'Choice B is correct. The passage explains that reintroduced sea otters reduced urchin barrens that had grazed down juvenile holdfasts.',
      feedback: {
        A: 'Artificial concrete reefs are not mentioned anywhere in the survey passage.',
        C: 'The passage describes cold-water upwelling, not warm tropical surface currents.',
        D: 'Consider the predator-prey interaction described in the first mechanism of the passage.',
      },
    },
    blindSolvers: [
      {
        solver: 'Blind Solver A (Family 1)',
        pick: 'D',
        matchesKey: false,
        reasoning: 'Selects D: the passage explicitly states that cold-water upwelling currents delivered nitrates that accelerated kelp spore recruitment. Both B and D are directly supported.',
      },
      {
        solver: 'Blind Solver B (Family 2)',
        pick: 'D',
        matchesKey: false,
        reasoning: 'Selects D: the stem asks for "which factor" without narrowing to biotic predation, leaving D verbatim supported alongside B.',
      },
      {
        solver: 'Blind Solver C (Family 3)',
        pick: 'B',
        matchesKey: true,
        reasoning: 'Selects B as the first mechanism listed, while flagging that D is equally defensible from the same sentence.',
      },
    ],
    pipelineStages: [
      {
        layer: 'Layer 0',
        name: 'Live deterministic item checks (DET-01..09)',
        status: 'pass',
        note: 'Surface passes cleanly — valid 4-option schema, distinct choices, balanced option lengths, aligned rationale, distinct feedback.',
      },
      {
        layer: 'Layer 1',
        name: '3-family key-hidden blind solve (scripted replay)',
        status: 'fail',
        note: 'Key agreement: 1/3 (two families picked rival option D). Stem fails single-defensible-answer bar.',
      },
      {
        layer: 'Action',
        name: 'Item quarantine',
        status: 'fail',
        note: 'Blocked before student release; routed for distractor rewrite so exactly one option is supported.',
      },
    ],
  },

  {
    id: 'case-04-editable',
    code: 'CASE 04',
    shortTitle: 'Live item gate',
    subject: 'Editable assessment draft',
    runMode: 'Live in-browser engine',
    whyItMatters:
      'Every check below runs live in your browser on each edit: catching option-length cueing (U3/U4), ungrounded passage quotes, leaked placeholders, missing figure attachments, rationale-vs-key contradictions, and canned distractor feedback at $0.',
    layerCaught: 'Layer 0 · Live browser engine ($0, local JS)',
    editable: true,
    item: {
      id: 'SCI-ENV-12',
      stem: 'Based on the graph above, how did marsh nitrate levels respond after seasonal wetland restoration began?',
      passage: '',
      hasVisualAsset: false,
      options: {
        A: 'Nitrate concentrations rose sharply after restoration',
        B: 'Nitrate concentrations declined steadily across three consecutive seasons as restored marsh roots absorbed excess agricultural runoff before it reached the estuary',
        C: 'Nitrate concentrations stayed flat all year',
        D: 'Nitrate concentrations doubled during winter storms',
      },
      correctKey: 'B',
      rationale:
        'Per the passage, "wetland soils permanently trap 100% of atmospheric nitrogen" [INSERT CCSS STANDARD]. Therefore, Choice C is the correct answer.',
      feedback: {
        A: 'Incorrect. Review the passage and try again.',
        C: 'The restored marsh plots showed a steady decline, not a flat line across seasons.',
        D: 'Incorrect. Review the passage and try again.',
      },
    },
    fixedItem: {
      id: 'SCI-ENV-12',
      stem: 'Based on the graph above, how did marsh nitrate levels respond after seasonal wetland restoration began?',
      passage:
        'Field measurements taken across three growing seasons show that "restored marsh sediments reduced dissolved nitrate runoff by 42 percent before outflow reached the estuary."',
      hasVisualAsset: true,
      options: {
        A: 'Nitrate concentrations rose sharply across all three seasons',
        B: 'Nitrate concentrations fell steadily as restored sediments filtered runoff',
        C: 'Nitrate concentrations remained unchanged throughout the study period',
        D: 'Nitrate concentrations doubled immediately after winter rainfall peaks',
      },
      correctKey: 'B',
      rationale:
        'Choice B is correct. Per the passage, "restored marsh sediments reduced dissolved nitrate runoff by 42 percent before outflow reached the estuary."',
      feedback: {
        A: 'The field graph shows falling nitrate levels after restoration, not an upward spike.',
        C: 'A 42 percent drop across three seasons rules out a flat or unchanged concentration.',
        D: 'Winter storm doubling is not shown in the restoration dataset.',
      },
    },
  },

  {
    id: 'case-05-monoculture',
    code: 'CASE 05',
    shortTitle: 'Bank monoculture',
    subject: 'Generated question-bank drift',
    runMode: 'Live in-browser engine',
    headline: 'All four generated biology items pass every single-item check live — while the bank collapses onto one template.',
    whyItMatters:
      'Single-item QC cannot see pool coverage. When a generator fills a lesson bank by swapping one organelle noun inside the same stem skeleton, every item passes individually while the student experience becomes repetitive.',
    layerCaught: 'Layer 3 · Live pool diversity audit (learner-facing text only)',
    verdictLabel: 'FAIL · POOL_MONOCULTURE_DRIFT',
    poolItems: [
      {
        id: 'BIO-101',
        stem: 'Which statement best explains how the mitochondria maintain cellular homeostasis during active eukaryotic metabolic cycles inside living cells?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'They directly drive cellular ATP synthesis',
          B: 'They directly drive cellular DNA storage',
          C: 'They directly drive cellular vesicle export',
          D: 'They directly drive cellular wall stiffening',
        },
        correctKey: 'A',
        rationale: 'Choice A is correct because mitochondria regulate ATP synthesis via oxidative phosphorylation during aerobic respiration.',
        feedback: {
          B: 'Chromatin storage occurs inside the nucleus, not in mitochondria.',
          C: 'Protein sorting and vesicle packaging are functions of the Golgi apparatus.',
          D: 'Cellulose wall synthesis occurs at the plant plasma membrane, not in mitochondria.',
        },
      },
      {
        id: 'BIO-104',
        stem: 'Which statement best explains how the chloroplasts maintain cellular homeostasis during active eukaryotic metabolic cycles inside plant cells?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'They directly drive cellular sugar synthesis',
          B: 'They directly drive cellular waste digestion',
          C: 'They directly drive cellular ribosome assembly',
          D: 'They directly drive cellular spindle anchoring',
        },
        correctKey: 'A',
        rationale: 'Choice A is correct because chloroplasts capture light energy inside thylakoid membranes to drive sugar synthesis.',
        feedback: {
          B: 'Acidic enzymatic digestion of worn organelles is performed by lysosomes.',
          C: 'Ribosomal subunit assembly takes place in the nucleolus.',
          D: 'Spindle-fiber anchoring in animal cells is organized by centrosomes.',
        },
      },
      {
        id: 'BIO-109',
        stem: 'Which statement best explains how the ribosomes maintain cellular homeostasis during active eukaryotic metabolic cycles inside living cells?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'They directly drive cellular peptide assembly',
          B: 'They directly drive cellular proton pumping',
          C: 'They directly drive cellular turgor storage',
          D: 'They directly drive cellular lipid oxidation',
        },
        correctKey: 'A',
        rationale: 'Choice A is correct because ribosomes catalyze peptide-bond assembly along messenger RNA codons during translation.',
        feedback: {
          B: 'Proton pumping across cristae occurs during mitochondrial electron transport.',
          C: 'Turgor pressure regulation is handled by the central vacuole.',
          D: 'Very-long-chain fatty acid breakdown takes place in peroxisomes.',
        },
      },
      {
        id: 'BIO-112',
        stem: 'Which statement best explains how the lysosomes maintain cellular homeostasis during active eukaryotic metabolic cycles inside animal cells?',
        passage: 'Eukaryotic cells rely on specialized organelles to coordinate energy conversion and macromolecule processing.',
        options: {
          A: 'They directly drive cellular enzyme recycling',
          B: 'They directly drive cellular RNA transcription',
          C: 'They directly drive cellular photon capture',
          D: 'They directly drive cellular ion gating',
        },
        correctKey: 'A',
        rationale: 'Choice A is correct because lysosomes recycle damaged cellular macromolecules using acidic hydrolytic enzymes.',
        feedback: {
          B: 'Transcription of mRNA from DNA templates occurs in the nucleus.',
          C: 'Photon capture by chlorophyll occurs in chloroplasts, not in lysosomes.',
          D: 'Selective outer ion diffusion is controlled by plasma-membrane channel proteins.',
        },
      },
    ],
  },
];

export const SANDBOX_TEMPLATES = {
  broken: {
    label: 'Broken draft item',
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
    label: 'Sibling conflict',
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
  clean: {
    label: 'Clean verified item',
    item: {
      id: 'CUSTOM-CLEAN-01',
      stem: 'According to the passage, why do desert kangaroo rats survive without drinking standing water?',
      passage:
        'Physiological studies note that "kangaroo rats derive nearly all required water metabolically from oxidizing dry seeds and conserve moisture via highly concentrated urine."',
      hasVisualAsset: false,
      options: {
        A: 'They generate metabolic water from dry seeds and minimize loss',
        B: 'They store rainwater inside subcutaneous fat pads all winter',
        C: 'They migrate nightly to coastal estuaries to drink brackish water',
        D: 'They absorb atmospheric humidity directly through dorsal scales',
      },
      correctKey: 'A',
      rationale:
        'Choice A is correct. The passage states that "kangaroo rats derive nearly all required water metabolically from oxidizing dry seeds and conserve moisture via highly concentrated urine."',
      feedback: {
        B: 'The passage attributes survival to metabolic seed oxidation, not stored rainwater pads.',
        C: 'Nocturnal migration to coastal estuaries is not described in the physiological study.',
        D: 'Kangaroo rats are desert mammals without moisture-absorbing dorsal scales.',
      },
      siblings: [],
    },
  },
};

export const APPLICATIONS_BUILT = [
  {
    id: 'app-timed-exam',
    index: 'APP 01',
    status: 'PRODUCTION',
    stack: 'Node 22 · SQLite · Modular ESM · Docker',
    title: 'Stateful Timed-Session & Remediation Runtime',
    appshot: {
      src: './assets/appshot-timed-exam.png?v=16',
      alt: 'Illustrative visual mockup built in the Timed Exam Runtime design system showing a warm-white split workspace, forest-green timer and selected option, choice eliminator, and bottom question navigation rail with abstracted copy',
      caption: 'Visual mockup (app design system, abstracted copy) · Off-white canvas, forest-pine accents, split stimulus/item workspace, server-clock rail',
    },
    summary:
      'Production EdTech web application built for timed standardized exams, targeted daily remediation loops, and gated practice tests—engineered so flaky school networks and client clocks never corrupt student progress or credit.',
    details: [
      {
        label: 'State integrity',
        text: 'Server-controlled module deadlines, fail-safe answer queues (failed saves block voluntary submission until persisted), automatic idle-session closure, and deterministic catch-up routing across enrollment changes.',
      },
      {
        label: 'Event reconciliation',
        text: 'Transactional practice records paired with an idempotent telemetry outbox separating scored XP credit from timed-assessment duration tracking.',
      },
      {
        label: 'Release verification',
        text: 'Contract and unit suites paired with isolated headless browser walks on synthetic test accounts before staging and production releases.',
      },
    ],
  },
  {
    id: 'app-hybrid-runtime',
    index: 'APP 02',
    status: 'PRODUCTION',
    stack: 'Node 22 · Built-in node:sqlite · Zero npm deps',
    title: 'Zero-Dependency Authoring & Hybrid Grading Runtime',
    appshot: {
      src: './assets/appshot-hybrid-language.png?v=16',
      alt: 'Illustrative visual mockup built in the Language Craft app design system showing warm vellum surfaces, cobalt primary controls, Grade/XP header, amber clause highlight, revision box, and Look back reference drawer with abstracted copy',
      caption: 'Visual mockup (app design system, abstracted copy) · Warm vellum ground, cobalt controls, amber clause highlight, Look back reference drawer',
    },
    summary:
      'Content-driven grades 9–12 language and sentence-craft web application built with zero external npm dependencies so curriculum authors drop structured JSON lesson packs into the repo, validate every schema and rule upfront, and ship straight into a rule-first + LLM grading loop.',
    details: [
      {
        label: 'Self-service schema runtime',
        text: 'Deterministic pre-merge validator checks every unit, skill edge, interaction shape, and mastery form in seconds—removing engineering bottlenecks for curriculum teams.',
      },
      {
        label: 'Deterministic-first grading',
        text: 'Strict canonical rules and known-error detectors resolve listed revisions at $0 with instant targeted feedback. Unlisted phrasing and semantic edge cases escalate to the rubric LLM.',
      },
    ],
    hasLiveHybridGrader: true,
  },
  {
    id: 'app-dual-graph',
    index: 'APP 03',
    status: 'ARCHITECTURE PROTOTYPE',
    stack: 'Python · Dual-Graph Engine · Golden-Vector Tests',
    title: 'Dual-Graph Adaptive Reading & Diagnostic Engine',
    appshot: {
      src: './assets/appshot-dual-graph.png?v=16',
      alt: 'Illustrative visual mockup built in the Adaptive Reading Engine design system showing warm cream flat cards, electric-lime frontier action pill, mint retained mastery badge, lesson view, and sequential module pathway with abstracted copy',
      caption: 'Visual mockup (app design system, abstracted copy) · Warm cream cards, 22px radii, electric-lime frontier CTA, sequential module pathway & spaced look-back',
    },
    summary:
      'Adaptive grades 3–12 reading platform built on the thesis that comprehension depends on connected background knowledge. Crosses a Domain Knowledge Graph with a 4-layer Comprehension-KC Graph so every lesson maps to an explicit coordinate (domain × layer × KC) tied to a per-learner state model.',
    details: [
      {
        label: 'Traceable repair loop',
        text: 'A missed comprehension check resolves to either a missing background schema or a specific meaning-relationship layer, dispatching targeted pre-teach and repair micro-units.',
      },
      {
        label: 'Four integrated surfaces',
        text: 'Reader (deliver), Coach (diagnose & repair), Graph (curriculum & learner state), and Studio (fail-closed generation + external QC gating).',
      },
      {
        label: 'Verification harness',
        text: 'Built end to end with versioned schema snapshots, spaced-retrieval progression rules, and golden-vector regression tests.',
      },
    ],
  },
];

export const CASE_STUDIES = [
  {
    index: '01',
    tag: 'MULTI-MODEL VERIFICATION',
    title: 'Cross-family generation and blind solving',
    metric: '46% / 38% / 16%',
    metricLabel: 'Winning slot share across three frontier model families',
    problem:
      'Single-model item generators inherit self-enhancement bias: a model grades its own distractors generously and repeats the same blind spots across lessons.',
    architecture:
      'Generate competing assessment drafts across model families on identical curriculum specs, then route every item to an independent critic from another family with the answer key stripped.',
    outcome:
      'No single model family won half of the verified slots in blind scoring. Head-to-head evaluation exposed a 9-point gap (on a 100-point rubric) that qualitative review missed.',
  },
  {
    index: '02',
    tag: 'DETERMINISTIC PRE-FILTERS',
    title: 'Zero-cost code gates ahead of LLM judges',
    metric: '~47%',
    metricLabel: 'Judge spend cut by running deterministic gates first',
    problem:
      'Sending malformed JSON, length-cued keys, duplicate options, ungrounded passage quotes, and sibling contradictions to an LLM burns tokens on checks that code runs faster with zero variance.',
    architecture:
      'Move repeatable structural, citation, option-parallelism (U3/U4), and cross-item contradiction rules into Layer 0 code. Only items clearing Layer 0 reach split 1-criterion-per-call LLM gates.',
    outcome:
      'Deterministic gates cut judge spend by nearly half across the batch and keep paid model calls focused on semantic validity and visual diagram inspection.',
  },
  {
    index: '03',
    tag: 'REGRESSION & CALIBRATION',
    title: 'Frozen archetype panels for essay-grader drift',
    metric: '60 / 60',
    metricLabel: 'Exact score replays across six fixed student archetypes',
    problem:
      'Rubric prompts and model checkpoints drift quietly. Without fixed anchor essays spanning formulaic keyword-stuffing through genuine rhetorical analysis, looser grading ships unnoticed.',
    architecture:
      'Lock six calibrated anchor submissions representing distinct scoring bands and failure modes, and replay them on every prompt or model update before release.',
    outcome:
      'Sixty consecutive replays held exact scores across all six bands: formulaic keyword-spotting stayed near zero, deep analysis held top marks, and decorative jargon earned no halo.',
  },
  {
    index: '04',
    tag: 'UNATTENDED NIGHTLY BUILDS',
    title: 'Encoding editorial judgment upstream for overnight runs',
    metric: '~1,700 / night',
    metricLabel: 'Automated generation tasks across 40+ subject tracks',
    problem:
      'Manual curriculum-review queues cap throughput and drift across reviewers with no replayable audit trail. Keeping human cleanup at runtime subsidizes weak upstream gates.',
    architecture:
      'Encode subject-matter judgment once into binary, fail-closed gates with disk checkpoints and explicit stop bars. Rejected drafts quarantine automatically.',
    outcome:
      'Large EdTech course builds run overnight on strict pass bars, moving human effort out of repetitive item triage and into tighter upstream verification.',
  },
];

export const FIELD_NOTES = [
  {
    id: 'note-judge',
    num: '01',
    title: 'The judge is the system',
    lead: 'Put editorial judgment into the verifier once, upstream. Stop renting human review at runtime.',
    body: [
      'A human review checkpoint in the middle of an AI content pipeline is another drifting grader with no per-call audit log. Two reviewers score the same borderline question differently, and you can never replay their judgment after a prompt changes.',
      'Fail-closed gates put the risk asymmetry on the right side: a false fail costs a few cents to regenerate, while a false pass ships a broken item straight to students.',
    ],
  },
  {
    id: 'note-fluency',
    num: '02',
    title: 'Fluency optimizes for sounding true',
    lead: 'Language models predict what is probable to be said next, which diverges from what is right.',
    body: [
      'Code has a compiler and a test suite. High-stakes educational prose—passages, test items, rationales, rubric feedback—has neither. A smooth rationale paired with an inverted lab chart or a rival second answer looks fine on a quick skim.',
      'Prompting one model harder rarely fixes this. Separate the generator from the critic, strip the answer key during blind solving, pass rendered images whenever an item cites a figure, and surface disagreement across models.',
    ],
  },
  {
    id: 'note-crutch',
    num: '03',
    title: 'Human QC trains you to build worse pipelines',
    lead: 'Every recurring defect caught by a human editor is an automated gate you failed to build.',
    body: [
      'Teams brag about how many flaws their review queue catches before launch. That celebrates the wrong layer. When length-cued keys, ungrounded quotes, or canned feedback keep reaching editors, the pipeline has learned to depend on manual cleanup.',
      'Treat every real human catch as a bug report against the gate: write the deterministic lint or single-criterion check so that failure class stops clearing the pipeline.',
    ],
  },
  {
    id: 'note-monoculture',
    num: '04',
    title: 'Pass every item, ship a monoculture',
    lead: 'Single-item checks cannot see an entire question bank collapsing onto one repeated template.',
    body: [
      'Every question in a bank can pass schema, factual, and rubric gates individually while the batch converges on the same stem frame. Empirical studies of LLM writing pools (Moon, Green & Kushlev; Anderson et al., 2024) show that model-generated pools add far less marginal diversity per new addition than human pools, even when single-item diversity is tuned up.',
      'Verification needs two altitudes: item-level correctness and bank-level coverage. Measuring pairwise overlap, opening-stem reuse, and cross-item span contradictions catches drift that single-item judges never see.',
    ],
  },
];
