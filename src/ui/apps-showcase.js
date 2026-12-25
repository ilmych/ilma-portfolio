import { APPLICATIONS_BUILT } from '../data/specimens.js';
import { HYBRID_GRADER_PROMPT, gradeHybridResponse } from '../engine/hybrid-grader.js';
import { clear, el } from './dom.js';

function buildHybridGraderWidget() {
  const rightMount = el('div', { className: 'hybrid-right' });

  const inputArea = el('textarea', {
    className: 'input-area',
    id: 'hybrid-input',
    value: HYBRID_GRADER_PROMPT.presets[0].text,
  });

  function renderResult(text) {
    const res = gradeHybridResponse(text);
    clear(rightMount);

    const stampCls =
      res.verdict === 'pass'
        ? 'stamp-sage'
        : res.verdict === 'fail'
          ? 'stamp-fail'
          : 'stamp-brass';

    rightMount.appendChild(
      el(
        'div',
        { className: 'editor-toolbar' },
        el('span', { className: 'mono-label' }, 'LIVE HYBRID ROUTING DECISION'),
        el('span', { className: 'mode-tag mode-tag-live' }, 'Live in-browser engine')
      )
    );

    rightMount.appendChild(
      el(
        'div',
        { className: 'diag-summary', role: 'status', 'aria-live': 'polite' },
        el('span', { className: `stamp ${stampCls}`, dataset: { testid: 'hybrid-verdict-stamp' } }, res.badge),
        el(
          'div',
          { className: 'diag-metrics' },
          el('span', {}, `${res.elapsedMs} ms`),
          el('span', {}, `${res.llmTokens} LLM tokens`),
          el('span', {}, res.costUsd === 0 ? '$0.00' : `~$${res.costUsd.toFixed(3)}`)
        )
      )
    );

    rightMount.appendChild(
      el(
        'div',
        { className: `check-row ${res.verdict === 'fail' ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('span', { className: 'check-id' }, res.ruleId),
          el('span', { className: 'check-name' }, res.headline)
        ),
        el('p', { className: 'check-detail' }, res.detail)
      )
    );

    if (res.rubricPayload) {
      rightMount.appendChild(el('span', { className: 'mono-label' }, 'LLM ESCALATION PAYLOAD PREVIEW'));
      rightMount.appendChild(
        el('pre', { className: 'hybrid-payload' }, JSON.stringify(res.rubricPayload, null, 2))
      );
    }
  }

  inputArea.addEventListener('input', (e) => {
    renderResult(e.target.value);
  });

  const presetButtons = HYBRID_GRADER_PROMPT.presets.map((preset) =>
    el(
      'button',
      {
        type: 'button',
        className: 'btn btn-ghost btn-sm',
        dataset: { testid: `hybrid-preset-${preset.id}` },
        onClick: (e) => {
          inputArea.value = preset.text;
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
    el(
      'div',
      { className: 'editor-toolbar' },
      el('span', { className: 'mono-label' }, `TRY THE HYBRID GRADER · ${HYBRID_GRADER_PROMPT.taskLabel}`)
    ),
    el('div', { className: 'hybrid-source' }, HYBRID_GRADER_PROMPT.sourceSentence),
    el('p', { className: 'check-detail', style: 'margin:0' }, HYBRID_GRADER_PROMPT.instruction),
    el('div', { className: 'editor-actions' }, presetButtons),
    el(
      'div',
      {},
      el('label', { className: 'field-label', for: 'hybrid-input' }, 'Candidate revision (grades live as you type)'),
      inputArea
    )
  );

  renderResult(inputArea.value);
  return el('div', { className: 'hybrid-widget' }, left, rightMount);
}

export function mountAppsShowcase(root) {
  if (!root) return;
  clear(root);

  for (const app of APPLICATIONS_BUILT) {
    const isPrototype = /prototype/i.test(app.status);
    const detailsGrid = el(
      'div',
      { className: `app-details-grid ${app.details.length === 2 ? 'cols-2' : ''}` },
      app.details.map((d) =>
        el(
          'div',
          { className: 'app-detail-cell' },
          el('span', { className: 'case-row-label' }, d.label),
          el('p', {}, d.text)
        )
      )
    );

    const appshotFigure = app.appshot
      ? el(
          'figure',
          { className: 'app-shot-frame' },
          el(
            'div',
            { className: 'app-shot-matte' },
            el('img', {
              className: 'app-shot-img',
              src: app.appshot.src,
              alt: app.appshot.alt,
              width: '640',
              height: '380',
              decoding: 'async',
            })
          ),
          el('figcaption', { className: 'app-shot-caption' }, app.appshot.caption)
        )
      : null;

    const card = el(
      'article',
      { className: 'app-card', id: app.id },
      el(
        'div',
        { className: 'app-head' },
        el(
          'div',
          {},
          el(
            'div',
            { className: 'app-head-meta' },
            el('span', { className: 'case-tag' }, app.index),
            el('span', { className: `mode-tag ${isPrototype ? 'mode-tag-replay' : 'mode-tag-live'}` }, app.status),
            el('span', { className: 'mono-meta' }, app.stack)
          ),
          el('h3', { className: 'app-title' }, app.title),
          el('p', { className: 'app-summary' }, app.summary)
        )
      ),
      appshotFigure,
      detailsGrid,
      app.hasLiveHybridGrader ? buildHybridGraderWidget() : null
    );

    root.appendChild(card);
  }
}
