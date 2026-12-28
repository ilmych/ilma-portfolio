import { HYBRID_GRADER_PROMPT, gradeHybridResponse } from '../engine/hybrid-grader.js';
import { clear, el } from './dom.js';

function autoSizeTextarea(ta) {
  if (!ta) return;
  const maxH = 320;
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

export function mountHybridGrader(root) {
  if (!root) return;
  clear(root);

  const verdictPillEl = el(
    'span',
    {
      className: 'status-pill',
      role: 'status',
      'aria-live': 'polite',
      dataset: { testid: 'hybrid-verdict-stamp' },
    },
    ''
  );
  const diagBar = el('div', { className: 'diag-bar' }, verdictPillEl);
  const detailMount = el('div', { className: 'field-grid' });
  const rightMount = el(
    'div',
    { className: 'hybrid-right' },
    el('span', { className: 'mono-label' }, 'Result'),
    diagBar,
    detailMount
  );

  const inputArea = el('textarea', {
    className: 'input-area',
    id: 'hybrid-input',
    rows: '2',
    value: HYBRID_GRADER_PROMPT.presets[0].text,
  });

  let lastBadgeKey = null;

  function renderResult(text) {
    const res = gradeHybridResponse(text);
    const pillCls =
      res.verdict === 'pass'
        ? 'pill-pass'
        : res.verdict === 'fail'
          ? 'pill-fail'
          : 'pill-warn';

    const badgeKey = `${res.verdict}:${res.ruleId}:${res.badge}`;
    if (badgeKey !== lastBadgeKey) {
      verdictPillEl.className = `status-pill ${pillCls}`;
      verdictPillEl.textContent = res.badge;
      lastBadgeKey = badgeKey;
    }

    clear(detailMount);
    detailMount.appendChild(
      el(
        'div',
        { className: `check-row ${res.verdict === 'fail' ? 'is-fail' : ''}` },
        el('span', { className: 'check-name' }, res.headline),
        el('p', { className: 'check-detail' }, res.detail)
      )
    );

    if (res.sampleRequest) {
      detailMount.appendChild(
        el(
          'details',
          { className: 'rule-details' },
          el('summary', {}, 'View sample request'),
          el('pre', { className: 'hybrid-payload' }, JSON.stringify(res.sampleRequest, null, 2))
        )
      );
    } else if (res.ruleId && res.verdict !== 'empty') {
      detailMount.appendChild(
        el(
          'details',
          { className: 'rule-details' },
          el('summary', {}, 'Rule details'),
          el(
            'p',
            { className: 'check-detail' },
            'Matched rule code: ',
            el('code', { className: 'check-id' }, res.ruleId)
          )
        )
      );
    }
  }

  inputArea.addEventListener('input', (e) => {
    autoSizeTextarea(e.target);
    renderResult(e.target.value);
  });

  const presetButtons = HYBRID_GRADER_PROMPT.presets.map((preset) =>
    el(
      'button',
      {
        type: 'button',
        className: 'btn',
        dataset: { testid: `hybrid-preset-${preset.id}` },
        onClick: (e) => {
          inputArea.value = preset.text;
          autoSizeTextarea(inputArea);
          renderResult(preset.text);
          e.currentTarget.focus();
        },
      },
      preset.label
    )
  );

  const left = el(
    'div',
    { className: 'hybrid-left' },
    el('span', { className: 'mono-label' }, `Try the rule checker (${HYBRID_GRADER_PROMPT.taskLabel.toLowerCase()})`),
    el('div', { className: 'hybrid-source' }, HYBRID_GRADER_PROMPT.sourceSentence),
    el('p', { className: 'check-detail', style: 'margin:0' }, HYBRID_GRADER_PROMPT.instruction),
    el('div', { className: 'toolbar-actions' }, presetButtons),
    el(
      'div',
      {},
      el('label', { className: 'field-label', for: 'hybrid-input' }, 'Your revision'),
      inputArea
    )
  );

  renderResult(inputArea.value);
  root.appendChild(el('div', { className: 'hybrid-box' }, left, rightMount));
  autoSizeTextarea(inputArea);
}
