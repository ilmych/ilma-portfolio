import { svgEl } from './dom.js';

/**
 * Renders the Enzyme Catalysis Rate chart (Case 02: AP Science & Quantitative Reading)
 * using the page's Botanical Pine CSS palette tokens.
 * Compact 280x205 viewBox with >=13.5px SVG labels so every text label renders >= 11px even on 320px phones.
 */
export function renderEnzymeTrialChart(multimodalMode) {
  const svg = svgEl('svg', {
    viewBox: '0 0 280 205',
    role: 'img',
    'aria-label': multimodalMode
      ? 'Enzyme catalysis rate chart with multimodal verifier annotations flagging Trial 4 rendered at 11 micromoles per minute versus claimed 24 and downward Trial 2 to Trial 4 trend'
      : 'Enzyme catalysis rate chart showing Trial 1 at 14, Trial 2 at 22, Trial 3 at 16, and Trial 4 at 11 micromoles per minute',
  });

  const defs = svgEl('defs', {});
  defs.appendChild(
    svgEl(
      'marker',
      {
        id: 'chart-arrow-red',
        viewBox: '0 0 10 10',
        refX: '8',
        refY: '5',
        markerWidth: '6.5',
        markerHeight: '6.5',
        orient: 'auto-start-reverse',
      },
      svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: 'var(--fail)' })
    )
  );
  svg.appendChild(defs);

  const plotLeft = 36;
  const plotRight = 272;
  const plotTop = 28;
  const plotBottom = 172;
  const plotH = plotBottom - plotTop;
  const maxVal = 30;
  const sy = (val) => plotBottom - (val / maxVal) * plotH;

  for (const tick of [0, 10, 20, 30]) {
    const y = sy(tick);
    svg.appendChild(
      svgEl('line', {
        x1: plotLeft,
        y1: y,
        x2: plotRight,
        y2: y,
        stroke: tick === 0 ? 'var(--rule-strong)' : 'var(--rule)',
        'stroke-width': '1',
      })
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: plotLeft - 6,
          y: y + 4.5,
          'text-anchor': 'end',
          fill: 'var(--muted)',
          'font-family': 'var(--font-mono)',
          'font-size': '13.5',
        },
        `${tick}`
      )
    );
  }

  const trials = [
    { t: 'T1', rendered: 14, cx: 70 },
    { t: 'T2', rendered: 22, cx: 127 },
    { t: 'T3', rendered: 16, cx: 184 },
    { t: 'T4', rendered: 11, cx: 241 },
  ];

  const barW = 40;
  trials.forEach((d) => {
    const topY = sy(d.rendered);
    const barH = plotBottom - topY;
    const isT4 = d.t === 'T4';
    const fill = multimodalMode && isT4 ? 'var(--fail-row-tint)' : 'var(--paper-well)';
    const stroke = multimodalMode && isT4 ? 'var(--fail)' : 'var(--field-border)';

    svg.appendChild(
      svgEl('rect', {
        x: d.cx - barW / 2,
        y: topY,
        width: barW,
        height: barH,
        rx: 2.5,
        fill,
        stroke,
        'stroke-width': multimodalMode && isT4 ? '1.8' : '1.2',
      })
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: d.cx,
          y: topY + 21,
          'text-anchor': 'middle',
          fill: multimodalMode && isT4 ? 'var(--fail)' : 'var(--ink)',
          'font-family': 'var(--font-mono)',
          'font-size': '14',
          'font-weight': '600',
          'data-svg-label': `bar-${d.t}`,
        },
        `${d.rendered}`
      )
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: d.cx,
          y: plotBottom + 22,
          'text-anchor': 'middle',
          fill: 'var(--ink-2)',
          'font-family': 'var(--font-mono)',
          'font-size': '14',
          'font-weight': '600',
        },
        d.t
      )
    );
  });

  const lineD = trials
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${d.cx} ${sy(d.rendered).toFixed(1)}`)
    .join(' ');
  svg.appendChild(
    svgEl('path', {
      d: lineD,
      fill: 'none',
      stroke: 'var(--ink)',
      'stroke-width': '2.2',
    })
  );
  trials.forEach((d) => {
    svg.appendChild(
      svgEl('circle', {
        cx: d.cx,
        cy: sy(d.rendered),
        r: 3.8,
        fill: multimodalMode && d.t === 'T4' ? 'var(--fail)' : 'var(--ink)',
      })
    );
  });

  if (multimodalMode) {
    const claimedT4Y = sy(24);
    const renderedT4Y = sy(11);
    svg.appendChild(
      svgEl('rect', {
        x: 241 - barW / 2,
        y: claimedT4Y,
        width: barW,
        height: renderedT4Y - claimedT4Y,
        rx: 2.5,
        fill: 'var(--fail-bg)',
        stroke: 'var(--fail)',
        'stroke-width': '1.5',
        'stroke-dasharray': '4 3',
      })
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: 232,
          y: claimedT4Y - 12,
          'text-anchor': 'middle',
          fill: 'var(--fail)',
          'font-family': 'var(--font-mono)',
          'font-size': '13.5',
          'font-weight': '600',
          'data-svg-label': 'claimed-t4',
        },
        'Claimed 24'
      )
    );

    svg.appendChild(
      svgEl('line', {
        x1: 139,
        y1: sy(25.2),
        x2: 214,
        y2: sy(15.5),
        stroke: 'var(--fail)',
        'stroke-width': '2.3',
        'marker-end': 'url(#chart-arrow-red)',
      })
    );
  }

  return svg;
}
