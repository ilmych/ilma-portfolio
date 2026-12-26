/**
 * Synthetic EdTech assessment cases modeled on real QC failure classes,
 * application profiles with interface previews, and short working notes.
 */

export const SPECIMENS = [
  {
    id: 'case-01-contradiction',
    tabLabel: '1. Sibling conflict',
    subject: 'Reading & history item bank',
    runMode: 'Live in browser',
    headline: 'Two items quote the exact same passage sentence and key opposite answers.',
    whyItMatters:
      'Both questions pass every single-item check on their own. Put them in the same lesson and students hit a direct contradiction two questions apart.',
    layerCaught: 'Layer 0 · DET-07 cross-item lint',
    sourceTitle: 'Passage excerpt (synthetic)',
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
        name: 'Cross-item sibling check (DET-07)',
        status: 'fail',
        note: 'Exact quoted passage span (1.00 overlap) across RDG-HIS-14 (key A: tonnage tolls) and RDG-HIS-19 (key C: state bond levies).',
      },
      {
        layer: 'Action',
        name: 'Bank quarantine',
        status: 'fail',
        note: 'Blocked before publish at $0 LLM spend until the conflicting sibling is fixed.',
      },
    ],
  },

  {
    id: 'case-02-multimodal',
    tabLabel: '2. Chart mismatch',
    subject: 'AP science & data reading',
    runMode: 'Scripted replay',
    headline: 'A biology item clears text-only QC while the rendered chart goes the opposite way.',
    whyItMatters:
      'Generators routinely write clean rationales that misread plotted bars or flip the peak trial. Any text-only judge checks internal agreement and ships a broken visual item.',
    layerCaught: 'Layer 3 · Vision verifier',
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
        'Scripted replay of a text-only judge: the rendered SVG never entered the payload. Because the stem, keyed answer, and rationale agree with each other, the judge returned PASS.',
      findings: [
        { label: 'Key-to-rationale match', status: 'pass', detail: 'Keyed option A (14 -> 24 μmol/min, peak Trial 4) matches the authored rationale.' },
        { label: 'Option structure', status: 'pass', detail: 'Item meets schema, parallelism, and AP science wording rules.' },
        { label: 'Rendered figure check', status: 'warn', detail: 'Skipped: chart image bytes were never sent to the text-only judge.' },
      ],
    },
    multimodalVerdict: {
      status: 'fail',
      badge: 'FAIL · 2 VISUAL DEFECTS',
      summary:
        'Scripted replay of a multimodal judge reading the rendered SVG alongside the item: two factual contradictions block release.',
      findings: [
        { label: 'Trial 4 value mismatch', status: 'fail', detail: 'Figure draws Trial 4 at 11 μmol/min, contradicting keyed answer A and the rationale ("peak of 24 μmol/min in Trial 4").' },
        { label: 'Inverted trend', status: 'fail', detail: 'Rendered rate peaks at Trial 2 (22 μmol/min) and drops across Trial 3 (16) and Trial 4 (11), contradicting "increased steadily across all four trials."' },
        { label: 'Release action', status: 'fail', detail: 'Quarantine until the keyed answer, distractors, and rationale match the plotted bars.' },
      ],
    },
  },

  {
    id: 'case-03-blindsolve',
    tabLabel: '3. Blind solve',
    subject: 'Reading comprehension',
    runMode: 'Live L0 + scripted replay',
    headline: 'Every Layer 0 check passes, then two of three blind solvers pick D over keyed B.',
    whyItMatters:
      'Show a judge the answer key first and it will rationalize a bad key. Strip the key and have three model families solve the item blind to catch two-right-answers bugs.',
    layerCaught: 'Layer 1 · Cross-family blind solve',
    verdictLabel: 'FAIL · RIVAL KEY',
    sourceTitle: 'Passage excerpt (synthetic)',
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
        reasoning: 'Picks D: the passage explicitly states that cold-water upwelling currents accelerated kelp spore recruitment. Both B and D are directly supported.',
      },
      {
        solver: 'Blind Solver B (Family 2)',
        pick: 'D',
        matchesKey: false,
        reasoning: 'Picks D: the stem asks for "which factor" without narrowing to predation, so D is supported verbatim alongside B.',
      },
      {
        solver: 'Blind Solver C (Family 3)',
        pick: 'B',
        matchesKey: true,
        reasoning: 'Picks B as the first mechanism named, while noting that D is equally defensible from the same sentence.',
      },
    ],
    pipelineStages: [
      {
        layer: 'Layer 0',
        name: 'Deterministic checks (DET-01..09, live)',
        status: 'pass',
        note: 'Surface passes cleanly: valid schema, distinct options, balanced lengths, aligned rationale, distinct feedback.',
      },
      {
        layer: 'Layer 1',
        name: '3-family blind solve (scripted replay)',
        status: 'fail',
        note: 'Key agreement: 1/3 (two families picked rival option D). Fails single-defensible-answer bar.',
      },
      {
        layer: 'Action',
        name: 'Item quarantine',
        status: 'fail',
        note: 'Blocked before student release; routed for distractor rewrite so only one option holds.',
      },
    ],
  },

  {
    id: 'case-04-editable',
    tabLabel: '4. Live editor',
    subject: 'Editable draft item',
    runMode: 'Live in browser',
    whyItMatters:
      'Every check runs live in your browser on each edit: option-length cueing (U3/U4), ungrounded quotes, leaked placeholders, missing figures, key-vs-rationale drift, and canned feedback at $0.',
    layerCaught: 'Layer 0 · DET-01 to DET-09',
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
    tabLabel: '5. Bank drift',
    subject: 'Question-bank diversity',
    runMode: 'Live in browser',
    headline: 'All four biology items pass single-item QC live while the bank collapses onto one template.',
    whyItMatters:
      'Single-item checks cannot see the bank around the item. Swap one organelle noun inside the same stem skeleton and every question passes while the lesson turns repetitive.',
    layerCaught: 'Layer 3 · Pool diversity check',
    verdictLabel: 'FAIL · MONOCULTURE',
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
    label: 'Broken draft',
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
    label: 'Clean item',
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
    stack: 'Production · Node 22 · SQLite · Modular ESM · Docker',
    title: 'Timed exam & remediation runtime',
    appshot: {
      src: './assets/appshot-timed-exam.png?v=18',
      alt: 'Interface preview of the timed exam runtime showing a split reading passage and multiple-choice workspace, server timer, eliminated distractor, and bottom question navigation strip',
      caption: 'Interface preview (real app styles, synthetic sample text). Split stimulus/question workspace, server-clock header, choice eliminator, and question rail.',
    },
    summary:
      'Production EdTech web app for timed standardized exams, daily remediation loops, and gated practice tests. Built so flaky school Wi-Fi and wrong laptop clocks never corrupt progress or scored credit.',
    points: [
      'Server-owned module deadlines, queued answer saves that block submission until persisted, idle-session auto-close, and catch-up routing across enrollment changes.',
      'Transactional practice records paired with an idempotent telemetry outbox separating scored XP from timed duration.',
      'Unit and contract tests plus headless browser walks on synthetic test accounts before staging and production deploys.',
    ],
  },
  {
    id: 'app-hybrid-runtime',
    stack: 'Production · Node 22 · Built-in node:sqlite · Zero npm deps',
    title: 'Zero-dependency language & hybrid grading runtime',
    appshot: {
      src: './assets/appshot-hybrid-language.png?v=18',
      alt: 'Interface preview of the language craft web app showing a warm vellum workspace, highlighted comma-splice clause, revision editor, and Look back reference drawer',
      caption: 'Interface preview (real app styles, synthetic sample text). Warm vellum editor, highlighted target clause, and collapsible reference drawer.',
    },
    summary:
      'Grades 9-12 sentence-craft web app written with zero external npm dependencies. Curriculum authors drop structured JSON lesson packs into the repo, run a deterministic schema validator in seconds, and ship into a rule-first + LLM grading loop.',
    points: [
      'Pre-merge validator checks every unit, skill edge, interaction shape, and mastery form so curriculum updates stop waiting on engineering.',
      'Deterministic rules and known-error checks grade listed revisions at $0 with instant feedback. Unlisted phrasing escalates to the rubric LLM.',
    ],
    hasLiveHybridGrader: true,
  },
  {
    id: 'app-dual-graph',
    stack: 'Prototype · Python · Dual-graph engine · Golden-vector tests',
    title: 'Dual-graph adaptive reading prototype',
    appshot: {
      src: './assets/appshot-dual-graph.png?v=18',
      alt: 'Interface preview of the adaptive reading prototype showing a completed Lesson 2 card, a sequential module pathway with 2 of 5 read, a spaced look-back review pill, and a lime Lesson 3 Up next card with a Read button',
      caption: 'Interface preview (real app styles, synthetic sample text). Completed lesson card, sequential module path (2/5 read), spaced look-back pill, and next-lesson Read button.',
    },
    summary:
      'Grades 3-12 reading prototype built around one bet: comprehension depends on connected background knowledge. Every lesson maps to an explicit coordinate across a Domain Knowledge Graph and a 4-layer Comprehension-KC Graph.',
    points: [
      'A missed comprehension check traces back to either a missing background schema or a specific meaning-relationship layer, then dispatches a short pre-teach or repair unit.',
      'Four surfaces wired to one state model: Reader (deliver), Coach (diagnose and repair), Graph (curriculum state), and Studio (fail-closed generation plus external QC).',
      'Pinned with versioned schema snapshots, spaced-retrieval progression rules, and golden-vector regression tests.',
    ],
  },
];

export const FIELD_NOTES = [
  {
    id: 'note-human-qc',
    title: 'Human QC on AI pipelines just trains you to keep building bad pipelines',
    body: [
      'Most teams run the same playbook for AI content: generate, send to human review, publish. They treat that middle step like responsible engineering, when really you\'re paying a tax because the generation step is too loose.',
      'Every bug a reviewer catches is a check you never bothered to automate, so you end up leaning on the slowest, least consistent part of the whole setup. After human QC broke on me at scale once, I stopped trying to hire better reviewers and wrote automated checks. Catching errors by hand feels productive, until you realize you\'re fixing the same mistakes every week.',
    ],
  },
  {
    id: 'note-verifiability',
    title: 'Verifiability matters more than accuracy once a pipeline hits production',
    body: [
      'Most teams pick models off accuracy benchmarks, then get stuck when they try to run them at scale. Across the 18+ pipelines I\'ve built, the ones that scale all let you catch a bad output without a human reading every item.',
      'Math has a checkable answer, code runs or fails, a QC rubric passes or blocks. The pipelines that stall are the ones where wrong output still looks fluent and reasonable. If you can\'t tell when the model missed, you haven\'t finished designing the pipeline yet.',
    ],
  },
  {
    id: 'note-roll-your-own',
    title: '"Don\'t roll your own" aged badly once LLMs entered the stack',
    body: [
      'You shouldn\'t roll your own crypto because one subtle mistake breaks everything and you need deep specialists to spot it. Somehow that turned into a blanket rule against building your own tooling at all.',
      'For AI pipelines that reflex hurts you. I wrote my own QC logic, validation layers, and generation constraints because a generic library has no idea what my failure modes look like or where a course goes wrong. Grabbing an off-the-shelf package saves setup time up front, then costs you in fit later. When bad validation puts wrong material in front of a student, knowing your own failure modes matters more than saving a week.',
    ],
  },
  {
    id: 'note-monoculture',
    title: 'Your QC can pass every item and still ship a monoculture',
    body: [
      'A Georgetown team measured what each new essay adds to a pool of ideas. Humans kept widening it while GPT-4 added 2 to 8 times less, and the gap grew with the pool. They even pushed individual diversity above human level with parameter hacks and the pool still converged. Every essay looked fine on its own.',
      'I run about 1,700 generation tasks a night across 42 courses and every gate scores one item at a time: correctness, style, blueprint coverage. None of them can see the whole bank drifting toward sameness. The method is open (BERT embeddings and a bootstrap), so you could put a pool-level diversity gate on an item bank right now. As far as I can tell, nobody does yet.',
    ],
  },
];
