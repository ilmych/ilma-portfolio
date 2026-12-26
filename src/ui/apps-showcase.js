import { APPLICATIONS_BUILT } from '../data/specimens.js';
import { HYBRID_GRADER_PROMPT, gradeHybridResponse } from '../engine/hybrid-grader.js';
import { clear, el } from './dom.js';

function buildHybridGraderWidget() {
  const verdictPillEl = el(
    'span',
    { className: 'status-pill', role: 'status', 'aria-live': 'polite', dataset: { testid: 'hybrid-verdict-stamp' } },
    ''
  );
  const metricsEl = el('div', { className: 'diag-metrics' });
  const diagBar = el('div', { className: 'diag-bar' }, verdictPillEl, metricsEl);
  const detailMount = el('div', { className: 'field-grid' });
  const rightMount = el(
    'div',
    { className: 'hybrid-right' },
    el(
      'div',
      { className: 'toolbar' },
      el('span', { className: 'mono-label' }, 'Live hybrid routing'),
      el('span', { className: 'mono-meta' }, 'Local browser engine')
    ),
    diagBar,
    detailMount
  );

  const inputArea = el('textarea', {
    className: 'input-area',
    id: 'hybrid-input',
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
    clear(metricsEl);
    metricsEl.appendChild(el('span', {}, `${res.elapsedMs} ms`));
    metricsEl.appendChild(el('span', {}, `${res.llmTokens} LLM tokens`));
    metricsEl.appendChild(el('span', {}, res.costUsd === 0 ? '$0.00' : `~$${res.costUsd.toFixed(3)}`));

    clear(detailMount);
    detailMount.appendChild(
      el(
        'div',
        { className: `check-row ${res.verdict === 'fail' ? 'is-fail' : ''}` },
        el(
          'div',
          { className: 'check-row-head' },
          el('code', { className: 'check-id' }, res.ruleId),
          el('span', { className: 'check-name' }, res.headline)
        ),
        el('p', { className: 'check-detail' }, res.detail)
      )
    );

    if (res.rubricPayload) {
      detailMount.appendChild(el('span', { className: 'mono-label' }, 'LLM escalation payload'));
      detailMount.appendChild(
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
      el('span', { className: 'mono-label' }, `Try the hybrid grader (${HYBRID_GRADER_PROMPT.taskLabel.toLowerCase()})`)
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

  APPLICATIONS_BUILT.forEach((app, idx) => {
    const layoutCls = idx === 0 ? 'app-entry-wide' : idx === 1 ? 'app-entry-split' : 'app-entry-reverse';
    const pointsList = el(
      'ul',
      { className: 'app-points' },
      app.points.map((pt) => el('li', {}, pt))
    );

    const copyBlock = el(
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
              'aria-label': `Open full-size preview for ${app.title} (opens in new tab)`,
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
              'Full-size preview',
              el('span', { className: 'sr-only' }, ' (opens in new tab)')
            )
          )
        )
      : null;

    const mainBody =
      idx === 0
        ? [copyBlock, appshotFigure]
        : [el('div', { className: 'app-split' }, copyBlock, appshotFigure)];

    const entry = el(
      'article',
      { className: `app-entry ${layoutCls}`, id: app.id },
      ...mainBody,
      app.hasLiveHybridGrader ? buildHybridGraderWidget() : null
    );

    root.appendChild(entry);
  });
}
