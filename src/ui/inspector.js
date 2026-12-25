import { SPECIMENS, SANDBOX_TEMPLATES } from '../data/specimens.js';
import { runDeterministicAudit, analyzePoolDiversity, VALID_KEYS } from '../engine/qc-engine.js';
import { clear, el, buildHighlightedText } from './dom.js';
import { renderEnzymeTrialChart } from './visual-diagrams.js';

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function verdictSummaryStamp(audit) {
  if (audit.verdict === 'pass') {
    return {
      cls: 'stamp-sage',
      text:
        audit.skippedCount > 0
          ? `PASS · ${audit.passedCount}/${audit.evaluatedCount} EVALUATED`
          : `PASS · ${audit.passedCount}/${audit.totalChecks} CHECKS`,
    };
  }
  return {
    cls: 'stamp-fail',
    text: `FAIL · ${audit.failedCount} DEFECT${audit.failedCount === 1 ? '' : 'S'} CAUGHT`,
  };
}

function renderOptionsList(item, { rivalKey = null, keyLabel = null } = {}) {
  const list = el('ul', { className: 'options-list' });
  const key = String(item?.correctKey || '').toUpperCase();
  for (const k of OPTION_KEYS) {
    const text = item?.options?.[k] || '';
    const isKey = k === key;
    const isRival = rivalKey && k === rivalKey;
    const rowCls = `option-row${isKey ? ' is-key' : ''}${isRival ? ' is-rival' : ''}`;

    list.appendChild(
      el(
        'li',
        { className: rowCls },
        el('span', { className: 'option-letter' }, k),
        el('span', { className: 'option-text' }, text),
        isKey
          ? el('span', { className: 'option-badge badge-key' }, keyLabel || `KEY ${k}`)
          : isRival
            ? el('span', { className: 'option-badge badge-rival' }, 'RIVAL PICK · 2/3')
            : null
      )
    );
  }
  return list;
}

function renderCheckList(audit, { compact = false } = {}) {
  const wrapper = el('div', { className: 'field-grid' });
  const stamp = verdictSummaryStamp(audit);

  wrapper.appendChild(
    el(
      'div',
      { className: 'diag-summary' },
      el('span', { className: `stamp ${stamp.cls}`, dataset: { testid: 'live-verdict-stamp' } }, stamp.text),
      el(
        'div',
        { className: 'diag-metrics' },
        el('span', {}, `${audit.elapsedMs} ms`),
        el('span', {}, '0 LLM tokens'),
        el('span', {}, '$0.00')
      )
    )
  );

  const statusRank = { fail: 0, skip: 1, pass: 2 };
  const ordered = [...audit.checks].sort((a, b) => statusRank[a.status] - statusRank[b.status]);

  const list = el('div', { className: 'check-list' });
  for (const check of ordered) {
    if (compact && check.status === 'pass' && check.id !== 'DET-01' && check.id !== 'DET-04' && check.id !== 'DET-07') {
      continue;
    }
    const pillCls =
      check.status === 'fail'
        ? 'check-pill-fail'
        : check.status === 'skip'
          ? 'check-pill-skip'
          : 'check-pill-pass';
    const pillText =
      check.status === 'fail'
        ? `${check.severity} · FAIL`
        : check.status === 'skip'
          ? 'NOT EVALUATED'
          : 'PASS';

    list.appendChild(
      el(
        'div',
        {
          className: `check-row ${check.status === 'fail' ? 'is-fail' : ''}`,
          dataset: { checkId: check.id, status: check.status },
        },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-id' }, check.id),
          el('span', { className: 'check-name' }, check.name),
          el('span', { className: `check-pill ${pillCls}` }, pillText)
        ),
        el('p', { className: 'check-detail' }, check.summary),
        check.evidence?.length
          ? el(
              'ul',
              { className: 'check-evidence' },
              check.evidence.map((ev) => el('li', {}, ev))
            )
          : null
      )
    );
  }
  wrapper.appendChild(list);
  return wrapper;
}

function renderPipelineStages(stages) {
  const list = el('div', { className: 'check-list' });
  for (const st of stages) {
    const pillCls =
      st.status === 'fail'
        ? 'check-pill-fail'
        : st.status === 'warn'
          ? 'check-pill-warn'
          : 'check-pill-pass';
    list.appendChild(
      el(
        'div',
        { className: `check-row ${st.status === 'fail' ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-id' }, st.layer),
          el('span', { className: 'check-name' }, st.name),
          el('span', { className: `check-pill ${pillCls}` }, st.status.toUpperCase())
        ),
        el('p', { className: 'check-detail' }, st.note)
      )
    );
  }
  return list;
}

function renderBanner(specimen, { headlineNode = null, stampNode = null } = {}) {
  const isReplay = /scripted/i.test(specimen.runMode || '');
  return el(
    'div',
    { className: 'specimen-banner' },
    el(
      'div',
      { className: 'specimen-banner-copy' },
      el(
        'div',
        { className: 'specimen-meta-line' },
        el('span', { className: 'mono-label' }, `${specimen.code} · ${specimen.subject}`),
        specimen.runMode
          ? el('span', { className: `mode-tag ${isReplay ? 'mode-tag-replay' : 'mode-tag-live'}` }, specimen.runMode)
          : null,
        el('span', { className: 'mono-meta' }, specimen.layerCaught)
      ),
      headlineNode || el('h3', { className: 'specimen-headline' }, specimen.headline),
      el('p', { className: 'specimen-why' }, specimen.whyItMatters)
    ),
    stampNode || el('span', { className: 'stamp stamp-fail' }, specimen.verdictLabel || 'FAIL')
  );
}

/**
 * Mount the EdTech Assessment Verifier Lab with accessible tablist navigation.
 */
export function mountInspector(tabsRoot, stageRoot) {
  const state = {
    activeTab: SPECIMENS[0].id,
    multimodalMode: false,
    editableDraft: deepClone(SPECIMENS.find((s) => s.id === 'case-04-editable').item),
    sandboxItem: deepClone(SANDBOX_TEMPLATES.broken.item),
    sandboxStatusMsg: '',
  };

  const tabs = [
    ...SPECIMENS.map((s) => ({
      id: s.id,
      code: s.code,
      title: s.shortTitle,
      isSandbox: false,
    })),
    {
      id: 'sandbox',
      code: 'SANDBOX',
      title: 'Test your own item',
      isSandbox: true,
    },
  ];

  const tabButtons = new Map();

  function selectTab(tabId, { moveFocus = false } = {}) {
    state.activeTab = tabId;
    for (const [id, btn] of tabButtons.entries()) {
      const selected = id === tabId;
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    }
    stageRoot.setAttribute('aria-labelledby', `tab-${tabId}`);
    if (moveFocus) {
      tabButtons.get(tabId)?.focus();
    }
    renderStage();
  }

  clear(tabsRoot);
  tabs.forEach((t, idx) => {
    const selected = state.activeTab === t.id;
    const btn = el(
      'button',
      {
        type: 'button',
        role: 'tab',
        id: `tab-${t.id}`,
        className: `tab-btn ${t.isSandbox ? 'tab-sandbox' : ''}`,
        'aria-selected': String(selected),
        'aria-controls': 'inspector-stage',
        tabindex: selected ? '0' : '-1',
        onClick: () => selectTab(t.id),
        onKeydown: (e) => {
          let nextIdx = null;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabs.length - 1;
          if (nextIdx !== null) {
            e.preventDefault();
            selectTab(tabs[nextIdx].id, { moveFocus: true });
          }
        },
      },
      el('span', { className: 'tab-code' }, t.code),
      el('span', { className: 'tab-title' }, t.title)
    );
    tabButtons.set(t.id, btn);
    tabsRoot.appendChild(btn);
  });
  stageRoot.setAttribute('aria-labelledby', `tab-${state.activeTab}`);

  function renderCase01(specimen) {
    const audit = runDeterministicAudit(specimen.item);
    const sib = specimen.item.siblings[0];
    // Run BOTH sibling items live in isolation so the single-item pass badges are computed, never hard-coded.
    const primaryAlone = runDeterministicAudit({ ...specimen.item, siblings: [] });
    const siblingAlone = runDeterministicAudit(sib);
    const bothPassAlone = primaryAlone.verdict === 'pass' && siblingAlone.verdict === 'pass';
    const stamp = verdictSummaryStamp(audit);

    const liveStages = [
      {
        layer: 'Layer 0',
        name: 'Single-item schema, cueing & citation checks (run live on both items)',
        status: bothPassAlone ? 'pass' : 'fail',
        note: bothPassAlone
          ? `${specimen.item.id} passes ${primaryAlone.passedCount}/${primaryAlone.evaluatedCount} and ${sib.id} passes ${siblingAlone.passedCount}/${siblingAlone.evaluatedCount} evaluated checks in isolation with verified quotes.`
          : 'One or more items failed single-item verification.',
      },
      ...specimen.pipelineStages,
    ];

    const left = el(
      'div',
      { className: 'specimen-left' },
      el(
        'div',
        { className: 'artifact-box' },
        el(
          'div',
          { className: 'artifact-title' },
          el('span', { className: 'mono-label' }, specimen.sourceTitle),
          el('span', { className: 'mono-meta' }, 'SHARED QUOTED SENTENCE')
        ),
        el('p', { className: 'source-excerpt-text' }, buildHighlightedText(specimen.sourceExcerpt, specimen.highlightedSpan))
      ),
      el(
        'div',
        { className: 'record-card is-primary-record' },
        el(
          'div',
          { className: 'record-card-head' },
          el('span', { className: 'mono-label' }, `PASSAGE ITEM A · ${specimen.item.id}`),
          el(
            'div',
            { className: 'record-badges' },
            el(
              'span',
              { className: `check-pill ${primaryAlone.verdict === 'pass' ? 'check-pill-pass' : 'check-pill-fail'}` },
              `SOLO ${primaryAlone.passedCount}/${primaryAlone.evaluatedCount}`
            ),
            el('span', { className: 'decision-chip chip-sage' }, `KEY ${specimen.item.correctKey}`)
          )
        ),
        el('p', { className: 'record-prompt' }, specimen.item.stem),
        renderOptionsList(specimen.item),
        el('p', { className: 'item-rationale-inline' }, buildHighlightedText(specimen.item.rationale, specimen.highlightedSpan))
      ),
      el(
        'div',
        { className: 'record-card is-conflict-record' },
        el(
          'div',
          { className: 'record-card-head' },
          el('span', { className: 'mono-label', style: 'color: var(--vermilion-dark)' }, `SIBLING ITEM B · ${sib.id}`),
          el(
            'div',
            { className: 'record-badges' },
            el(
              'span',
              { className: `check-pill ${siblingAlone.verdict === 'pass' ? 'check-pill-pass' : 'check-pill-fail'}` },
              `SOLO ${siblingAlone.passedCount}/${siblingAlone.evaluatedCount}`
            ),
            el('span', { className: 'decision-chip chip-fail' }, `KEY ${sib.correctKey}`)
          )
        ),
        el('p', { className: 'record-prompt' }, sib.stem),
        renderOptionsList(sib),
        el('p', { className: 'item-rationale-inline' }, buildHighlightedText(sib.rationale, specimen.highlightedSpan))
      )
    );

    const right = el(
      'div',
      { className: 'specimen-right' },
      el('span', { className: 'mono-label' }, 'LIVE LAYER 0 DETERMINISTIC AUDIT'),
      renderCheckList(audit, { compact: true }),
      el('span', { className: 'mono-label', style: 'margin-top:0.4rem' }, 'PIPELINE EXECUTION TRACE'),
      renderPipelineStages(liveStages)
    );

    return el(
      'div',
      {},
      renderBanner(specimen, { stampNode: el('span', { className: `stamp ${stamp.cls}` }, 'FAIL · DET-07 COLLISION') }),
      el('div', { className: 'specimen-body' }, left, right)
    );
  }

  function renderCase02(specimen) {
    const bannerStamp = el('span', { className: 'stamp' }, '');
    const svgWrap = el('div', { className: 'svg-stage' });
    const rightMount = el('div', { className: 'specimen-right' });

    const textOnlyBtn = el(
      'button',
      {
        type: 'button',
        className: 'mode-btn',
        dataset: { testid: 'mode-text-only' },
        onClick: () => {
          state.multimodalMode = false;
          syncModeUI();
        },
      },
      'Text-Only Judge'
    );

    const multimodalBtn = el(
      'button',
      {
        type: 'button',
        className: 'mode-btn mode-mm',
        dataset: { testid: 'mode-multimodal' },
        onClick: () => {
          state.multimodalMode = true;
          syncModeUI();
        },
      },
      'Multimodal Verifier'
    );

    const compareRows = [
      { trial: 'T1', claimed: '14', chart: '14', mismatch: false },
      { trial: 'T2', claimed: 'rising', chart: '22', mismatch: false },
      { trial: 'T3', claimed: 'rising', chart: '16', mismatch: true },
      { trial: 'T4', claimed: '24', chart: '11', mismatch: true },
    ];

    function buildCompareTable(mm) {
      const table = el(
        'table',
        { className: 'chart-compare-table' },
        el(
          'thead',
          {},
          el('tr', {}, el('th', {}, 'Trial'), el('th', {}, 'Claimed'), el('th', {}, 'Chart'))
        ),
        el(
          'tbody',
          {},
          compareRows.map((row) =>
            el(
              'tr',
              { className: mm && row.mismatch ? 'is-mismatch-row' : '' },
              el('td', { className: 'mono-val' }, row.trial),
              el('td', {}, row.claimed),
              el('td', { className: mm && row.mismatch ? 'is-mismatch-val' : '' }, row.chart)
            )
          )
        )
      );

      return el(
        'div',
        { className: `chart-compare-panel ${mm ? 'is-mm-fail' : ''}` },
        el('span', { className: 'mono-label' }, 'CLAIMED VS. RENDERED'),
        table,
        el(
          'div',
          { className: 'chart-compare-foot' },
          el('strong', {}, mm ? 'T4 delta: −13 μmol/min' : 'Peak: T2 (22)'),
          el('span', {}, mm ? 'T2→T4 declining' : 'T4 drawn: 11')
        )
      );
    }

    function syncModeUI() {
      const mm = state.multimodalMode;
      const verdict = mm ? specimen.multimodalVerdict : specimen.textOnlyVerdict;
      const stampCls = mm ? 'stamp-fail' : 'stamp-brass';

      textOnlyBtn.setAttribute('aria-pressed', String(!mm));
      multimodalBtn.setAttribute('aria-pressed', String(mm));

      bannerStamp.className = `stamp ${stampCls}`;
      bannerStamp.textContent = verdict.badge;

      clear(svgWrap);
      svgWrap.className = `svg-stage ${mm ? 'is-mm-border' : ''}`;
      svgWrap.appendChild(
        el(
          'div',
          { className: 'figure-bar' },
          el(
            'span',
            { className: 'mono-label', dataset: { testid: 'chart-caption' } },
            'ENZYME CATALYSIS RATE (',
            el('span', { className: 'unit-keep' }, 'μmol/min'),
            ') · FIG-SCI-07.SVG'
          ),
          el(
            'span',
            { className: `mode-tag ${mm ? 'mode-tag-fail' : 'mode-tag-replay'}`, dataset: { testid: 'chart-mode-badge' } },
            mm ? 'VISION AUDIT: 2 DEFECTS' : 'TEXT-ONLY JUDGE: IMAGE UNSEEN'
          )
        )
      );

      svgWrap.appendChild(
        el(
          'div',
          { className: 'case02-figure-grid' },
          el('div', { className: 'case02-svg-box' }, renderEnzymeTrialChart(mm)),
          buildCompareTable(mm)
        )
      );

      svgWrap.appendChild(
        el(
          'div',
          { className: `figure-foot-banner ${mm ? 'is-fail-banner' : ''}` },
          mm
            ? 'DEFECTS: T4 DRAWN 11 (NOT 24) · T2→T4 TREND DECLINES'
            : 'Rendered bars: T1 14 · T2 22 (peak) · T3 16 · T4 11 (μmol/min)'
        )
      );

      clear(rightMount);
      const findingsList = el('div', { className: 'check-list' });
      for (const f of verdict.findings) {
        const pillCls =
          f.status === 'fail' ? 'check-pill-fail' : f.status === 'warn' ? 'check-pill-warn' : 'check-pill-pass';
        findingsList.appendChild(
          el(
            'div',
            { className: `check-row ${f.status === 'fail' ? 'is-fail' : ''}` },
            el(
              'div',
              { className: 'check-row-head' },
              el('span', { className: 'check-name' }, f.label),
              el('span', { className: `check-pill ${pillCls}` }, f.status.toUpperCase())
            ),
            el('p', { className: 'check-detail' }, f.detail)
          )
        );
      }

      rightMount.appendChild(
        el('span', { className: 'mono-label' }, mm ? 'SCRIPTED REPLAY · MULTIMODAL VERIFIER' : 'SCRIPTED REPLAY · TEXT-ONLY JUDGE')
      );
      rightMount.appendChild(
        el(
          'div',
          { className: 'diag-summary' },
          el('span', { className: `stamp ${stampCls}`, dataset: { testid: 'mm-verdict-stamp' } }, verdict.badge),
          el('span', { className: 'mono-meta' }, mm ? 'Payload: item JSON + rendered SVG' : 'Payload: item JSON + text only')
        )
      );
      rightMount.appendChild(el('p', { className: 'specimen-why' }, verdict.summary));
      rightMount.appendChild(findingsList);
      rightMount.appendChild(
        el(
          'div',
          { className: 'rationale-box' },
          el('strong', {}, 'Operational takeaway: '),
          mm
            ? 'Passing the rendered SVG catches the −13 μmol/min Trial 4 error and inverted denaturation trend immediately, quarantining a broken science item before course publish.'
            : 'Switch to "Multimodal Verifier" to see what happens when the verifier actually inspects the rendered figure.'
        )
      );
    }

    const card = specimen.assessmentCard;
    const left = el(
      'div',
      { className: 'specimen-left' },
      el(
        'div',
        { className: 'editor-toolbar' },
        el('span', { className: 'mono-label' }, 'LAB FIGURE (TOGGLE JUDGE MODALITY)'),
        el('div', { className: 'mode-switch', role: 'group', 'aria-label': 'Judge modality mode' }, textOnlyBtn, multimodalBtn)
      ),
      svgWrap,
      el(
        'div',
        { className: 'record-card' },
        el(
          'div',
          { className: 'record-card-head' },
          el('span', { className: 'mono-label' }, `CANDIDATE ITEM · ${card.id}`),
          el('span', { className: 'decision-chip chip-brass' }, 'KEYED ANSWER A')
        ),
        el('p', { className: 'record-prompt' }, card.stem),
        el('p', { className: 'record-response', style: 'margin-bottom:0.65rem' }, card.keyedAnswer),
        el(
          'div',
          { className: 'kv-grid' },
          card.claimedFields.map((f) =>
            el(
              'div',
              { className: 'kv-cell' },
              el('span', { className: 'mono-meta' }, f.key),
              el('strong', { className: 'mono-val' }, f.value)
            )
          )
        ),
        el('p', { className: 'item-rationale-inline' }, card.rationaleText)
      )
    );

    syncModeUI();
    return el(
      'div',
      {},
      renderBanner(specimen, { stampNode: bannerStamp }),
      el('div', { className: 'specimen-body' }, left, rightMount)
    );
  }

  function renderCase03(specimen) {
    const detAudit = runDeterministicAudit(specimen.item);
    const left = el(
      'div',
      { className: 'specimen-left' },
      el(
        'div',
        { className: 'artifact-box' },
        el('div', { className: 'artifact-title' }, el('span', { className: 'mono-label' }, specimen.sourceTitle)),
        el('p', { className: 'source-excerpt-text' }, specimen.sourceExcerpt)
      ),
      el(
        'div',
        { className: 'record-card is-conflict-record' },
        el(
          'div',
          { className: 'record-card-head' },
          el('span', { className: 'mono-label' }, `CANDIDATE READING ITEM · ${specimen.item.id}`),
          el('span', { className: 'decision-chip chip-fail' }, `KEYED: ${specimen.item.correctKey}`)
        ),
        el('p', { className: 'record-prompt' }, specimen.item.stem),
        renderOptionsList(specimen.item, { rivalKey: 'D', keyLabel: `KEYED ${specimen.item.correctKey}` }),
        el('p', { className: 'item-rationale-inline' }, `Authored rationale: ${specimen.item.rationale}`)
      ),
      el(
        'div',
        { className: 'artifact-box' },
        el('div', { className: 'artifact-title' }, el('span', { className: 'mono-label' }, 'BLIND-SOLVE PROTOCOL (WHAT WAS STRIPPED)')),
        el(
          'div',
          { className: 'kv-grid' },
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Hidden from panel'),
            el('strong', { className: 'mono-val' }, 'answer key + rationale')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Sent to 3 families'),
            el('strong', { className: 'mono-val' }, 'Passage + stem + A–D')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Agreement bar'),
            el('strong', { className: 'mono-val' }, '≥ 2/3 match keyed B')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Observed split'),
            el('strong', { className: 'mono-val', style: 'color:var(--vermilion-dark)' }, '1/3 B · 2/3 D')
          )
        )
      )
    );

    const solversList = el('div', { className: 'auditor-list' });
    for (const s of specimen.blindSolvers) {
      solversList.appendChild(
        el(
          'div',
          { className: `auditor-card ${s.matchesKey ? 'is-match' : 'is-mismatch'}` },
          el(
            'div',
            { className: 'auditor-head' },
            el('strong', { style: 'font-size:0.86rem' }, s.solver),
            el(
              'span',
              { className: `check-pill ${s.matchesKey ? 'check-pill-pass' : 'check-pill-fail'}` },
              `PICKED ${s.pick}`
            )
          ),
          el('p', {}, s.reasoning)
        )
      );
    }

    const right = el(
      'div',
      { className: 'specimen-right' },
      el('span', { className: 'mono-label' }, 'LAYER 0 LIVE CHECK (SURFACE LOOKS CLEAN)'),
      el(
        'div',
        { className: 'diag-summary' },
        el(
          'span',
          { className: `stamp ${detAudit.verdict === 'pass' ? 'stamp-sage' : 'stamp-fail'}` },
          detAudit.verdict === 'pass'
            ? `LAYER 0 PASS · ${detAudit.passedCount}/${detAudit.evaluatedCount} EVALUATED`
            : `LAYER 0 FAIL · ${detAudit.failedCount} DEFECTS`
        ),
        el('span', { className: 'mono-meta' }, `${detAudit.elapsedMs} ms · $0.00`)
      ),
      el('span', { className: 'mono-label', style: 'margin-top:0.25rem' }, 'LAYER 1 · SCRIPTED 3-MODEL BLIND SOLVE (KEY STRIPPED)'),
      solversList,
      el('span', { className: 'mono-label', style: 'margin-top:0.25rem' }, 'GATE VERDICT'),
      renderPipelineStages(specimen.pipelineStages)
    );

    return el('div', {}, renderBanner(specimen), el('div', { className: 'specimen-body' }, left, right));
  }

  function renderFeedbackFields(mount, targetObj, idPrefix, onChange) {
    clear(mount);
    const key = String(targetObj.correctKey || '').toUpperCase();
    const distractorKeys = OPTION_KEYS.filter((k) => k !== key);
    if (!targetObj.feedback || typeof targetObj.feedback !== 'object') {
      targetObj.feedback = {};
    }
    const grid = el('div', { className: 'feedback-grid-3' });
    for (const k of distractorKeys) {
      grid.appendChild(
        el(
          'div',
          {},
          el('label', { className: 'field-label', for: `${idPrefix}-fb-${k}` }, `Option ${k} feedback (DET-09)`),
          el('textarea', {
            className: 'input-area-sm',
            id: `${idPrefix}-fb-${k}`,
            rows: '2',
            placeholder: `Learner feedback when student picks ${k}`,
            value: targetObj.feedback[k] || '',
            onInput: (e) => {
              targetObj.feedback[k] = e.target.value;
              onChange();
            },
          })
        )
      );
    }
    mount.appendChild(grid);
  }

  function renderEditableWorkbench(specimen) {
    const rightMount = el('div', { className: 'specimen-right' });
    const feedbackMount = el('div', {});
    const bannerStamp = el('span', { className: 'stamp stamp-fail' }, '');
    const headlineNode = el('h3', { className: 'specimen-headline' }, '');

    function refreshAuditOnly() {
      const audit = runDeterministicAudit(state.editableDraft);
      clear(rightMount);
      rightMount.appendChild(el('span', { className: 'mono-label' }, 'LIVE DETERMINISTIC ENGINE (UPDATES ON EVERY KEYSTROKE)'));
      rightMount.appendChild(renderCheckList(audit));

      const stamp = verdictSummaryStamp(audit);
      bannerStamp.className = `stamp ${stamp.cls}`;
      bannerStamp.textContent = stamp.text;

      headlineNode.textContent =
        audit.failedCount > 0
          ? `${audit.failedCount} assessment defect${audit.failedCount === 1 ? '' : 's'} caught live — edit any field or apply the fix to watch each gate flip.`
          : audit.skippedCount > 0
            ? `All ${audit.evaluatedCount} evaluated checks pass (${audit.skippedCount} not evaluated) — reset the broken item to inspect the original defects.`
            : `All ${audit.evaluatedCount} evaluated checks pass — reset the broken item to inspect the original defects.`;
    }

    const form = el('div', { className: 'field-grid' });
    form.appendChild(
      el(
        'div',
        { className: 'editor-toolbar' },
        el('span', { className: 'mono-label' }, `LIVE ASSESSMENT ITEM · ${state.editableDraft.id}`),
        el(
          'div',
          { className: 'editor-actions' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-sage btn-sm',
              dataset: { testid: 'btn-autofix' },
              onClick: () => {
                state.editableDraft = deepClone(specimen.fixedItem);
                renderStage();
                stageRoot.querySelector('[data-testid="btn-autofix"]')?.focus();
              },
            },
            'Apply 1-click fix'
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-ghost btn-sm',
              dataset: { testid: 'btn-reset-broken' },
              onClick: () => {
                state.editableDraft = deepClone(specimen.item);
                renderStage();
                stageRoot.querySelector('[data-testid="btn-reset-broken"]')?.focus();
              },
            },
            'Reset broken item'
          )
        )
      )
    );

    const keySelect = el(
      'select',
      {
        className: 'input-select',
        id: 'edit-key',
        onChange: (e) => {
          state.editableDraft.correctKey = e.target.value;
          renderFeedbackFields(feedbackMount, state.editableDraft, 'edit', refreshAuditOnly);
          refreshAuditOnly();
        },
      },
      [...VALID_KEYS].map((k) => el('option', { value: k }, `Choice ${k}`))
    );
    keySelect.value = state.editableDraft.correctKey;

    const visualCheck = el('input', {
      type: 'checkbox',
      id: 'edit-has-visual',
      checked: Boolean(state.editableDraft.hasVisualAsset),
      onChange: (e) => {
        state.editableDraft.hasVisualAsset = e.target.checked;
        refreshAuditOnly();
      },
    });

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'edit-stem' }, 'Question stem'),
        el('textarea', {
          className: 'input-area',
          id: 'edit-stem',
          value: state.editableDraft.stem,
          onInput: (e) => {
            state.editableDraft.stem = e.target.value;
            refreshAuditOnly();
          },
        })
      )
    );

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'edit-passage' }, 'Attached passage / stimulus excerpt (verifies DET-04 quotes)'),
        el('textarea', {
          className: 'input-area',
          id: 'edit-passage',
          placeholder: 'Passage excerpt verifies DET-04 quotes; graph/figure references require the visual toggle below.',
          value: state.editableDraft.passage,
          onInput: (e) => {
            state.editableDraft.passage = e.target.value;
            refreshAuditOnly();
          },
        })
      )
    );

    form.appendChild(
      el(
        'label',
        { className: 'toggle-card', for: 'edit-has-visual' },
        visualCheck,
        el(
          'span',
          { className: 'toggle-copy' },
          el('strong', {}, 'Rendered figure / graph asset attached (DET-06)'),
          el('small', {}, 'Required whenever a stem references a graph, diagram, or figure; passage text alone cannot satisfy visual verification.')
        )
      )
    );

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'edit-key' }, 'Keyed answer (DET-01 / DET-03 / DET-08)'),
        keySelect
      )
    );

    const optGrid = el('div', { className: 'field-row-2' });
    for (const k of OPTION_KEYS) {
      optGrid.appendChild(
        el(
          'div',
          {},
          el('label', { className: 'field-label', for: `edit-opt-${k}` }, `Option ${k}`),
          el('textarea', {
            className: 'input-area-sm',
            id: `edit-opt-${k}`,
            rows: '2',
            value: state.editableDraft.options[k] || '',
            onInput: (e) => {
              state.editableDraft.options[k] = e.target.value;
              refreshAuditOnly();
            },
          })
        )
      );
    }
    form.appendChild(optGrid);

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'edit-rationale' }, 'Answer rationale (DET-04 / DET-05 / DET-08)'),
        el('textarea', {
          className: 'input-area',
          id: 'edit-rationale',
          value: state.editableDraft.rationale,
          onInput: (e) => {
            state.editableDraft.rationale = e.target.value;
            refreshAuditOnly();
          },
        })
      )
    );

    renderFeedbackFields(feedbackMount, state.editableDraft, 'edit', refreshAuditOnly);
    form.appendChild(feedbackMount);

    form.appendChild(
      el(
        'div',
        { className: 'rationale-box' },
        el('strong', {}, 'Try fixing each gate live: '),
        'Balance Option B length (DET-03), attach passage text for the quote (DET-04), remove [INSERT CCSS STANDARD] (DET-05), tick the visual asset box (DET-06), align "Choice C" to B (DET-08), and replace the canned feedback on A & D (DET-09).'
      )
    );

    refreshAuditOnly();
    return el(
      'div',
      {},
      renderBanner(specimen, { headlineNode, stampNode: bannerStamp }),
      el('div', { className: 'specimen-body' }, el('div', { className: 'specimen-left' }, form), rightMount)
    );
  }

  function renderCase05(specimen) {
    const itemAudits = specimen.poolItems.map((item) => ({
      item,
      audit: runDeterministicAudit(item),
    }));
    const pool = analyzePoolDiversity(specimen.poolItems);
    const allPass = itemAudits.every(({ audit }) => audit.verdict === 'pass');

    const left = el(
      'div',
      { className: 'specimen-left' },
      el(
        'span',
        { className: 'mono-label' },
        `${itemAudits.filter(({ audit }) => audit.verdict === 'pass').length}/${itemAudits.length} BANK ITEMS PASS LIVE SINGLE-ITEM QC`
      ),
      el(
        'div',
        { className: 'pool-items-list' },
        itemAudits.map(({ item, audit }) =>
          el(
            'div',
            { className: 'pool-item-card' },
            el(
              'div',
              { className: 'pool-item-top' },
              el('strong', { className: 'mono-val' }, item.id),
              el(
                'span',
                { className: `check-pill ${audit.verdict === 'pass' ? 'check-pill-pass' : 'check-pill-fail'}` },
                `${audit.verdict.toUpperCase()} (${audit.passedCount}/${audit.evaluatedCount})`
              )
            ),
            el('p', {}, item.stem)
          )
        )
      )
    );

    const table = el('table', { className: 'matrix-table' });
    const theadRow = el('tr', {}, el('th', {}, 'Item'));
    for (const item of specimen.poolItems) {
      theadRow.appendChild(el('th', {}, item.id.replace(/^[A-Z]+-/, '#')));
    }
    table.appendChild(el('thead', {}, theadRow));

    const tbody = el('tbody', {});
    specimen.poolItems.forEach((rowItem, i) => {
      const tr = el('tr', {}, el('th', {}, rowItem.id.replace(/^[A-Z]+-/, '#')));
      pool.matrix[i].forEach((val, j) => {
        const cls = i === j ? 'matrix-cell-diag' : val >= 0.32 ? 'matrix-cell-high' : '';
        tr.appendChild(el('td', { className: cls }, i === j ? '—' : val.toFixed(2)));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const right = el(
      'div',
      { className: 'specimen-right' },
      el('span', { className: 'mono-label' }, 'LIVE POOL DIVERSITY AUDIT'),
      el(
        'div',
        { className: 'diag-summary' },
        el(
          'span',
          { className: `stamp ${pool.verdict === 'fail' ? 'stamp-fail' : 'stamp-sage'}` },
          pool.verdict === 'fail' ? 'FAIL · POOL MONOCULTURE' : 'PASS · DIVERSE POOL'
        ),
        el(
          'div',
          { className: 'diag-metrics' },
          el('span', {}, `Mean overlap: ${pool.meanPairwise.toFixed(2)}`),
          el('span', {}, `Opening reuse: ${pool.maxOpeningReusePct}%`),
          el('span', {}, `Unique 6-word openings: ${pool.uniqueOpenings}/${pool.itemCount}`)
        )
      ),
      el('span', { className: 'mono-label' }, 'PAIRWISE BIGRAM SIMILARITY (LEARNER-FACING TEXT, FLAGGED AT ≥ 0.32)'),
      table,
      el(
        'div',
        { className: 'rationale-box' },
        el('strong', {}, 'Diagnosis: '),
        allPass
          ? `Every question above passes all ${itemAudits[0].audit.evaluatedCount} evaluated single-item checks. Computed strictly from learner-facing stems and options, the generator reused one 6-word opening across all ${pool.itemCount} items (${pool.meanPairwise.toFixed(2)} mean overlap; ${pool.maxOpeningReusePct}% opening reuse; threshold ≥ 0.32)—quarantined for bank diversification.`
          : 'Pool diversity check flagged stem-template convergence across items.'
      )
    );

    return el('div', {}, renderBanner(specimen), el('div', { className: 'specimen-body' }, left, right));
  }

  function renderSandbox() {
    const rightMount = el('div', { className: 'specimen-right' });
    const sbFeedbackMount = el('div', {});
    const bannerStamp = el('span', { className: 'stamp stamp-brass' }, '');
    const statusLine = el('span', { className: 'mono-meta', role: 'status', 'aria-live': 'polite' }, state.sandboxStatusMsg);

    function clearStatus() {
      if (state.sandboxStatusMsg) {
        state.sandboxStatusMsg = '';
        statusLine.textContent = '';
      }
    }

    function refreshSandboxAudit() {
      const audit = runDeterministicAudit(state.sandboxItem);
      clear(rightMount);

      const copyBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          dataset: { testid: 'btn-copy-receipt' },
          onClick: async () => {
            const payload = JSON.stringify({ item: state.sandboxItem, audit }, null, 2);
            try {
              await navigator.clipboard.writeText(payload);
              state.sandboxStatusMsg = 'JSON receipt copied to clipboard.';
              statusLine.textContent = state.sandboxStatusMsg;
            } catch {
              state.sandboxStatusMsg = 'Clipboard blocked — use Download JSON.';
              statusLine.textContent = state.sandboxStatusMsg;
            }
          },
        },
        'Copy JSON receipt'
      );

      const dlBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          onClick: () => {
            const payload = JSON.stringify({ item: state.sandboxItem, audit }, null, 2);
            const blob = new Blob([payload], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = el('a', { href: url, download: `${state.sandboxItem.id || 'item'}-qc-receipt.json` });
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            state.sandboxStatusMsg = 'Downloaded JSON receipt.';
            statusLine.textContent = state.sandboxStatusMsg;
          },
        },
        'Download JSON'
      );

      rightMount.appendChild(
        el(
          'div',
          { className: 'editor-toolbar' },
          el('span', { className: 'mono-label' }, 'LIVE 9-CHECK DETERMINISTIC RECEIPT'),
          el('div', { className: 'editor-actions' }, copyBtn, dlBtn)
        )
      );
      rightMount.appendChild(statusLine);
      rightMount.appendChild(renderCheckList(audit));

      const stamp = verdictSummaryStamp(audit);
      bannerStamp.className = `stamp ${stamp.cls}`;
      bannerStamp.textContent = stamp.text;
    }

    const banner = el(
      'div',
      { className: 'specimen-banner' },
      el(
        'div',
        { className: 'specimen-banner-copy' },
        el(
          'div',
          { className: 'specimen-meta-line' },
          el('span', { className: 'mono-label' }, 'SANDBOX · DET-01..09'),
          el('span', { className: 'mode-tag mode-tag-live' }, 'Live in-browser engine')
        ),
        el('h3', { className: 'specimen-headline' }, 'Paste or edit any multiple-choice assessment item.'),
        el(
          'p',
          { className: 'specimen-why' },
          'Runs all 9 deterministic EdTech item checks locally in your browser (schema, duplicate options, U3/U4 length cueing, grounded quotes, placeholders, visual/passage attachment, sibling contradictions, rationale alignment, and distractor feedback)—nothing leaves the page.'
        )
      ),
      bannerStamp
    );

    const form = el('div', { className: 'field-grid' });
    const presetBar = el(
      'div',
      { className: 'editor-actions' },
      Object.entries(SANDBOX_TEMPLATES).map(([key, tpl]) => {
        const count = runDeterministicAudit(tpl.item).failedCount;
        const suffix = count === 0 ? '0 defects' : `${count} defect${count === 1 ? '' : 's'}`;
        return el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            dataset: { testid: `preset-${key}` },
            onClick: () => {
              state.sandboxItem = deepClone(tpl.item);
              state.sandboxStatusMsg = `Loaded preset: ${tpl.label} (${suffix})`;
              renderStage();
              stageRoot.querySelector(`[data-testid="preset-${key}"]`)?.focus();
            },
          },
          `${tpl.label} (${suffix})`
        );
      })
    );
    form.appendChild(presetBar);

    const keySel = el(
      'select',
      {
        className: 'input-select',
        id: 'sb-key',
        onChange: (e) => {
          state.sandboxItem.correctKey = e.target.value;
          clearStatus();
          renderFeedbackFields(sbFeedbackMount, state.sandboxItem, 'sb', () => {
            clearStatus();
            refreshSandboxAudit();
          });
          refreshSandboxAudit();
        },
      },
      [...VALID_KEYS].map((k) => el('option', { value: k }, `Choice ${k}`))
    );
    keySel.value = state.sandboxItem.correctKey;

    const sbVisualCheck = el('input', {
      type: 'checkbox',
      id: 'sb-has-visual',
      checked: Boolean(state.sandboxItem.hasVisualAsset),
      onChange: (e) => {
        state.sandboxItem.hasVisualAsset = e.target.checked;
        clearStatus();
        refreshSandboxAudit();
      },
    });

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'sb-stem' }, 'Question stem'),
        el('textarea', {
          className: 'input-area',
          id: 'sb-stem',
          value: state.sandboxItem.stem,
          onInput: (e) => {
            state.sandboxItem.stem = e.target.value;
            clearStatus();
            refreshSandboxAudit();
          },
        })
      )
    );

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'sb-passage' }, 'Attached passage / source excerpt'),
        el('textarea', {
          className: 'input-area',
          id: 'sb-passage',
          placeholder: 'Optional passage or source excerpt (verifies DET-04 quotes and passage references)',
          value: state.sandboxItem.passage || '',
          onInput: (e) => {
            state.sandboxItem.passage = e.target.value;
            clearStatus();
            refreshSandboxAudit();
          },
        })
      )
    );

    form.appendChild(
      el(
        'label',
        { className: 'toggle-card', for: 'sb-has-visual' },
        sbVisualCheck,
        el(
          'span',
          { className: 'toggle-copy' },
          el('strong', {}, 'Rendered figure / graph asset attached (DET-06)'),
          el('small', {}, 'Check if a rendered chart, diagram, or lab figure accompanies this item.')
        )
      )
    );

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'sb-key' }, 'Keyed answer (A–D)'),
        keySel
      )
    );

    const sbOptGrid = el('div', { className: 'field-row-2' });
    for (const k of OPTION_KEYS) {
      sbOptGrid.appendChild(
        el(
          'div',
          {},
          el('label', { className: 'field-label', for: `sb-opt-${k}` }, `Option ${k}`),
          el('textarea', {
            className: 'input-area-sm',
            id: `sb-opt-${k}`,
            rows: '2',
            value: state.sandboxItem.options?.[k] || '',
            onInput: (e) => {
              state.sandboxItem.options[k] = e.target.value;
              clearStatus();
              refreshSandboxAudit();
            },
          })
        )
      );
    }
    form.appendChild(sbOptGrid);

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'sb-rationale' }, 'Answer rationale'),
        el('textarea', {
          className: 'input-area',
          id: 'sb-rationale',
          value: state.sandboxItem.rationale || '',
          onInput: (e) => {
            state.sandboxItem.rationale = e.target.value;
            clearStatus();
            refreshSandboxAudit();
          },
        })
      )
    );

    renderFeedbackFields(sbFeedbackMount, state.sandboxItem, 'sb', () => {
      clearStatus();
      refreshSandboxAudit();
    });
    form.appendChild(sbFeedbackMount);

    if (state.sandboxItem.siblings?.length) {
      const sib = state.sandboxItem.siblings[0];
      const sibKeyText = sib.options?.[sib.correctKey] || '';
      form.appendChild(
        el(
          'div',
          { className: 'conflict-card' },
          el('span', { className: 'mono-label', style: 'color: var(--vermilion-dark)' }, `ATTACHED SIBLING ITEM · ${sib.id}`),
          el('p', { className: 'check-detail' }, `Sibling stem: ${sib.stem}`),
          el(
            'p',
            { className: 'check-detail' },
            `Verified sibling key: Choice ${sib.correctKey} ("${sibKeyText}"). Align both Keyed answer and Answer rationale above to Choice ${sib.correctKey} to reconcile with the passage and clear DET-07 & DET-08.`
          )
        )
      );
    }

    refreshSandboxAudit();
    return el(
      'div',
      {},
      banner,
      el('div', { className: 'specimen-body' }, el('div', { className: 'specimen-left' }, form), rightMount)
    );
  }

  function renderStage() {
    clear(stageRoot);
    if (state.activeTab === 'sandbox') {
      stageRoot.appendChild(renderSandbox());
      return;
    }
    const specimen = SPECIMENS.find((s) => s.id === state.activeTab) || SPECIMENS[0];
    if (specimen.id === 'case-01-contradiction') {
      stageRoot.appendChild(renderCase01(specimen));
    } else if (specimen.id === 'case-02-multimodal') {
      stageRoot.appendChild(renderCase02(specimen));
    } else if (specimen.id === 'case-03-blindsolve') {
      stageRoot.appendChild(renderCase03(specimen));
    } else if (specimen.id === 'case-04-editable') {
      stageRoot.appendChild(renderEditableWorkbench(specimen));
    } else if (specimen.id === 'case-05-monoculture') {
      stageRoot.appendChild(renderCase05(specimen));
    }
  }

  renderStage();
}
