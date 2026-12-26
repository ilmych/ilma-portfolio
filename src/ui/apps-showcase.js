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

    const pillCls =
      res.verdict === 'pass'
        ? 'pill-pass'
        : res.verdict === 'fail'
          ? 'pill-fail'
          : 'pill-warn';

    rightMount.appendChild(
      el(
        'div',
        { className: 'toolbar' },
        el('span', { className: 'mono-label' }, 'Live hybrid routing'),
        el('span', { className: 'mono-meta' }, 'Local browser engine')
      )
    );

    rightMount.appendChild(
      el(
        'div',
        { className: 'diag-bar', role: 'status', 'aria-live': 'polite' },
        el('span', { className: `status-pill ${pillCls}`, dataset: { testid: 'hybrid-verdict-stamp' } }, res.badge),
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
      rightMount.appendChild(el('span', { className: 'mono-label' }, 'LLM escalation payload'));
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
        className: 'btn',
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
      { className: 'toolbar' },
      el('span', { className: 'mono-label' }, `Try the hybrid grader · ${HYBRID_GRADER_PROMPT.taskLabel}`)
    ),
    el('div', { className: 'hybrid-source' }, HYBRID_GRADER_PROMPT.sourceSentence),
    el('p', { className: 'check-detail', style: 'margin:0' }, HYBRID_GRADER_PROMPT.instruction),
    el('div', { className: 'toolbar-actions' }, presetButtons),
    el(
      'div',
      {},
      el('label', { className: 'field-label', for: 'hybrid-input' }, 'Candidate revision (grades live as you type)'),
      inputArea
    )
  );

  renderResult(inputArea.value);
  return el('div', { className: 'hybrid-box' }, left, rightMount);
}

export function mountAppsShowcase(root) {
  if (!root) return;
  clear(root);

  for (const app of APPLICATIONS_BUILT) {
    const pointsList = el(
      'ul',
      { className: 'app-points' },
      app.points.map((pt) => el('li', {}, pt))
    );

    const appshotFigure = app.appshot
      ? el(
          'figure',
          { className: 'app-shot-figure' },
          el(
            'a',
            {
              className: 'app-shot-link',
              href: app.appshot.src,
              target: '_blank',
              rel: 'noopener noreferrer',
              'aria-label': `Open full-size preview for ${app.title}`,
            },
            el('img', {
              className: 'app-shot-img',
              src: app.appshot.src,
              alt: app.appshot.alt,
              width: '680',
              height: '390',
              decoding: 'async',
            })
          ),
          el(
            'figcaption',
            { className: 'app-shot-caption' },
            el('span', {}, app.appshot.caption),
            el(
              'a',
              {
                className: 'shot-open-link',
                href: app.appshot.src,
                target: '_blank',
                rel: 'noopener noreferrer',
              },
              'Open full size ↗'
            )
          )
        )
      : null;

    const entry = el(
      'article',
      { className: 'app-entry', id: app.id },
      el(
        'div',
        { className: 'app-copy' },
        el(
          'div',
          { className: 'app-head-row' },
          el('h3', { className: 'app-title' }, app.title),
          el('span', { className: 'app-stack' }, app.stack)
        ),
        el('p', { className: 'app-summary' }, app.summary),
        pointsList
      ),
      appshotFigure,
      app.hasLiveHybridGrader ? buildHybridGraderWidget() : null
    );

    root.appendChild(entry);
  }
}
