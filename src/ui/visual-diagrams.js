import { svgEl } from './dom.js';

/**
 * Renders the Enzyme Catalysis Rate chart (Case 02: AP Science & Quantitative Reading).
 * Compact 280×205 viewBox with >=13.5px SVG labels so every text label renders >= 11px even on 320px phones.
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
      svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: '#b53826' })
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
        stroke: tick === 0 ? '#b4a792' : '#ece4d6',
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
          fill: '#5c564c',
          'font-family': 'JetBrains Mono, monospace',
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
    const fill = multimodalMode && isT4 ? 'rgba(181,56,38,0.22)' : '#dfd6c5';
    const stroke = multimodalMode && isT4 ? '#b53826' : '#7a7265';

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
          fill: multimodalMode && isT4 ? '#8c2718' : '#181715',
          'font-family': 'JetBrains Mono, monospace',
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
          fill: '#433e37',
          'font-family': 'JetBrains Mono, monospace',
          'font-size': '14',
          'font-weight': '600',
        },
        d.t
      )
    );
  });

  // Polyline across rendered bar tops
  const lineD = trials
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${d.cx} ${sy(d.rendered).toFixed(1)}`)
    .join(' ');
  svg.appendChild(
    svgEl('path', {
      d: lineD,
      fill: 'none',
      stroke: '#181715',
      'stroke-width': '2.2',
    })
  );
  trials.forEach((d) => {
    svg.appendChild(
      svgEl('circle', {
        cx: d.cx,
        cy: sy(d.rendered),
        r: 3.8,
        fill: multimodalMode && d.t === 'T4' ? '#b53826' : '#181715',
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
        fill: 'rgba(181,56,38,0.06)',
        stroke: '#b53826',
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
          fill: '#8c2718',
          'font-family': 'JetBrains Mono, monospace',
          'font-size': '13.5',
          'font-weight': '600',
          'data-svg-label': 'claimed-t4',
        },
        'CLAIMED 24'
      )
    );

    svg.appendChild(
      svgEl('line', {
        x1: 139,
        y1: sy(25.2),
        x2: 214,
        y2: sy(15.5),
        stroke: '#b53826',
        'stroke-width': '2.3',
        'marker-end': 'url(#chart-arrow-red)',
      })
    );
  }

  return svg;
}

/**
 * Renders the Calibration Lab Operating Curve SVG.
 * Compact 300×172 viewBox with >=13.5px SVG tick labels so every SVG label renders >= 11px even on 320px phones.
 * Header strip, Y-axis label, and X-axis label render in semantic HTML around this SVG.
 */
export function renderCalibrationChart(sim) {
  const W = 300;
  const H = 172;
  const pad = { top: 12, right: 12, bottom: 30, left: 50 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const peakFp = Math.max(...sim.curve.map((p) => p.fpPct), sim.falsePositivePct);
  const peakEsc = Math.max(...sim.curve.map((p) => p.escapePct), sim.escapeRatePct);

  const maxX = Math.max(12, Math.ceil((peakFp * 1.12) / 4) * 4);
  const maxY = Math.max(4, Math.ceil((peakEsc * 1.15) / 2) * 2);

  const sx = (val) => pad.left + (Math.min(maxX, Math.max(0, val)) / maxX) * plotW;
  const sy = (val) => pad.top + plotH - (Math.min(maxY, Math.max(0, val)) / maxY) * plotH;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Calibration operating curve showing ${sim.escapeRatePct}% defect escape rate at ${sim.falsePositivePct}% false-fail rate`,
  });

  // Safe zone band (Escape < 1.0%)
  const safeTop = sy(1.0);
  svg.appendChild(
    svgEl('rect', {
      x: pad.left,
      y: safeTop,
      width: plotW,
      height: pad.top + plotH - safeTop,
      fill: 'rgba(39, 99, 71, 0.085)',
    })
  );
  svg.appendChild(
    svgEl('line', {
      x1: pad.left,
      y1: safeTop,
      x2: pad.left + plotW,
      y2: safeTop,
      stroke: '#276347',
      'stroke-width': '1.2',
      'stroke-dasharray': '4 4',
    })
  );

  // Y gridlines
  const yTicks = 4;
  for (let i = 0; i <= yTicks; i += 1) {
    const val = (maxY / yTicks) * i;
    const y = sy(val);
    svg.appendChild(
      svgEl('line', {
        x1: pad.left,
        y1: y,
        x2: pad.left + plotW,
        y2: y,
        stroke: i === 0 ? '#b4a792' : '#e5ddc9',
        'stroke-width': '1',
      })
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x: pad.left - 7,
          y: y + 4.5,
          'text-anchor': 'end',
          fill: '#5c564c',
          'font-family': 'JetBrains Mono, monospace',
          'font-size': '13.5',
        },
        `${val.toFixed(1)}%`
      )
    );
  }

  // Exact integer X ticks
  const xTicks = 4;
  for (let i = 0; i <= xTicks; i += 1) {
    const val = (maxX / xTicks) * i;
    const x = sx(val);
    svg.appendChild(
      svgEl('line', {
        x1: x,
        y1: pad.top + plotH,
        x2: x,
        y2: pad.top + plotH + 4,
        stroke: '#b4a792',
        'stroke-width': '1',
      })
    );
    svg.appendChild(
      svgEl(
        'text',
        {
          x,
          y: pad.top + plotH + 22,
          'text-anchor': i === 0 ? 'start' : i === xTicks ? 'end' : 'middle',
          fill: '#5c564c',
          'font-family': 'JetBrains Mono, monospace',
          'font-size': '13.5',
        },
        `${val}%`
      )
    );
  }

  const pathD = sim.curve
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(pt.fpPct).toFixed(1)} ${sy(pt.escapePct).toFixed(1)}`)
    .join(' ');

  svg.appendChild(
    svgEl('path', {
      d: pathD,
      fill: 'none',
      stroke: '#181715',
      'stroke-width': '2.4',
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    })
  );

  // Operating point crosshairs and marker
  const cx = sx(sim.falsePositivePct);
  const cy = sy(sim.escapeRatePct);

  svg.appendChild(
    svgEl('line', {
      x1: cx,
      y1: cy,
      x2: cx,
      y2: pad.top + plotH,
      stroke: '#b53826',
      'stroke-width': '1.2',
      'stroke-dasharray': '3 3',
      'data-svg-line': 'cal-drop-v',
    })
  );
  svg.appendChild(
    svgEl('line', {
      x1: pad.left,
      y1: cy,
      x2: cx,
      y2: cy,
      stroke: '#b53826',
      'stroke-width': '1.2',
      'stroke-dasharray': '3 3',
      'data-svg-line': 'cal-drop-h',
    })
  );

  svg.appendChild(svgEl('circle', { cx, cy, r: 8.5, fill: 'rgba(181,56,38,0.18)', 'data-svg-marker': 'cal-op-dot' }));
  svg.appendChild(
    svgEl('circle', {
      cx,
      cy,
      r: 4.5,
      fill: '#b53826',
      stroke: '#fbf8f3',
      'stroke-width': '1.6',
    })
  );

  return svg;
}
