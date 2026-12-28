import { SPECIMENS, SANDBOX_TEMPLATES } from '../data/specimens.js';
import {
  DOCUMENT_VERIFIER_PRESETS,
  runDeterministicAudit,
  analyzePoolDiversity,
  verifyDocumentClaims,
  VALID_KEYS,
} from '../engine/qc-engine.js';
import { clear, el, buildHighlightedText } from './dom.js';

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function capFirst(word) {
  const s = String(word || '');
  return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '';
}

function autoSizeTextarea(ta) {
  if (!ta) return;
  const maxH = ta.classList.contains('input-area-sm') ? 220 : 320;
  if (ta.value.length > 2500) {
    const cap = `${maxH}px`;
    if (ta.style.height !== cap) ta.style.height = cap;
    return;
  }
  ta.style.height = 'auto';
  if (ta.scrollHeight > 0) {
    ta.style.height = `${Math.min(ta.scrollHeight + 4, maxH)}px`;
  }
}

function verdictPill(audit) {
  if (audit.verdict === 'pass') {
    return {
      cls: 'pill-pass',
      text:
        audit.skippedCount > 0
          ? `Structural pass (${audit.passedCount} passed, ${audit.skippedCount} skipped of ${audit.totalChecks})`
          : `Structural pass (${audit.passedCount}/${audit.totalChecks} checks)`,
    };
  }
  return {
    cls: 'pill-fail',
    text: `Fail (${audit.failedCount} of ${audit.totalChecks} checks failed)`,
  };
}

function sanitizeItemForExport(item) {
  const copy = deepClone(item);
  const key = String(copy?.correctKey || '').trim().toUpperCase();
  if (copy?.feedback && typeof copy.feedback === 'object' && VALID_KEYS.has(key)) {
    delete copy.feedback[key];
  }
  return copy;
}

function stagePill(status) {
  if (status === 'blocked') return { cls: 'pill-blocked', text: 'Blocked' };
  if (status === 'fail') return { cls: 'pill-fail', text: 'Fail' };
  if (status === 'warn') return { cls: 'pill-warn', text: 'Warning' };
  return { cls: 'pill-pass', text: 'Pass' };
}

function renderOptionsList(item, { supportedKeys = null, neutralKey = false, keyLabel = null } = {}) {
  const list = el('ul', { className: 'options-list' });
  const key = String(item?.correctKey || '').toUpperCase();
  const supportedSet = supportedKeys ? new Set(supportedKeys) : null;

  for (const k of OPTION_KEYS) {
    const text = item?.options?.[k] || '';
    const isKey = k === key;
    const isSupported = supportedSet ? supportedSet.has(k) : false;

    let rowCls = 'option-row';
    if (supportedSet) {
      if (isSupported) rowCls += ' is-supported';
    } else if (isKey) {
      rowCls += neutralKey ? ' is-neutral-key' : ' is-key';
    }

    let tagNode = null;
    if (supportedSet) {
      if (isKey && isSupported) {
        tagNode = el('span', { className: 'option-tag tag-neutral' }, 'Draft key · supported');
      } else if (isSupported) {
        tagNode = el('span', { className: 'option-tag tag-neutral' }, 'Also supported');
      } else if (isKey) {
        tagNode = el('span', { className: 'option-tag tag-neutral' }, keyLabel || `Key ${k}`);
      }
    } else if (isKey) {
      tagNode = el('span', { className: `option-tag ${neutralKey ? 'tag-neutral' : 'tag-key'}` }, keyLabel || `Key ${k}`);
    }

    list.appendChild(
      el(
        'li',
        { className: rowCls },
        el('span', { className: 'option-letter' }, k),
        el('span', { className: 'option-text' }, text),
        tagNode
      )
    );
  }
  return list;
}

/**
 * Maps each failing check's originating fieldIssues directly onto the matching form controls.
 * Falls back to fallbackField when a mode omits a control (e.g. visual checkbox in passage-only editor).
 */
function mapChecksToFields(audit, availableFields) {
  const map = new Map();
  const seenMap = new Map();
  const add = (field, msg) => {
    let seen = seenMap.get(field);
    if (!seen) {
      seen = new Set();
      seenMap.set(field, seen);
      map.set(field, []);
    }
    if (!seen.has(msg)) {
      seen.add(msg);
      map.get(field).push(msg);
    }
  };

  for (const check of audit.checks) {
    if (check.status !== 'fail') continue;
    for (const issue of check.fieldIssues || []) {
      const target = availableFields.has(issue.field)
        ? issue.field
        : issue.fallbackField && availableFields.has(issue.fallbackField)
          ? issue.fallbackField
          : null;
      if (target) add(target, issue.message);
    }
  }
  return map;
}

function sameStringArray(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameFieldIssues(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x === y) continue;
    if (x.field !== y.field || x.fallbackField !== y.fallbackField || x.message !== y.message) {
      return false;
    }
  }
  return true;
}

function sameAuditRender(prev, next) {
  if (!prev || !next) return false;
  if (
    prev.verdict !== next.verdict ||
    prev.passedCount !== next.passedCount ||
    prev.failedCount !== next.failedCount ||
    prev.skippedCount !== next.skippedCount ||
    prev.checks.length !== next.checks.length
  ) {
    return false;
  }
  for (let i = 0; i < prev.checks.length; i += 1) {
    const a = prev.checks[i];
    const b = next.checks[i];
    if (a === b) continue;
    if (
      a.id !== b.id ||
      a.status !== b.status ||
      a.severity !== b.severity ||
      a.summary !== b.summary ||
      !sameStringArray(a.evidence || [], b.evidence || []) ||
      !sameFieldIssues(a.fieldIssues || [], b.fieldIssues || [])
    ) {
      return false;
    }
  }
  return true;
}

function renderCheckRow(check) {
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

  return el(
    'div',
    {
      className: `check-row ${check.status === 'fail' ? 'is-fail' : ''}`,
      dataset: { checkId: check.id, status: check.status },
    },
    el(
      'div',
      { className: 'check-row-head' },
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
  );
}

function renderCheckList(audit, { collapsePassing = false, showBar = true } = {}) {
  const wrapper = el('div', { className: 'field-grid' });
  const pill = verdictPill(audit);

  if (showBar) {
    wrapper.appendChild(
      el(
        'div',
        { className: 'diag-bar' },
        el('span', { className: `status-pill ${pill.cls}`, dataset: { testid: 'live-verdict-stamp' } }, pill.text),
        el('span', { className: 'mono-meta' }, 'Structural & quote checks only; semantic truth needs model review')
      )
    );
  }

  const failures = audit.checks.filter((c) => c.status === 'fail');
  const rest = audit.checks.filter((c) => c.status !== 'fail');

  if (collapsePassing && failures.length > 0) {
    wrapper.appendChild(el('div', { className: 'check-list' }, failures.map(renderCheckRow)));
    if (rest.length) {
      wrapper.appendChild(
        el(
          'details',
          { className: 'checks-disclosure' },
          el('summary', {}, `Show all checks (${audit.passedCount} passed, ${audit.skippedCount} skipped)`),
          el('div', { className: 'check-list' }, rest.map(renderCheckRow))
        )
      );
    }
    return wrapper;
  }

  const statusRank = { fail: 0, skip: 1, pass: 2 };
  const ordered = [...audit.checks].sort((a, b) => statusRank[a.status] - statusRank[b.status]);
  wrapper.appendChild(el('div', { className: 'check-list' }, ordered.map(renderCheckRow)));
  return wrapper;
}

function renderPipelineStages(stages) {
  const list = el('div', { className: 'check-list' });
  for (const st of stages) {
    const p = stagePill(st.status);
    list.appendChild(
      el(
        'div',
        { className: `check-row ${st.status === 'fail' ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-name' }, st.name),
          el('span', { className: 'check-id' }, st.layer),
          el('span', { className: `status-pill ${p.cls}` }, p.text)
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
        el('span', {}, specimen.runMode)
      ),
      headlineNode || el('h3', { className: 'case-headline' }, specimen.headline),
      specimen.whyItMatters ? el('p', { className: 'case-why' }, specimen.whyItMatters) : null
    ),
    pillNode || el('span', { className: 'status-pill pill-fail' }, specimen.verdictLabel || 'Fail')
  );
}

/**
 * Mount the QC checker workbench with accessible tablist navigation.
 * Applies ARIA tablist/tabpanel semantics dynamically once mounted.
 */
export function mountInspector(tabsRoot, stageRoot) {
  if (!tabsRoot || !stageRoot) return { selectTab: () => {} };

  const editableSpecimen = SPECIMENS.find((s) => s.id === 'case-04-editable');
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const requestedPreset = urlParams?.get('preset');
  const defaultDocPreset =
    (requestedPreset && DOCUMENT_VERIFIER_PRESETS[requestedPreset]) || DOCUMENT_VERIFIER_PRESETS.clinical;
  const validTabIds = new Set([...SPECIMENS.map((s) => s.id), 'document-verifier', 'sandbox']);
  const requestedTab = urlParams?.get('tab');
  const state = {
    activeTab: requestedTab && validTabIds.has(requestedTab) ? requestedTab : SPECIMENS[0].id,
    editableDraft: deepClone(editableSpecimen.item),
    exampleDraft: deepClone(editableSpecimen.fixedItem),
    viewingExample: false,
    docPresetId: defaultDocPreset.id,
    docSource: defaultDocPreset.source,
    docDraft: defaultDocPreset.draft,
    docSavedDraft: null,
    docViewingFixed: false,
    docStatusMsg: '',
    sandboxItem: deepClone(SANDBOX_TEMPLATES.broken.item),
    sandboxStatusMsg: '',
  };

  function syncUrlState() {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    try {
      const next = new URL(window.location.href);
      if (state.activeTab === SPECIMENS[0].id) {
        next.searchParams.delete('tab');
        next.searchParams.delete('preset');
      } else {
        next.searchParams.set('tab', state.activeTab);
        if (state.activeTab === 'document-verifier') {
          next.searchParams.set('preset', state.docPresetId);
        } else {
          next.searchParams.delete('preset');
        }
      }
      window.history.replaceState(null, '', next.toString());
    } catch {
      // Ignore restricted history contexts
    }
  }

  tabsRoot.setAttribute('role', 'tablist');
  tabsRoot.setAttribute('aria-label', 'QC cases');
  stageRoot.setAttribute('role', 'tabpanel');
  stageRoot.setAttribute('tabindex', '0');

  const tabs = [
    { id: SPECIMENS[0].id, label: SPECIMENS[0].tabLabel },
    { id: 'document-verifier', label: 'Document & Claim' },
    ...SPECIMENS.slice(1).map((s) => ({
      id: s.id,
      label: s.tabLabel,
    })),
    {
      id: 'sandbox',
      label: 'Sandbox',
    },
  ];

  const tabButtons = new Map();

  function selectTab(tabId, { moveFocus = false, preset = null } = {}) {
    if (!tabButtons.has(tabId)) return;
    state.activeTab = tabId;
    if (tabId === 'document-verifier' && preset && DOCUMENT_VERIFIER_PRESETS[preset]) {
      const p = DOCUMENT_VERIFIER_PRESETS[preset];
      state.docPresetId = p.id;
      state.docSource = p.source;
      state.docDraft = p.draft;
      state.docSavedDraft = null;
      state.docViewingFixed = false;
    }
    for (const [id, btn] of tabButtons.entries()) {
      const selected = id === tabId;
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');
      if (selected && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    stageRoot.setAttribute('aria-labelledby', `tab-${tabId}`);
    syncUrlState();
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

  function renderFieldErrorNodes(errorSlots, fieldErrorMap, inputRefs) {
    for (const [fieldKey, errNode] of errorSlots.entries()) {
      const msgs = fieldErrorMap.get(fieldKey) || [];
      if (sameStringArray(errNode._lastMsgs, msgs)) continue;
      errNode._lastMsgs = msgs;
      const inputEl = inputRefs.get(fieldKey);
      clear(errNode);
      if (msgs.length) {
        for (const msg of msgs) {
          errNode.appendChild(el('span', {}, msg));
        }
        errNode.hidden = false;
        if (inputEl) {
          inputEl.setAttribute('aria-invalid', 'true');
          inputEl.setAttribute('aria-describedby', errNode.id);
        }
      } else {
        errNode.hidden = true;
        if (inputEl) {
          inputEl.removeAttribute('aria-invalid');
          inputEl.removeAttribute('aria-describedby');
        }
      }
    }
  }

  function renderFeedbackFields(mount, targetObj, idPrefix, onChange, errorSlots, inputRefs) {
    clear(mount);
    for (const k of OPTION_KEYS) {
      errorSlots.delete(`fb-${k}`);
      inputRefs.delete(`fb-${k}`);
    }
    const key = String(targetObj.correctKey || '').toUpperCase();
    const distractorKeys = OPTION_KEYS.filter((k) => k !== key);
    if (!targetObj.feedback || typeof targetObj.feedback !== 'object') {
      targetObj.feedback = {};
    }
    const grid = el('div', { className: 'feedback-grid-3' });
    for (const k of distractorKeys) {
      const errId = `${idPrefix}-err-fb-${k}`;
      const errNode = el('p', { className: 'field-error', id: errId, hidden: true }, '');
      const ta = el('textarea', {
        className: 'input-area-sm',
        id: `${idPrefix}-fb-${k}`,
        rows: '3',
        spellcheck: 'false',
        placeholder: `Feedback when a student picks ${k}`,
        value: targetObj.feedback[k] || '',
        onInput: (e) => {
          targetObj.feedback[k] = e.target.value;
          autoSizeTextarea(e.target);
          onChange();
        },
      });
      errorSlots.set(`fb-${k}`, errNode);
      inputRefs.set(`fb-${k}`, ta);
      grid.appendChild(
        el(
          'div',
          { className: 'field-wrap' },
          el('label', { className: 'field-label', for: `${idPrefix}-fb-${k}` }, `Option ${k} feedback`),
          ta,
          errNode
        )
      );
    }
    mount.appendChild(grid);
    mount.querySelectorAll('textarea').forEach((ta) => autoSizeTextarea(ta));
  }

  function renderEditableWorkbench(specimen) {
    const activeDoc = () => (state.viewingExample ? state.exampleDraft : state.editableDraft);
    const rightMount = el('div', { className: 'case-right', id: 'editor-results' });
    const feedbackMount = el('div', {});
    const guidanceMount = el('div', {});
    const liveStatusPill = el(
      'span',
      { className: 'status-pill pill-fail', role: 'status', 'aria-live': 'polite', dataset: { testid: 'editor-live-status' } },
      ''
    );

    const errorSlots = new Map();
    const inputRefs = new Map();
    let lastStatusAnnouncement = '';
    let lastRenderedEditAudit = null;

    const toggleExampleBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-dark',
        dataset: { testid: 'btn-autofix' },
        onClick: () => {
          if (!state.viewingExample) {
            state.exampleDraft = deepClone(specimen.fixedItem);
            state.viewingExample = true;
          } else {
            state.viewingExample = false;
          }
          renderStage();
          stageRoot.querySelector('[data-testid="btn-autofix"]')?.focus();
        },
      },
      state.viewingExample ? 'Back to my draft' : 'Show corrected example'
    );

    function refreshAuditOnly() {
      const current = activeDoc();
      const audit = runDeterministicAudit(current);
      if (sameAuditRender(lastRenderedEditAudit, audit)) return;
      lastRenderedEditAudit = audit;

      const fieldErrorMap = mapChecksToFields(audit, new Set(errorSlots.keys()));
      renderFieldErrorNodes(errorSlots, fieldErrorMap, inputRefs);

      clear(rightMount);
      rightMount.appendChild(el('span', { className: 'mono-label' }, 'Results'));
      rightMount.appendChild(renderCheckList(audit));

      const pill = verdictPill(audit);
      liveStatusPill.className = `status-pill ${pill.cls}`;
      if (pill.text !== lastStatusAnnouncement) {
        liveStatusPill.textContent = pill.text;
        lastStatusAnnouncement = pill.text;
      }

      clear(guidanceMount);
      const failingChecks = audit.checks.filter((c) => c.status === 'fail');
      if (failingChecks.length > 0) {
        guidanceMount.appendChild(
          el(
            'div',
            { className: 'note-callout' },
            `Remaining checks to fix: ${failingChecks.map((c) => c.name.toLowerCase()).join(', ')}.`
          )
        );
      }
    }

    const header = el(
      'div',
      { className: 'case-header case-header-compact' },
      el(
        'div',
        { className: 'editor-head-row' },
        el('span', { className: 'mono-label' }, specimen.subject),
        liveStatusPill,
        el('a', { className: 'jump-results-link', href: '#editor-results' }, 'See all checks')
      ),
      el(
        'div',
        { className: 'toolbar-actions' },
        toggleExampleBtn,
        el(
          'button',
          {
            type: 'button',
            className: 'btn',
            dataset: { testid: 'btn-reset-broken' },
            onClick: () => {
              state.editableDraft = deepClone(specimen.item);
              state.viewingExample = false;
              renderStage();
              stageRoot.querySelector('[data-testid="btn-reset-broken"]')?.focus();
            },
          },
          'Reset original'
        )
      )
    );

    const form = el('div', { className: 'field-grid' });

    if (state.viewingExample) {
      form.appendChild(
        el(
          'p',
          { className: 'example-banner', dataset: { testid: 'example-banner' } },
          'Viewing corrected example. Your draft is saved until you click "Back to my draft".'
        )
      );
    }

    const addField = (parent, fieldKey, labelText, inputEl, extraWrapCls = 'field-wrap') => {
      const errId = `edit-err-${fieldKey}`;
      const errNode = el('p', { className: 'field-error', id: errId, hidden: true }, '');
      errorSlots.set(fieldKey, errNode);
      inputRefs.set(fieldKey, inputEl);
      parent.appendChild(
        el(
          'div',
          { className: extraWrapCls },
          el('label', { className: 'field-label', for: inputEl.id }, labelText),
          inputEl,
          errNode
        )
      );
    };

    const currentDoc = activeDoc();

    const stemTa = el('textarea', {
      className: 'input-area',
      id: 'edit-stem',
      spellcheck: 'false',
      value: currentDoc.stem,
      onInput: (e) => {
        activeDoc().stem = e.target.value;
        autoSizeTextarea(e.target);
        refreshAuditOnly();
      },
    });
    addField(form, 'stem', 'Question stem', stemTa);

    const passageTa = el('textarea', {
      className: 'input-area',
      id: 'edit-passage',
      spellcheck: 'false',
      placeholder: 'Attach the source passage so quoted text and passage references can be verified.',
      value: currentDoc.passage,
      onInput: (e) => {
        activeDoc().passage = e.target.value;
        autoSizeTextarea(e.target);
        refreshAuditOnly();
      },
    });
    addField(form, 'passage', 'Passage excerpt', passageTa);

    const keySelect = el(
      'select',
      {
        className: 'input-select',
        id: 'edit-key',
        onChange: (e) => {
          activeDoc().correctKey = e.target.value;
          lastRenderedEditAudit = null;
          renderFeedbackFields(feedbackMount, activeDoc(), 'edit', refreshAuditOnly, errorSlots, inputRefs);
          refreshAuditOnly();
        },
      },
      [...VALID_KEYS].map((k) => el('option', { value: k }, `Choice ${k}`))
    );
    keySelect.value = currentDoc.correctKey;
    addField(form, 'key', 'Keyed answer', keySelect);

    const optGrid = el('div', { className: 'field-row-2' });
    for (const k of OPTION_KEYS) {
      const optTa = el('textarea', {
        className: 'input-area-sm',
        id: `edit-opt-${k}`,
        rows: '3',
        spellcheck: 'false',
        value: currentDoc.options[k] || '',
        onInput: (e) => {
          activeDoc().options[k] = e.target.value;
          autoSizeTextarea(e.target);
          refreshAuditOnly();
        },
      });
      addField(optGrid, `opt-${k}`, `Option ${k}`, optTa);
    }
    form.appendChild(optGrid);

    const rationaleTa = el('textarea', {
      className: 'input-area',
      id: 'edit-rationale',
      spellcheck: 'false',
      value: currentDoc.rationale,
      onInput: (e) => {
        activeDoc().rationale = e.target.value;
        autoSizeTextarea(e.target);
        refreshAuditOnly();
      },
    });
    addField(form, 'rationale', 'Answer rationale', rationaleTa);

    renderFeedbackFields(feedbackMount, currentDoc, 'edit', refreshAuditOnly, errorSlots, inputRefs);
    form.appendChild(feedbackMount);
    form.appendChild(guidanceMount);

    refreshAuditOnly();
    return el(
      'div',
      {},
      header,
      el('div', { className: 'case-body' }, el('div', { className: 'case-left' }, form), rightMount)
    );
  }

  function renderCase01(specimen) {
    const audit = runDeterministicAudit(specimen.item);
    const sib = specimen.item.siblings[0];
    const primaryAlone = runDeterministicAudit({ ...specimen.item, siblings: [] });
    const siblingAlone = runDeterministicAudit(sib);
    const bothPassAlone = primaryAlone.verdict === 'pass' && siblingAlone.verdict === 'pass';

    const liveStages = [
      {
        layer: 'Single-item',
        name: 'Each item checked alone (live)',
        status: bothPassAlone ? 'pass' : 'fail',
        note: bothPassAlone
          ? `${specimen.item.id} passes ${primaryAlone.passedCount} passed, ${primaryAlone.skippedCount} skipped (of ${primaryAlone.totalChecks}) and ${sib.id} passes ${siblingAlone.passedCount} passed, ${siblingAlone.skippedCount} skipped (of ${siblingAlone.totalChecks}) in isolation.`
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
        el('div', { className: 'panel-head' }, el('span', { className: 'mono-label' }, specimen.sourceTitle)),
        el('p', { className: 'passage-text' }, buildHighlightedText(specimen.sourceExcerpt, specimen.highlightedSpan))
      ),
      el(
        'div',
        { className: 'compare-keys-grid' },
        el(
          'div',
          { className: 'key-compare-item' },
          el(
            'div',
            { className: 'item-card-head' },
            el('span', { className: 'mono-val' }, specimen.item.id),
            el('span', { className: 'status-pill pill-neutral' }, `Published key ${specimen.item.correctKey}`)
          ),
          el('p', { className: 'key-compare-answer' }, specimen.item.options[specimen.item.correctKey]),
          el('span', { className: 'mono-meta' }, `Solo: ${primaryAlone.passedCount} passed, ${primaryAlone.skippedCount} skipped of ${primaryAlone.totalChecks}`)
        ),
        el(
          'div',
          { className: 'key-compare-item' },
          el(
            'div',
            { className: 'item-card-head' },
            el('span', { className: 'mono-val' }, sib.id),
            el('span', { className: 'status-pill pill-neutral' }, `Draft key ${sib.correctKey}`)
          ),
          el('p', { className: 'key-compare-answer' }, sib.options[sib.correctKey]),
          el('span', { className: 'mono-meta' }, `Solo: ${siblingAlone.passedCount} passed, ${siblingAlone.skippedCount} skipped of ${siblingAlone.totalChecks}`)
        )
      ),
      el(
        'details',
        { className: 'checks-disclosure' },
        el('summary', {}, 'Show full questions and all choices'),
        el(
          'div',
          { className: 'field-grid', style: 'margin-top:0.75rem' },
          el(
            'div',
            { className: 'item-card' },
            el('div', { className: 'item-card-head' }, el('span', { className: 'mono-val' }, specimen.item.id)),
            el('p', { className: 'item-stem' }, specimen.item.stem),
            renderOptionsList(specimen.item, { neutralKey: true, keyLabel: `Published key ${specimen.item.correctKey}` }),
            el('p', { className: 'item-rationale' }, specimen.item.rationale)
          ),
          el(
            'div',
            { className: 'item-card' },
            el('div', { className: 'item-card-head' }, el('span', { className: 'mono-val' }, sib.id)),
            el('p', { className: 'item-stem' }, sib.stem),
            renderOptionsList(sib, { neutralKey: true, keyLabel: `Draft key ${sib.correctKey}` }),
            el('p', { className: 'item-rationale' }, sib.rationale)
          )
        )
      )
    );

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Live check result'),
      renderCheckList(audit, { collapsePassing: true }),
      el(
        'details',
        { className: 'checks-disclosure' },
        el('summary', {}, 'Show release gate trace'),
        renderPipelineStages(liveStages)
      )
    );

    return el(
      'div',
      {},
      renderCaseHeader(specimen, {
        pillNode: el('span', { className: 'status-pill pill-fail' }, 'Conflicting keys'),
      }),
      el('div', { className: 'case-body' }, left, right)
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
        { className: 'item-card' },
        el(
          'div',
          { className: 'item-card-head' },
          el('span', { className: 'mono-val' }, specimen.item.id),
          el('span', { className: 'status-pill pill-neutral' }, `Draft key ${specimen.item.correctKey}`)
        ),
        el('p', { className: 'item-stem' }, specimen.item.stem),
        renderOptionsList(specimen.item, { supportedKeys: ['B', 'D'] }),
        el('p', { className: 'item-rationale' }, `Authored rationale: ${specimen.item.rationale}`)
      )
    );

    const evidenceCards = el(
      'div',
      { className: 'check-list' },
      specimen.supportedOptions.map((opt) =>
        el(
          'div',
          { className: 'check-row' },
          el(
            'div',
            { className: 'check-row-head' },
            el('span', { className: 'check-name' }, `Choice ${opt.key} (${opt.role})`),
            el('span', { className: 'status-pill pill-neutral' }, opt.votes)
          ),
          el('p', { className: 'check-detail' }, opt.evidence)
        )
      )
    );

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Local checks (live)'),
      el(
        'div',
        { className: 'diag-bar' },
        el(
          'span',
          { className: `status-pill ${detAudit.verdict === 'pass' ? 'pill-pass' : 'pill-fail'}` },
          detAudit.verdict === 'pass'
            ? `Structural pass (${detAudit.passedCount} passed, ${detAudit.skippedCount} skipped of ${detAudit.totalChecks})`
            : `${detAudit.failedCount} of ${detAudit.totalChecks} failed`
        )
      ),
      el('span', { className: 'mono-label' }, 'Scripted replay: both B and D are supported'),
      evidenceCards,
      el('p', { className: 'case-why' }, specimen.blindDisagreementNote),
      el('span', { className: 'mono-label' }, 'Release gate'),
      renderPipelineStages(specimen.pipelineStages),
      el(
        'details',
        { className: 'checks-disclosure' },
        el('summary', {}, 'Show all local checks'),
        renderCheckList(detAudit, { showBar: false })
      )
    );

    return el('div', {}, renderCaseHeader(specimen), el('div', { className: 'case-body' }, left, right));
  }

  function renderCase05(specimen) {
    const itemAudits = specimen.poolItems.map((item) => ({
      item,
      audit: runDeterministicAudit(item),
    }));
    const pool = analyzePoolDiversity(specimen.poolItems);

    const left = el(
      'div',
      { className: 'case-left' },
      el(
        'span',
        { className: 'mono-label' },
        `${itemAudits.filter(({ audit }) => audit.verdict === 'pass').length}/${itemAudits.length} questions pass single-item QC`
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
                `Structural pass (${audit.passedCount} passed, ${audit.skippedCount} skipped of ${audit.totalChecks})`
              )
            ),
            el('p', {}, buildHighlightedText(item.stem, pool.repeatedOpening)),
            el(
              'details',
              { className: 'item-choices-disclosure' },
              el('summary', {}, 'Show choices'),
              renderOptionsList(item, { neutralKey: true, keyLabel: `Key ${item.correctKey}` })
            )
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
        const cls = i === j ? 'matrix-cell-diag' : val >= pool.thresholds.meanPairwise ? 'matrix-cell-high' : '';
        tr.appendChild(el('td', { className: cls }, i === j ? '-' : val.toFixed(2)));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    const triggerList = el(
      'div',
      { className: 'check-list' },
      el(
        'div',
        { className: `check-row ${pool.triggers.highOpeningReuse ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-name' }, `Opening reuse >= ${pool.thresholds.openingReusePct}%`),
          el(
            'span',
            { className: `status-pill ${pool.triggers.highOpeningReuse ? 'pill-fail' : 'pill-pass'}` },
            `${pool.maxOpeningReusePct}% (${pool.uniqueOpenings}/${pool.itemCount} unique)`
          )
        ),
        el('p', { className: 'check-detail' }, `All ${pool.itemCount} stems begin with the same six words: "${pool.repeatedOpening}".`)
      ),
      el(
        'div',
        { className: `check-row ${pool.triggers.highOverlap ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-name' }, `Mean bigram overlap >= ${pool.thresholds.meanPairwise.toFixed(2)}`),
          el(
            'span',
            { className: `status-pill ${pool.triggers.highOverlap ? 'pill-fail' : 'pill-pass'}` },
            `${pool.meanPairwise.toFixed(2)}`
          )
        ),
        el(
          'p',
          { className: 'check-detail' },
          'Computed across stems and all four answer choices. Varied distractors keep bigram overlap low (0.10 < 0.32), so production runs both structural and lexical checks.'
        )
      )
    );

    const right = el(
      'div',
      { className: 'case-right' },
      el('span', { className: 'mono-label' }, 'Pool wording check (either trigger flags the pool)'),
      el(
        'div',
        { className: 'diag-bar' },
        el(
          'span',
          { className: `status-pill ${pool.verdict === 'fail' ? 'pill-fail' : 'pill-pass'}` },
          pool.verdict === 'fail' ? 'Repeated wording' : 'Varied wording'
        ),
        el('span', { className: 'mono-meta' }, 'This demo checks repeated wording.')
      ),
      triggerList,
      el('span', { className: 'mono-label' }, 'Pairwise bigram overlap (stems + choices)'),
      table
    );

    return el('div', {}, renderCaseHeader(specimen), el('div', { className: 'case-body' }, left, right));
  }

  function renderSandbox() {
    const rightMount = el('div', { className: 'case-right', id: 'sandbox-results' });
    const sbFeedbackMount = el('div', {});
    const siblingCalloutMount = el('div', {});
    const siblingEditorMount = el('div', {});
    const headerPill = el('span', { className: 'status-pill pill-warn' }, '');
    const statusLine = el('span', { className: 'mono-meta', role: 'status', 'aria-live': 'polite' }, state.sandboxStatusMsg);
    const liveOutcomeText = el(
      'span',
      { className: 'live-status-text', role: 'status', 'aria-live': 'polite', dataset: { testid: 'sandbox-live-status' } },
      ''
    );

    const errorSlots = new Map();
    const inputRefs = new Map();
    let lastOutcomeAnnouncement = '';
    let latestSandboxAudit = null;
    let lastRenderedSandboxAudit = null;

    function clearStatus() {
      if (state.sandboxStatusMsg) {
        state.sandboxStatusMsg = '';
        statusLine.textContent = '';
      }
    }

    function renderSiblingEditor({ open = false } = {}) {
      clear(siblingEditorMount);
      const hasSibling = Boolean(state.sandboxItem.siblings?.length);
      if (!hasSibling) {
        siblingEditorMount.appendChild(
          el(
            'div',
            { className: 'toolbar-actions' },
            el(
              'button',
              {
                type: 'button',
                className: 'btn',
                dataset: { testid: 'btn-attach-sibling' },
                onClick: () => {
                  const key = String(state.sandboxItem.correctKey || 'A').toUpperCase();
                  const altKey = OPTION_KEYS.find((k) => k !== key) || 'B';
                  state.sandboxItem.siblings = [
                    {
                      id: 'CUSTOM-SIBLING',
                      stem: state.sandboxItem.stem || 'According to the passage, which statement is supported?',
                      passage: state.sandboxItem.passage || '',
                      options: { ...(state.sandboxItem.options || { A: '', B: '', C: '', D: '' }) },
                      correctKey: altKey,
                      rationale: state.sandboxItem.rationale || `Choice ${altKey} is correct.`,
                      feedback: {},
                    },
                  ];
                  lastRenderedSandboxAudit = null;
                  clearStatus();
                  renderSiblingEditor({ open: true });
                  refreshSandboxAudit();
                },
              },
              'Attach sibling item'
            )
          )
        );
        return;
      }

      const sib = state.sandboxItem.siblings[0];
      const sibStemTa = el('textarea', {
        className: 'input-area-sm',
        id: 'sb-sib-stem',
        rows: '2',
        spellcheck: 'false',
        value: sib.stem || '',
        onInput: (e) => {
          sib.stem = e.target.value;
          autoSizeTextarea(e.target);
          lastRenderedSandboxAudit = null;
          clearStatus();
          refreshSandboxAudit();
        },
      });
      const sibKeySel = el(
        'select',
        {
          className: 'input-select',
          id: 'sb-sib-key',
          onChange: (e) => {
            sib.correctKey = e.target.value;
            lastRenderedSandboxAudit = null;
            clearStatus();
            refreshSandboxAudit();
          },
        },
        [...VALID_KEYS].map((k) => el('option', { value: k }, `Choice ${k}`))
      );
      sibKeySel.value = String(sib.correctKey || 'A').toUpperCase();

      const sibOptGrid = el('div', { className: 'field-row-2' });
      for (const k of OPTION_KEYS) {
        const optTa = el('textarea', {
          className: 'input-area-sm',
          id: `sb-sib-opt-${k}`,
          rows: '2',
          spellcheck: 'false',
          value: sib.options?.[k] || '',
          onInput: (e) => {
            if (!sib.options) sib.options = {};
            sib.options[k] = e.target.value;
            autoSizeTextarea(e.target);
            lastRenderedSandboxAudit = null;
            clearStatus();
            refreshSandboxAudit();
          },
        });
        sibOptGrid.appendChild(
          el(
            'div',
            { className: 'field-wrap' },
            el('label', { className: 'field-label', for: `sb-sib-opt-${k}` }, `Sibling Option ${k}`),
            optTa
          )
        );
      }

      const sibRatTa = el('textarea', {
        className: 'input-area-sm',
        id: 'sb-sib-rationale',
        rows: '2',
        spellcheck: 'false',
        value: sib.rationale || '',
        onInput: (e) => {
          sib.rationale = e.target.value;
          autoSizeTextarea(e.target);
          lastRenderedSandboxAudit = null;
          clearStatus();
          refreshSandboxAudit();
        },
      });

      const removeBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn',
          dataset: { testid: 'btn-remove-sibling' },
          onClick: () => {
            state.sandboxItem.siblings = [];
            lastRenderedSandboxAudit = null;
            clearStatus();
            renderSiblingEditor();
            refreshSandboxAudit();
          },
        },
        'Remove sibling'
      );

      siblingEditorMount.appendChild(
        el(
          'details',
          { className: 'checks-disclosure', open: open ? true : undefined, dataset: { testid: 'sandbox-sibling-editor' } },
          el('summary', {}, `Edit attached sibling item (${sib.id || 'sibling'})`),
          el(
            'div',
            { className: 'field-grid', style: 'margin-top:0.75rem' },
            el(
              'div',
              { className: 'field-wrap' },
              el('label', { className: 'field-label', for: 'sb-sib-stem' }, 'Sibling question stem'),
              sibStemTa
            ),
            el(
              'div',
              { className: 'field-wrap' },
              el('label', { className: 'field-label', for: 'sb-sib-key' }, 'Sibling keyed answer'),
              sibKeySel
            ),
            sibOptGrid,
            el(
              'div',
              { className: 'field-wrap' },
              el('label', { className: 'field-label', for: 'sb-sib-rationale' }, 'Sibling rationale (must quote shared span)'),
              sibRatTa
            ),
            el('div', { className: 'toolbar-actions' }, removeBtn)
          )
        )
      );
      siblingEditorMount.querySelectorAll('textarea').forEach((ta) => autoSizeTextarea(ta));
    }

    function refreshSandboxAudit() {
      const audit = runDeterministicAudit(state.sandboxItem);
      latestSandboxAudit = audit;
      const unchanged = sameAuditRender(lastRenderedSandboxAudit, audit);

      if (!unchanged) {
        lastRenderedSandboxAudit = audit;
        const fieldErrorMap = mapChecksToFields(audit, new Set(errorSlots.keys()));
        renderFieldErrorNodes(errorSlots, fieldErrorMap, inputRefs);
        clear(rightMount);

        const copyBtn = el(
          'button',
          {
            type: 'button',
            className: 'btn',
            dataset: { testid: 'btn-copy-receipt' },
            onClick: async () => {
              const freshAudit = runDeterministicAudit(state.sandboxItem, { bypassCache: true });
              const payload = JSON.stringify(
                { item: sanitizeItemForExport(state.sandboxItem), audit: freshAudit },
                null,
                2
              );
              try {
                await navigator.clipboard.writeText(payload);
                state.sandboxStatusMsg = `JSON copied (${freshAudit.elapsedMs.toFixed(2)} ms uncached).`;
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
              const freshAudit = runDeterministicAudit(state.sandboxItem, { bypassCache: true });
              const payload = JSON.stringify(
                { item: sanitizeItemForExport(state.sandboxItem), audit: freshAudit },
                null,
                2
              );
              const blob = new Blob([payload], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = el('a', { href: url, download: `${state.sandboxItem.id || 'item'}-qc-results.json` });
              document.body.appendChild(a);
              a.click();
              a.remove();
              URL.revokeObjectURL(url);
              state.sandboxStatusMsg = `Downloaded JSON (${freshAudit.elapsedMs.toFixed(2)} ms uncached).`;
              statusLine.textContent = state.sandboxStatusMsg;
            },
          },
          'Download JSON'
        );

        rightMount.appendChild(
          el(
            'div',
            { className: 'toolbar' },
            el('span', { className: 'mono-label' }, 'Results'),
            el('div', { className: 'toolbar-actions' }, copyBtn, dlBtn)
          )
        );
        rightMount.appendChild(statusLine);
        rightMount.appendChild(renderCheckList(audit));

        const pill = verdictPill(audit);
        headerPill.className = `status-pill ${pill.cls}`;
        headerPill.textContent = pill.text;

        const announcement =
          audit.failedCount > 0
            ? `${audit.failedCount} of ${audit.totalChecks} checks failed.`
            : audit.skippedCount > 0
              ? `Structural pass: ${audit.passedCount} passed, ${audit.skippedCount} skipped of ${audit.totalChecks} (factual truth not checked locally).`
              : `Structural pass: all ${audit.passedCount}/${audit.totalChecks} checks passed (factual truth not checked locally).`;
        if (announcement !== lastOutcomeAnnouncement) {
          liveOutcomeText.textContent = announcement;
          lastOutcomeAnnouncement = announcement;
        }
      }

      if (siblingCalloutMount.firstChild || state.sandboxItem.siblings?.length) {
        clear(siblingCalloutMount);
      }
      if (state.sandboxItem.siblings?.length) {
        const sib = state.sandboxItem.siblings[0];
        const primaryKey = String(state.sandboxItem.correctKey || '').toUpperCase();
        const primaryKeyText = String(state.sandboxItem.options?.[primaryKey] || '').trim();
        const sibKey = String(sib.correctKey || '').toUpperCase();
        const sibKeyText = String(sib.options?.[sibKey] || '').trim();
        const det07 = audit.checks.find((c) => c.id === 'DET-07');
        const det08 = audit.checks.find((c) => c.id === 'DET-08');

        if (det07?.status === 'skip') {
          siblingCalloutMount.appendChild(
            el(
              'div',
              { className: 'panel-box', dataset: { testid: 'sandbox-sibling-box' } },
              el('span', { className: 'mono-label' }, `Sibling check skipped · ${sib.id}`),
              el('p', { className: 'check-detail' }, `Sibling stem: ${sib.stem}`),
              el(
                'p',
                { className: 'check-detail' },
                `No shared quoted passage span found between this item and ${sib.id}.`
              )
            )
          );
        } else if (det07?.status === 'pass' && det08?.status === 'pass') {
          siblingCalloutMount.appendChild(
            el(
              'div',
              { className: 'resolved-box', dataset: { testid: 'sandbox-sibling-box' } },
              el('span', { className: 'mono-label', style: 'color: var(--pass)' }, `No conflict detected · ${sib.id}`),
              el('p', { className: 'check-detail' }, `Sibling stem: ${sib.stem}`),
              el(
                'p',
                { className: 'check-detail' },
                `This item keys Choice ${primaryKey} ("${primaryKeyText}"); ${sib.id} keys Choice ${sibKey} ("${sibKeyText}").`
              )
            )
          );
        } else {
          siblingCalloutMount.appendChild(
            el(
              'div',
              { className: 'conflict-box', dataset: { testid: 'sandbox-sibling-box' } },
              el('span', { className: 'mono-label', style: 'color: var(--fail)' }, `Attached sibling · ${sib.id}`),
              el('p', { className: 'check-detail' }, `Sibling stem: ${sib.stem}`),
              el(
                'p',
                { className: 'check-detail' },
                `This item keys Choice ${primaryKey} ("${primaryKeyText}") vs. ${sib.id} Choice ${sibKey} ("${sibKeyText}"). Reconcile the keyed answer and rationale above to clear the conflict.`
              )
            )
          );
        }
      }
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
          el('span', {}, 'Live in browser')
        ),
        el('h3', { className: 'case-headline' }, 'Edit a four-choice question. Checks run on this device.'),
        el(
          'p',
          { className: 'case-why' },
          'Load an example or edit the fields below to test all nine checks locally. Nothing leaves this tab.'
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
        const suffix = count === 0 ? '0 failed' : `${count} failed`;
        return el(
          'button',
          {
            type: 'button',
            className: 'btn',
            dataset: { testid: `preset-${key}` },
            onClick: () => {
              state.sandboxItem = deepClone(tpl.item);
              state.sandboxStatusMsg = `Loaded ${tpl.label} (${suffix}).`;
              renderStage();
              stageRoot.querySelector(`[data-testid="preset-${key}"]`)?.focus();
            },
          },
          `${tpl.label} (${suffix})`
        );
      })
    );
    form.appendChild(presetBar);

    form.appendChild(
      el(
        'div',
        { className: 'live-status-bar' },
        liveOutcomeText,
        el('a', { className: 'jump-results-link', href: '#sandbox-results' }, 'See all checks')
      )
    );

    const addField = (parent, fieldKey, labelText, inputEl) => {
      const errId = `sb-err-${fieldKey}`;
      const errNode = el('p', { className: 'field-error', id: errId, hidden: true }, '');
      errorSlots.set(fieldKey, errNode);
      inputRefs.set(fieldKey, inputEl);
      parent.appendChild(
        el(
          'div',
          { className: 'field-wrap' },
          el('label', { className: 'field-label', for: inputEl.id }, labelText),
          inputEl,
          errNode
        )
      );
    };

    const sbStemTa = el('textarea', {
      className: 'input-area',
      id: 'sb-stem',
      spellcheck: 'false',
      value: state.sandboxItem.stem,
      onInput: (e) => {
        state.sandboxItem.stem = e.target.value;
        autoSizeTextarea(e.target);
        clearStatus();
        refreshSandboxAudit();
      },
    });
    addField(form, 'stem', 'Question stem', sbStemTa);

    const sbPassageTa = el('textarea', {
      className: 'input-area',
      id: 'sb-passage',
      spellcheck: 'false',
      placeholder: 'Optional passage or excerpt for quote and passage-reference checks.',
      value: state.sandboxItem.passage || '',
      onInput: (e) => {
        state.sandboxItem.passage = e.target.value;
        if (Array.isArray(state.sandboxItem.siblings)) {
          for (const sib of state.sandboxItem.siblings) {
            if (sib && typeof sib === 'object') sib.passage = e.target.value;
          }
        }
        autoSizeTextarea(e.target);
        clearStatus();
        refreshSandboxAudit();
      },
    });
    addField(form, 'passage', 'Passage excerpt', sbPassageTa);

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
    const visualErr = el('p', { className: 'field-error', id: 'sb-err-visual', hidden: true }, '');
    errorSlots.set('visual', visualErr);
    inputRefs.set('visual', sbVisualCheck);

    form.appendChild(
      el(
        'div',
        { className: 'field-wrap' },
        el(
          'label',
          { className: 'toggle-row', for: 'sb-has-visual' },
          sbVisualCheck,
          el(
            'span',
            { className: 'toggle-copy' },
            el('strong', {}, 'Self-reported: figure or graph attached'),
            el('small', {}, 'Check only when a separate chart, diagram, or image accompanies this item.')
          )
        ),
        visualErr
      )
    );

    const keySel = el(
      'select',
      {
        className: 'input-select',
        id: 'sb-key',
        onChange: (e) => {
          state.sandboxItem.correctKey = e.target.value;
          lastRenderedSandboxAudit = null;
          clearStatus();
          renderFeedbackFields(
            sbFeedbackMount,
            state.sandboxItem,
            'sb',
            () => {
              clearStatus();
              refreshSandboxAudit();
            },
            errorSlots,
            inputRefs
          );
          refreshSandboxAudit();
        },
      },
      [...VALID_KEYS].map((k) => el('option', { value: k }, `Choice ${k}`))
    );
    keySel.value = state.sandboxItem.correctKey;
    addField(form, 'key', 'Keyed answer', keySel);

    const sbOptGrid = el('div', { className: 'field-row-2' });
    for (const k of OPTION_KEYS) {
      const optTa = el('textarea', {
        className: 'input-area-sm',
        id: `sb-opt-${k}`,
        rows: '2',
        spellcheck: 'false',
        value: state.sandboxItem.options?.[k] || '',
        onInput: (e) => {
          state.sandboxItem.options[k] = e.target.value;
          autoSizeTextarea(e.target);
          clearStatus();
          refreshSandboxAudit();
        },
      });
      addField(sbOptGrid, `opt-${k}`, `Option ${k}`, optTa);
    }
    form.appendChild(sbOptGrid);

    const sbRatTa = el('textarea', {
      className: 'input-area',
      id: 'sb-rationale',
      spellcheck: 'false',
      value: state.sandboxItem.rationale || '',
      onInput: (e) => {
        state.sandboxItem.rationale = e.target.value;
        autoSizeTextarea(e.target);
        clearStatus();
        refreshSandboxAudit();
      },
    });
    addField(form, 'rationale', 'Answer rationale', sbRatTa);

    renderFeedbackFields(
      sbFeedbackMount,
      state.sandboxItem,
      'sb',
      () => {
        clearStatus();
        refreshSandboxAudit();
      },
      errorSlots,
      inputRefs
    );
    form.appendChild(sbFeedbackMount);
    form.appendChild(siblingCalloutMount);
    renderSiblingEditor();
    form.appendChild(siblingEditorMount);

    refreshSandboxAudit();
    return el(
      'div',
      {},
      header,
      el('div', { className: 'case-body' }, el('div', { className: 'case-left' }, form), rightMount)
    );
  }

  function renderDocumentVerifier() {
    const rightMount = el('div', { className: 'case-right', id: 'doc-verifier-results' });
    const headerPill = el('span', { className: 'status-pill pill-fail' }, '');
    const statusLine = el(
      'span',
      { className: 'mono-meta', role: 'status', 'aria-live': 'polite', dataset: { testid: 'doc-status-line' } },
      state.docStatusMsg
    );
    const liveStatus = el(
      'span',
      { className: 'live-status-text', role: 'status', 'aria-live': 'polite', dataset: { testid: 'doc-live-status' } },
      ''
    );

    const activePreset = DOCUMENT_VERIFIER_PRESETS[state.docPresetId] || DOCUMENT_VERIFIER_PRESETS.clinical;

    function refreshDocAudit() {
      const audit = verifyDocumentClaims(state.docSource, state.docDraft);
      const pill = verdictPill(audit);
      headerPill.className = `status-pill ${pill.cls}`;
      headerPill.textContent = pill.text;

      liveStatus.textContent =
        audit.failedCount > 0
          ? `${audit.failedCount} of ${audit.totalChecks} checks failed.`
          : `Structural pass: ${audit.passedCount} passed, ${audit.skippedCount} skipped of ${audit.totalChecks} (semantic truth not checked locally).`;

      clear(rightMount);

      const copyBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn',
          dataset: { testid: 'btn-doc-copy-json' },
          onClick: async () => {
            const fresh = verifyDocumentClaims(state.docSource, state.docDraft);
            const payload = JSON.stringify(
              { preset: state.docPresetId, source: state.docSource, draft: state.docDraft, audit: fresh },
              null,
              2
            );
            try {
              await navigator.clipboard.writeText(payload);
              state.docStatusMsg = `JSON copied (${fresh.elapsedMs.toFixed(2)} ms).`;
              statusLine.textContent = state.docStatusMsg;
            } catch {
              state.docStatusMsg = 'Clipboard blocked. Use Download JSON.';
              statusLine.textContent = state.docStatusMsg;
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
            const fresh = verifyDocumentClaims(state.docSource, state.docDraft);
            const payload = JSON.stringify(
              { preset: state.docPresetId, source: state.docSource, draft: state.docDraft, audit: fresh },
              null,
              2
            );
            const blob = new Blob([payload], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = el('a', { href: url, download: `document-claim-${state.docPresetId}-qc.json` });
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            state.docStatusMsg = `Downloaded JSON (${fresh.elapsedMs.toFixed(2)} ms).`;
            statusLine.textContent = state.docStatusMsg;
          },
        },
        'Download JSON'
      );

      rightMount.appendChild(
        el(
          'div',
          { className: 'toolbar' },
          el('span', { className: 'mono-label' }, 'Verification results'),
          el('div', { className: 'toolbar-actions' }, copyBtn, dlBtn)
        )
      );
      rightMount.appendChild(statusLine);
      rightMount.appendChild(renderCheckList(audit));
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
          el('span', {}, 'Non-MCQ document verifier'),
          el('span', {}, 'Live in browser')
        ),
        el('h3', { className: 'case-headline' }, 'Verify any draft summary against its source document. No options, no exam schema.'),
        el(
          'p',
          { className: 'case-why' },
          'The same linear Aho-Corasick matcher catches negation-truncated quotes ("co-administer apixaban" vs. "Do not co-administer apixaban"), dosage/timeframe/dollar drift, and leaked placeholders in clinical, fintech, and legal prose.'
        )
      ),
      headerPill
    );

    const presetButtons = Object.values(DOCUMENT_VERIFIER_PRESETS).map((preset) => {
      const fails = verifyDocumentClaims(preset.source, preset.draft).failedCount;
      const isActive = state.docPresetId === preset.id;
      return el(
        'button',
        {
          type: 'button',
          className: `btn ${isActive ? 'btn-active-preset' : ''}`,
          dataset: { testid: `doc-preset-${preset.id}` },
          onClick: () => {
            state.docPresetId = preset.id;
            state.docSource = preset.source;
            state.docDraft = preset.draft;
            state.docSavedDraft = null;
            state.docViewingFixed = false;
            state.docStatusMsg = `Loaded ${preset.label} (${fails} failed).`;
            syncUrlState();
            renderStage();
            stageRoot.querySelector(`[data-testid="doc-preset-${preset.id}"]`)?.focus();
          },
        },
        `${preset.label} (${fails} failed)`
      );
    });

    const toggleFixBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary',
        dataset: { testid: 'btn-doc-toggle-fix' },
        onClick: () => {
          if (!state.docViewingFixed) {
            state.docSavedDraft = state.docDraft;
            state.docDraft = activePreset.fixedDraft;
            state.docViewingFixed = true;
            state.docStatusMsg = 'Loaded corrected draft. Your draft stays in this tab until you reload.';
          } else {
            state.docDraft = state.docSavedDraft ?? activePreset.draft;
            state.docViewingFixed = false;
            state.docStatusMsg = 'Restored your draft.';
          }
          renderStage();
          stageRoot.querySelector('[data-testid="btn-doc-toggle-fix"]')?.focus();
        },
      },
      state.docViewingFixed ? 'Restore my draft' : 'Load corrected draft'
    );

    const sourceTa = el('textarea', {
      className: 'input-area',
      id: 'doc-source-input',
      rows: '4',
      spellcheck: 'false',
      value: state.docSource,
      onInput: (e) => {
        state.docSource = e.target.value;
        state.docStatusMsg = '';
        statusLine.textContent = '';
        autoSizeTextarea(e.target);
        refreshDocAudit();
      },
    });

    const draftTa = el('textarea', {
      className: 'input-area',
      id: 'doc-draft-input',
      rows: '4',
      spellcheck: 'false',
      value: state.docDraft,
      onInput: (e) => {
        state.docDraft = e.target.value;
        state.docStatusMsg = '';
        statusLine.textContent = '';
        autoSizeTextarea(e.target);
        refreshDocAudit();
      },
    });

    const form = el(
      'div',
      { className: 'field-grid' },
      el('div', { className: 'toolbar-actions' }, ...presetButtons, toggleFixBtn),
      el(
        'div',
        { className: 'live-status-bar' },
        liveStatus,
        el('a', { className: 'jump-results-link', href: '#doc-verifier-results' }, 'See all checks')
      ),
      el(
        'div',
        { className: 'field-wrap' },
        el('label', { className: 'field-label', for: 'doc-source-input' }, 'Source document (policy, discharge order, or contract clause)'),
        sourceTa
      ),
      el(
        'div',
        { className: 'field-wrap' },
        el('label', { className: 'field-label', for: 'doc-draft-input' }, 'Draft summary or generated memo (checks quotes, negation, numbers, placeholders)'),
        draftTa
      )
    );

    refreshDocAudit();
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
    } else if (state.activeTab === 'document-verifier') {
      stageRoot.appendChild(renderDocumentVerifier());
    } else {
      const specimen = SPECIMENS.find((s) => s.id === state.activeTab) || SPECIMENS[0];
      if (specimen.id === 'case-04-editable') {
        stageRoot.appendChild(renderEditableWorkbench(specimen));
      } else if (specimen.id === 'case-01-contradiction') {
        stageRoot.appendChild(renderCase01(specimen));
      } else if (specimen.id === 'case-03-blindsolve') {
        stageRoot.appendChild(renderCase03(specimen));
      } else if (specimen.id === 'case-05-monoculture') {
        stageRoot.appendChild(renderCase05(specimen));
      }
    }
    stageRoot.querySelectorAll('textarea').forEach((ta) => {
      autoSizeTextarea(ta);
    });
  }

  renderStage();
  return { selectTab };
}
