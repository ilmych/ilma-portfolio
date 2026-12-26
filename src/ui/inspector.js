import { SPECIMENS, SANDBOX_TEMPLATES } from '../data/specimens.js';
import { runDeterministicAudit, analyzePoolDiversity, VALID_KEYS } from '../engine/qc-engine.js';
import { clear, el, buildHighlightedText } from './dom.js';
import { renderEnzymeTrialChart } from './visual-diagrams.js';

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function capFirst(word) {
  const s = String(word || '');
  return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '';
}

function autoSizeTextarea(ta) {
  if (!ta || (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content'))) return;
  ta.style.height = 'auto';
  if (ta.scrollHeight > 0) {
    ta.style.height = `${ta.scrollHeight + 4}px`;
  }
}

function verdictPill(audit) {
  if (audit.verdict === 'pass') {
    return {
      cls: 'pill-pass',
      text:
        audit.skippedCount > 0
          ? `Pass (${audit.passedCount}/${audit.evaluatedCount} evaluated)`
          : `Pass (${audit.passedCount}/${audit.totalChecks} checks)`,
    };
  }
  return {
    cls: 'pill-fail',
    text: `Fail (${audit.failedCount} defect${audit.failedCount === 1 ? '' : 's'})`,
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
          ? el('span', { className: 'option-tag tag-key' }, keyLabel || `Key ${k}`)
          : isRival
            ? el('span', { className: 'option-tag tag-rival' }, 'Rival pick (2/3)')
            : null
      )
    );
  }
  return list;
}

function renderCheckList(audit, { compact = false } = {}) {
  const wrapper = el('div', { className: 'field-grid' });
  const pill = verdictPill(audit);

  wrapper.appendChild(
    el(
      'div',
      { className: 'diag-bar' },
      el('span', { className: `status-pill ${pill.cls}`, dataset: { testid: 'live-verdict-stamp' } }, pill.text),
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
        ? 'pill-fail'
        : check.status === 'skip'
          ? 'pill-skip'
          : 'pill-pass';
    const pillText =
      check.status === 'fail'
        ? `${capFirst(check.severity)} fail`
        : check.status === 'skip'
          ? 'Skipped'
          : 'Pass';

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
          el('code', { className: 'check-id' }, check.id),
          el('span', { className: 'check-name' }, check.name),
          el('span', { className: `status-pill ${pillCls}` }, pillText)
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
        ? 'pill-fail'
        : st.status === 'warn'
          ? 'pill-warn'
          : 'pill-pass';
    list.appendChild(
      el(
        'div',
        { className: `check-row ${st.status === 'fail' ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-id' }, st.layer),
          el('span', { className: 'check-name' }, st.name),
          el('span', { className: `status-pill ${pillCls}` }, capFirst(st.status))
        ),
        el('p', { className: 'check-detail' }, st.note)
      )
    );
  }
  return list;
}

function renderCaseHeader(specimen, { headlineNode = null, pillNode = null } = {}) {
  return el(
    'div',
    { className: 'case-header' },
    el(
      'div',
      { className: 'case-header-copy' },
      el(
        'div',
        { className: 'case-meta' },
        el('span', {}, specimen.subject),
        el('span', {}, specimen.runMode),
        specimen.layerCaught ? el('span', {}, specimen.layerCaught) : null
      ),
      headlineNode || el('h3', { className: 'case-headline' }, specimen.headline),
      el('p', { className: 'case-why' }, specimen.whyItMatters)
    ),
    pillNode || el('span', { className: 'status-pill pill-fail' }, specimen.verdictLabel || 'Fail')
  );
}

/**
 * Mount the QC checker workbench with accessible tablist navigation.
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
      label: s.tabLabel,
    })),
    {
      id: 'sandbox',
      label: 'Sandbox',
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
        className: 'tab-btn',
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
      t.label
    );
    tabButtons.set(t.id, btn);
    tabsRoot.appendChild(btn);
  });
  stageRoot.setAttribute('aria-labelledby', `tab-${state.activeTab}`);

  function renderCase01(specimen) {
    const audit = runDeterministicAudit(specimen.item);
    const sib = specimen.item.siblings[0];
    const primaryAlone = runDeterministicAudit({ ...specimen.item, siblings: [] });
    const siblingAlone = runDeterministicAudit(sib);
    const bothPassAlone = primaryAlone.verdict === 'pass' && siblingAlone.verdict === 'pass';
    const pill = verdictPill(audit);

    const liveStages = [
      {
        layer: 'Layer 0',
        name: 'Single-item checks (run live on both items)',
        status: bothPassAlone ? 'pass' : 'fail',
        note: bothPassAlone
          ? `${specimen.item.id} passes ${primaryAlone.passedCount}/${primaryAlone.evaluatedCount} and ${sib.id} passes ${siblingAlone.passedCount}/${siblingAlone.evaluatedCount} evaluated checks in isolation with verified quotes.`
          : 'One or more items failed single-item checks.',
      },
      ...specimen.pipelineStages,
    ];

    const left = el(
      'div',
      { className: 'case-left' },
      el(
        'div',
        { className: 'panel-box' },
        el(
          'div',
          { className: 'panel-head' },
          el('span', { className: 'mono-label' }, specimen.sourceTitle),
          el('span', { className: 'mono-meta' }, 'Shared quoted sentence')
        ),
        el('p', { className: 'passage-text' }, buildHighlightedText(specimen.sourceExcerpt, specimen.highlightedSpan))
      ),
      el(
        'div',
        { className: 'item-card is-pass-card' },
        el(
          'div',
          { className: 'item-card-head' },
          el('span', { className: 'mono-label' }, `Item A, ${specimen.item.id}`),
          el(
            'div',
            { className: 'item-badges' },
            el(
              'span',
              { className: `status-pill ${primaryAlone.verdict === 'pass' ? 'pill-pass' : 'pill-fail'}` },
              `Solo ${primaryAlone.passedCount}/${primaryAlone.evaluatedCount}`
            ),
            el('span', { className: 'status-pill pill-pass' }, `Key ${specimen.item.correctKey}`)
          )
        ),
        el('p', { className: 'item-stem' }, specimen.item.stem),
        renderOptionsList(specimen.item),
        el('p', { className: 'item-rationale' }, buildHighlightedText(specimen.item.rationale, specimen.highlightedSpan))
      ),
      el(
        'div',
        { className: 'item-card is-fail-card' },
        el(
          'div',
          { className: 'item-card-head' },
          el('span', { className: 'mono-label', style: 'color: var(--fail)' }, `Sibling B, ${sib.id}`),
          el(
            'div',
            { className: 'item-badges' },
            el(
              'span',
              { className: `status-pill ${siblingAlone.verdict === 'pass' ? 'pill-pass' : 'pill-fail'}` },
              `Solo ${siblingAlone.passedCount}/${siblingAlone.evaluatedCount}`
            ),
            el('span', { className: 'status-pill pill-fail' }, `Key ${sib.correctKey}`)
          )
        ),
        el('p', { className: 'item-stem' }, sib.stem),
        renderOptionsList(sib),
        el('p', { className: 'item-rationale' }, buildHighlightedText(sib.rationale, specimen.highlightedSpan))
      )
    );

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Live deterministic check'),
      renderCheckList(audit, { compact: true }),
      el('span', { className: 'mono-label', style: 'margin-top:0.35rem' }, 'Pipeline trace'),
      renderPipelineStages(liveStages)
    );

    return el(
      'div',
      {},
      renderCaseHeader(specimen, { pillNode: el('span', { className: `status-pill ${pill.cls}` }, 'Fail (DET-07 conflict)') }),
      el('div', { className: 'case-body' }, left, right)
    );
  }

  function renderCase02(specimen) {
    const headerPill = el('span', { className: 'status-pill' }, '');
    const svgWrap = el('div', { className: 'svg-stage' });
    const rightMount = el('div', { className: 'case-right' });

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
      'Text-only judge'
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
      'Multimodal verifier'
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
        el('span', { className: 'mono-label' }, 'Claimed vs. drawn'),
        table,
        el(
          'div',
          { className: 'chart-compare-foot' },
          el('strong', {}, mm ? 'T4 delta: -13 μmol/min' : 'Peak: T2 (22)'),
          el('span', {}, mm ? 'T2->T4 declining' : 'T4 drawn: 11')
        )
      );
    }

    function syncModeUI() {
      const mm = state.multimodalMode;
      const verdict = mm ? specimen.multimodalVerdict : specimen.textOnlyVerdict;
      const pillCls = mm ? 'pill-fail' : 'pill-warn';

      textOnlyBtn.setAttribute('aria-pressed', String(!mm));
      multimodalBtn.setAttribute('aria-pressed', String(mm));

      headerPill.className = `status-pill ${pillCls}`;
      headerPill.textContent = verdict.badge;

      clear(svgWrap);
      svgWrap.className = `svg-stage ${mm ? 'is-mm-border' : ''}`;
      svgWrap.appendChild(
        el(
          'div',
          { className: 'figure-bar' },
          el(
            'span',
            { className: 'mono-label', dataset: { testid: 'chart-caption' } },
            'Enzyme catalysis rate (μmol/min), FIG-SCI-07.svg'
          ),
          el(
            'span',
            { className: `status-pill ${mm ? 'pill-fail' : 'pill-warn'}`, dataset: { testid: 'chart-mode-badge' } },
            mm ? 'Vision: 2 defects' : 'Text only: image unseen'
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
            ? 'Defects: T4 drawn 11 (not 24), T2->T4 trend declines'
            : 'Rendered bars: T1 14, T2 22 (peak), T3 16, T4 11 (μmol/min)'
        )
      );

      clear(rightMount);
      const findingsList = el('div', { className: 'check-list' });
      for (const f of verdict.findings) {
        const rowPill =
          f.status === 'fail' ? 'pill-fail' : f.status === 'warn' ? 'pill-warn' : 'pill-pass';
        findingsList.appendChild(
          el(
            'div',
            { className: `check-row ${f.status === 'fail' ? 'is-fail' : ''}` },
            el(
              'div',
              { className: 'check-row-head' },
              el('span', { className: 'check-name' }, f.label),
              el('span', { className: `status-pill ${rowPill}` }, capFirst(f.status))
            ),
            el('p', { className: 'check-detail' }, f.detail)
          )
        );
      }

      rightMount.appendChild(
        el('span', { className: 'mono-label' }, mm ? 'Scripted replay, multimodal verifier' : 'Scripted replay, text-only judge')
      );
      rightMount.appendChild(
        el(
          'div',
          { className: 'diag-bar' },
          el('span', { className: `status-pill ${pillCls}`, dataset: { testid: 'mm-verdict-stamp' } }, verdict.badge),
          el('span', { className: 'mono-meta' }, mm ? 'Payload: JSON + rendered SVG' : 'Payload: JSON + text only')
        )
      );
      rightMount.appendChild(el('p', { className: 'case-why' }, verdict.summary));
      rightMount.appendChild(findingsList);
      rightMount.appendChild(
        el(
          'div',
          { className: 'note-callout' },
          mm
            ? 'Sending the rendered SVG catches the -13 μmol/min Trial 4 error and inverted trend before publish.'
            : 'Switch to "Multimodal verifier" to see what happens when the check actually reads the plotted figure.'
        )
      );
    }

    const card = specimen.assessmentCard;
    const left = el(
      'div',
      { className: 'case-left' },
      el(
        'div',
        { className: 'toolbar' },
        el('span', { className: 'mono-label' }, 'Lab figure (switch judge mode)'),
        el('div', { className: 'mode-switch', role: 'group', 'aria-label': 'Judge modality mode' }, textOnlyBtn, multimodalBtn)
      ),
      svgWrap,
      el(
        'div',
        { className: 'item-card' },
        el(
          'div',
          { className: 'item-card-head' },
          el('span', { className: 'mono-label' }, `Candidate item, ${card.id}`),
          el('span', { className: 'status-pill pill-warn' }, 'Keyed A')
        ),
        el('p', { className: 'item-stem' }, card.stem),
        el('p', { className: 'check-detail', style: 'margin:0 0 0.65rem' }, card.keyedAnswer),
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
        el('p', { className: 'item-rationale' }, card.rationaleText)
      )
    );

    syncModeUI();
    return el(
      'div',
      {},
      renderCaseHeader(specimen, { pillNode: headerPill }),
      el('div', { className: 'case-body' }, left, rightMount)
    );
  }

  function renderCase03(specimen) {
    const detAudit = runDeterministicAudit(specimen.item);
    const left = el(
      'div',
      { className: 'case-left' },
      el(
        'div',
        { className: 'panel-box' },
        el('div', { className: 'panel-head' }, el('span', { className: 'mono-label' }, specimen.sourceTitle)),
        el('p', { className: 'passage-text' }, specimen.sourceExcerpt)
      ),
      el(
        'div',
        { className: 'item-card is-fail-card' },
        el(
          'div',
          { className: 'item-card-head' },
          el('span', { className: 'mono-label' }, `Reading item, ${specimen.item.id}`),
          el('span', { className: 'status-pill pill-fail' }, `Keyed ${specimen.item.correctKey}`)
        ),
        el('p', { className: 'item-stem' }, specimen.item.stem),
        renderOptionsList(specimen.item, { rivalKey: 'D', keyLabel: `Keyed ${specimen.item.correctKey}` }),
        el('p', { className: 'item-rationale' }, `Authored rationale: ${specimen.item.rationale}`)
      ),
      el(
        'div',
        { className: 'panel-box' },
        el('div', { className: 'panel-head' }, el('span', { className: 'mono-label' }, 'Blind-solve protocol')),
        el(
          'div',
          { className: 'kv-grid' },
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Hidden from solvers'),
            el('strong', { className: 'mono-val' }, 'answer key + rationale')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Sent to 3 families'),
            el('strong', { className: 'mono-val' }, 'Passage + stem + A-D')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Pass bar'),
            el('strong', { className: 'mono-val' }, '>= 2/3 match keyed B')
          ),
          el(
            'div',
            { className: 'kv-cell' },
            el('span', { className: 'mono-meta' }, 'Observed split'),
            el('strong', { className: 'mono-val', style: 'color:var(--fail)' }, '1/3 B vs. 2/3 D')
          )
        )
      )
    );

    const solversList = el('div', { className: 'solver-list' });
    for (const s of specimen.blindSolvers) {
      solversList.appendChild(
        el(
          'div',
          { className: `solver-card ${s.matchesKey ? 'is-match' : 'is-mismatch'}` },
          el(
            'div',
            { className: 'solver-head' },
            el('strong', {}, s.solver),
            el(
              'span',
              { className: `status-pill ${s.matchesKey ? 'pill-pass' : 'pill-fail'}` },
              `Picked ${s.pick}`
            )
          ),
          el('p', {}, s.reasoning)
        )
      );
    }

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Layer 0 live check (surface looks clean)'),
      el(
        'div',
        { className: 'diag-bar' },
        el(
          'span',
          { className: `status-pill ${detAudit.verdict === 'pass' ? 'pill-pass' : 'pill-fail'}` },
          detAudit.verdict === 'pass'
            ? `Layer 0 pass (${detAudit.passedCount}/${detAudit.evaluatedCount} evaluated)`
            : `Layer 0 fail (${detAudit.failedCount} defects)`
        ),
        el('span', { className: 'mono-meta' }, `${detAudit.elapsedMs} ms, $0.00`)
      ),
      el('span', { className: 'mono-label', style: 'margin-top:0.25rem' }, 'Layer 1, scripted 3-family blind solve'),
      solversList,
      el('span', { className: 'mono-label', style: 'margin-top:0.25rem' }, 'Gate verdict'),
      renderPipelineStages(specimen.pipelineStages)
    );

    return el('div', {}, renderCaseHeader(specimen), el('div', { className: 'case-body' }, left, right));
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
            rows: '3',
            placeholder: `Feedback when a student picks ${k}`,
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
    const rightMount = el('div', { className: 'case-right' });
    const feedbackMount = el('div', {});
    const headerPill = el('span', { className: 'status-pill pill-fail' }, '');
    const headlineNode = el('h3', { className: 'case-headline' }, '');

    function refreshAuditOnly() {
      const audit = runDeterministicAudit(state.editableDraft);
      clear(rightMount);
      rightMount.appendChild(el('span', { className: 'mono-label' }, 'Live deterministic engine (updates as you type)'));
      rightMount.appendChild(renderCheckList(audit));

      const pill = verdictPill(audit);
      headerPill.className = `status-pill ${pill.cls}`;
      headerPill.textContent = pill.text;

      headlineNode.textContent =
        audit.failedCount > 0
          ? `${audit.failedCount} assessment defect${audit.failedCount === 1 ? '' : 's'} caught live. Edit any field or apply the fix below.`
          : audit.skippedCount > 0
            ? `All ${audit.evaluatedCount} evaluated checks pass (${audit.skippedCount} skipped). Reset to see the broken draft again.`
            : `All ${audit.evaluatedCount} evaluated checks pass. Reset to see the broken draft again.`;
    }

    const form = el('div', { className: 'field-grid' });
    form.appendChild(
      el(
        'div',
        { className: 'toolbar' },
        el('span', { className: 'mono-label' }, `Draft item, ${state.editableDraft.id}`),
        el(
          'div',
          { className: 'toolbar-actions' },
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn-dark',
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
              className: 'btn',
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
        el('label', { className: 'field-label', for: 'edit-passage' }, 'Attached passage / stimulus excerpt (DET-04)'),
        el('textarea', {
          className: 'input-area',
          id: 'edit-passage',
          placeholder: 'Passage excerpt verifies DET-04 quotes. Graph or figure references require the visual checkbox below.',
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
        { className: 'toggle-row', for: 'edit-has-visual' },
        visualCheck,
        el(
          'span',
          { className: 'toggle-copy' },
          el('strong', {}, 'Rendered figure / graph asset attached (DET-06)'),
          el('small', {}, 'Required whenever a stem references a graph, diagram, or figure.')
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
            rows: '4',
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
        { className: 'note-callout' },
        'Fix each check live: trim Option B (DET-03), attach passage text for the quote (DET-04), strip [INSERT CCSS STANDARD] (DET-05), tick the visual asset box (DET-06), change "Choice C" to B (DET-08), and replace the canned feedback on A and D (DET-09).'
      )
    );

    refreshAuditOnly();
    return el(
      'div',
      {},
      renderCaseHeader(specimen, { headlineNode, pillNode: headerPill }),
      el('div', { className: 'case-body' }, el('div', { className: 'case-left' }, form), rightMount)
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
      { className: 'case-left' },
      el(
        'span',
        { className: 'mono-label' },
        `${itemAudits.filter(({ audit }) => audit.verdict === 'pass').length}/${itemAudits.length} bank items pass live single-item QC`
      ),
      el(
        'div',
        { className: 'pool-list' },
        itemAudits.map(({ item, audit }) =>
          el(
            'div',
            { className: 'pool-card' },
            el(
              'div',
              { className: 'pool-card-top' },
              el('strong', { className: 'mono-val' }, item.id),
              el(
                'span',
                { className: `status-pill ${audit.verdict === 'pass' ? 'pill-pass' : 'pill-fail'}` },
                `${capFirst(audit.verdict)} (${audit.passedCount}/${audit.evaluatedCount})`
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
        tr.appendChild(el('td', { className: cls }, i === j ? '-' : val.toFixed(2)));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Live pool diversity check'),
      el(
        'div',
        { className: 'diag-bar' },
        el(
          'span',
          { className: `status-pill ${pool.verdict === 'fail' ? 'pill-fail' : 'pill-pass'}` },
          pool.verdict === 'fail' ? 'Fail (monoculture)' : 'Pass (diverse pool)'
        ),
        el(
          'div',
          { className: 'diag-metrics' },
          el('span', {}, `Mean overlap: ${pool.meanPairwise.toFixed(2)}`),
          el('span', {}, `Opening reuse: ${pool.maxOpeningReusePct}%`),
          el('span', {}, `Unique 6-word openings: ${pool.uniqueOpenings}/${pool.itemCount}`)
        )
      ),
      el('span', { className: 'mono-label' }, 'Pairwise bigram overlap (learner text, flagged >= 0.32)'),
      table,
      el(
        'div',
        { className: 'note-callout' },
        allPass
          ? `Every question passes all ${itemAudits[0].audit.evaluatedCount} evaluated single-item checks. Measured strictly on learner-facing stems and options, one 6-word opening repeats across all ${pool.itemCount} items (${pool.meanPairwise.toFixed(2)} mean overlap; ${pool.maxOpeningReusePct}% opening reuse; threshold >= 0.32).`
          : 'Pool diversity check flagged stem-template collapse across items.'
      )
    );

    return el('div', {}, renderCaseHeader(specimen), el('div', { className: 'case-body' }, left, right));
  }

  function renderSandbox() {
    const rightMount = el('div', { className: 'case-right' });
    const sbFeedbackMount = el('div', {});
    const headerPill = el('span', { className: 'status-pill pill-warn' }, '');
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
          className: 'btn',
          dataset: { testid: 'btn-copy-receipt' },
          onClick: async () => {
            const payload = JSON.stringify({ item: state.sandboxItem, audit }, null, 2);
            try {
              await navigator.clipboard.writeText(payload);
              state.sandboxStatusMsg = 'JSON receipt copied to clipboard.';
              statusLine.textContent = state.sandboxStatusMsg;
            } catch {
              state.sandboxStatusMsg = 'Clipboard blocked. Use Download JSON.';
              statusLine.textContent = state.sandboxStatusMsg;
            }
          },
        },
        'Copy JSON'
      );

      const dlBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn',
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
          { className: 'toolbar' },
          el('span', { className: 'mono-label' }, 'Live 9-check receipt'),
          el('div', { className: 'toolbar-actions' }, copyBtn, dlBtn)
        )
      );
      rightMount.appendChild(statusLine);
      rightMount.appendChild(renderCheckList(audit));

      const pill = verdictPill(audit);
      headerPill.className = `status-pill ${pill.cls}`;
      headerPill.textContent = pill.text;
    }

    const header = el(
      'div',
      { className: 'case-header' },
      el(
        'div',
        { className: 'case-header-copy' },
        el(
          'div',
          { className: 'case-meta' },
          el('span', {}, 'Sandbox'),
          el('span', {}, 'DET-01 to DET-09'),
          el('span', {}, 'Local browser JS')
        ),
        el('h3', { className: 'case-headline' }, 'Paste or edit any multiple-choice item.'),
        el(
          'p',
          { className: 'case-why' },
          'Runs all 9 deterministic checks locally (schema, duplicate options, U3/U4 length cueing, grounded quotes, placeholders, figure/passage attachment, sibling conflicts, rationale alignment, and distractor feedback). Nothing leaves the page.'
        )
      ),
      headerPill
    );

    const form = el('div', { className: 'field-grid' });
    const presetBar = el(
      'div',
      { className: 'toolbar-actions' },
      Object.entries(SANDBOX_TEMPLATES).map(([key, tpl]) => {
        const count = runDeterministicAudit(tpl.item).failedCount;
        const suffix = count === 0 ? '0 defects' : `${count} defect${count === 1 ? '' : 's'}`;
        return el(
          'button',
          {
            type: 'button',
            className: 'btn',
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
          placeholder: 'Optional passage or excerpt (verifies DET-04 quotes and passage references)',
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
        { className: 'toggle-row', for: 'sb-has-visual' },
        sbVisualCheck,
        el(
          'span',
          { className: 'toggle-copy' },
          el('strong', {}, 'Rendered figure / graph asset attached (DET-06)'),
          el('small', {}, 'Check if a chart, diagram, or lab figure accompanies this item.')
        )
      )
    );

    form.appendChild(
      el(
        'div',
        {},
        el('label', { className: 'field-label', for: 'sb-key' }, 'Keyed answer (A-D)'),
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
          { className: 'conflict-box' },
          el('span', { className: 'mono-label', style: 'color: var(--fail)' }, `Attached sibling item, ${sib.id}`),
          el('p', { className: 'check-detail' }, `Sibling stem: ${sib.stem}`),
          el(
            'p',
            { className: 'check-detail' },
            `Verified sibling key: Choice ${sib.correctKey} ("${sibKeyText}"). Set both Keyed answer and Answer rationale above to Choice ${sib.correctKey} to clear DET-07 and DET-08.`
          )
        )
      );
    }

    refreshSandboxAudit();
    return el(
      'div',
      {},
      header,
      el('div', { className: 'case-body' }, el('div', { className: 'case-left' }, form), rightMount)
    );
  }

  function renderStage() {
    clear(stageRoot);
    if (state.activeTab === 'sandbox') {
      stageRoot.appendChild(renderSandbox());
    } else {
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
    stageRoot.querySelectorAll('textarea').forEach((ta) => {
      autoSizeTextarea(ta);
      ta.addEventListener('input', () => autoSizeTextarea(ta));
    });
  }

  renderStage();
}
