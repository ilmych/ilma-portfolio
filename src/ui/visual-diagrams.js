import { ENZYME_TRIALS, getEnzymeChartSummary } from '../data/specimens.js';
import { svgEl } from './dom.js';

/**
 * Renders the enzyme catalysis trial chart dynamically from ENZYME_TRIALS (single source of truth).
 * All bar heights, overlay target, peak trend arrow, and accessible descriptions derive from the array.
 */
export function renderEnzymeTrialChart(withChartMode, { dark = false } = {}) {
  const summary = getEnzymeChartSummary(ENZYME_TRIALS);
  const lastIdx = ENZYME_TRIALS.length - 1;
  const peakIdx = ENZYME_TRIALS.indexOf(summary.peak);

  const palette = dark
    ? {
        gridZero: 'var(--pine-border-ui)',
        grid: 'var(--pine-rule)',
        axisText: 'var(--pine-ink-2)',
        barFill: 'var(--pine-chart-bar)',
        barStroke: 'var(--pine-border-ui)',
        barText: 'var(--pine-ink)',
        line: 'var(--pine-ink)',
        failStroke: 'var(--fail-on-dark)',
        failFill: 'var(--fail-on-dark-bg)',
        failDashedFill: 'var(--fail-on-dark-dash)',
        failText: 'var(--fail-on-dark)',
        markerId: 'chart-arrow-fail-dark',
      }
    : {
        gridZero: 'var(--rule-strong)',
        grid: 'var(--rule)',
        axisText: 'var(--muted)',
        barFill: 'var(--paper-well)',
        barStroke: 'var(--field-border)',
        barText: 'var(--ink)',
        line: 'var(--ink)',
        failStroke: 'var(--fail)',
        failFill: 'var(--fail-row-tint)',
        failDashedFill: 'var(--fail-bg)',
        failText: 'var(--fail)',
        markerId: 'chart-arrow-fail-light',
      };

  const trialReadings = ENZYME_TRIALS.map((d) => `${d.label} at ${d.drawn}`).join(', ');
  const svg = svgEl('svg', {
    viewBox: '0 0 280 206',
    role: 'img',
    'aria-label': withChartMode
      ? `Enzyme catalysis rate chart comparing claimed ${summary.last.label} value of ${summary.last.claimed} against drawn value of ${summary.last.drawn} micromoles per minute, peaking at ${summary.peak.label} (${summary.peak.drawn})`
      : `Enzyme catalysis rate chart showing ${trialReadings} micromoles per minute`,
  });

  const defs = svgEl('defs', {});
  defs.appendChild(
    svgEl(
      'marker',
      {
        id: palette.markerId,
        viewBox: '0 0 10 10',
        refX: '8',
        refY: '5',
        markerWidth: '6.5',
        markerHeight: '6.5',
        orient: 'auto-start-reverse',
      },
      svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: palette.failStroke })
    )
  );
  svg.appendChild(defs);

  const plotLeft = 36;
  const plotRight = 272;
  const plotTop = 28;
  const plotBottom = 172;
  const plotH = plotBottom - plotTop;
  const maxVal = Math.max(30, Math.ceil(Math.max(summary.claimedPeakVal, summary.peak.drawn) / 10) * 10);
  const sy = (val) => plotBottom - (val / maxVal) * plotH;

  for (const tick of [0, 10, 20, maxVal]) {
    const y = sy(tick);
    svg.appendChild(
      svgEl('line', {
        x1: plotLeft,
        y1: y,
        x2: plotRight,
        y2: y,
        stroke: tick === 0 ? palette.gridZero : palette.grid,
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
          fill: palette.axisText,
          'font-family': 'var(--font-mono)',
          'font-size': '13.5',
        },
        `${tick}`
      )
    );
  }

  const xCenters = ENZYME_TRIALS.map((_, idx) => 70 + idx * 57);
  const barW = 40;

  ENZYME_TRIALS.forEach((d, idx) => {
    const cx = xCenters[idx];
    const topY = sy(d.drawn);
    const barH = plotBottom - topY;
    const isLast = idx === lastIdx;
    const highlightFail = withChartMode && isLast && d.mismatch;

    svg.appendChild(
      svgEl('rect', {
        x: cx - barW / 2,
        y: topY,
        width: barW,
        height: barH,
        rx: 2.5,
        fill: highlightFail ? palette.failFill : palette.barFill,
        stroke: highlightFail ? palette.failStroke : palette.barStroke,
        'stroke-width': highlightFail ? '1.8' : '1.2',
      })
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx,
          y: topY + 21,
          'text-anchor': 'middle',
          fill: highlightFail ? palette.failText : palette.barText,
          'font-family': 'var(--font-mono)',
          'font-size': '14',
          'font-weight': '600',
          'data-svg-label': `bar-${d.trial}`,
        },
        `${d.drawn}`
      )
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx,
          y: plotBottom + 22,
          'text-anchor': 'middle',
          fill: palette.axisText,
          'font-family': 'var(--font-mono)',
          'font-size': '14',
          'font-weight': '600',
        },
        d.trial
      )
    );
  });

  const lineD = ENZYME_TRIALS.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xCenters[i]} ${sy(d.drawn).toFixed(1)}`).join(' ');
  svg.appendChild(
    svgEl('path', {
      d: lineD,
      fill: 'none',
      stroke: palette.line,
      'stroke-width': '2.2',
    })
  );

  ENZYME_TRIALS.forEach((d, i) => {
    const isLast = i === lastIdx;
    svg.appendChild(
      svgEl('circle', {
        cx: xCenters[i],
        cy: sy(d.drawn),
        r: 3.8,
        fill: withChartMode && isLast && d.mismatch ? palette.failStroke : palette.line,
      })
    );
  });

  if (withChartMode && Number.isFinite(summary.claimedPeakVal)) {
    const claimedY = sy(summary.claimedPeakVal);
    const drawnY = sy(summary.last.drawn);
    const lastX = xCenters[lastIdx];
    const peakX = xCenters[peakIdx];

    svg.appendChild(
      svgEl('rect', {
        x: lastX - barW / 2,
        y: claimedY,
        width: barW,
        height: drawnY - claimedY,
        rx: 2.5,
        fill: palette.failDashedFill,
        stroke: palette.failStroke,
        'stroke-width': '1.5',
        'stroke-dasharray': '4 3',
      })
    );

    svg.appendChild(
      svgEl(
        'text',
        {
          x: lastX - 11,
          y: claimedY - 12,
          'text-anchor': 'middle',
          fill: palette.failText,
          'font-family': 'var(--font-mono)',
          'font-size': '13.5',
          'font-weight': '600',
          'data-svg-label': `claimed-${summary.last.trial.toLowerCase()}`,
        },
        `Claimed ${summary.last.claimed}`
      )
    );

    svg.appendChild(
      svgEl('line', {
        x1: peakX + 12,
        y1: sy(summary.peak.drawn + 3.2),
        x2: lastX - 27,
        y2: sy(summary.last.drawn + 4.5),
        stroke: palette.failStroke,
        'stroke-width': '2.3',
        'marker-end': `url(#${palette.markerId})`,
      })
    );
  }

  return svg;
}
