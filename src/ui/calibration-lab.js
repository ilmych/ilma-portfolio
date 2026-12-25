import { simulateCalibration } from '../engine/qc-engine.js';
import { clear, el } from './dom.js';
import { renderCalibrationChart } from './visual-diagrams.js';

function strictnessBandLabel(val) {
  if (val < 40) return 'Lenient';
  if (val < 78) return 'Calibrated';
  return 'Paranoid';
}

export function mountCalibrationLab() {
  const batchInput = document.getElementById('cal-batch');
  const batchVal = document.getElementById('cal-batch-val');
  const strictInput = document.getElementById('cal-strictness');
  const strictVal = document.getElementById('cal-strictness-val');
  const detInput = document.getElementById('cal-det');
  const splitInput = document.getElementById('cal-split');
  const mmInput = document.getElementById('cal-mm');
  const resetBtn = document.getElementById('cal-reset');
  const kpiRoot = document.getElementById('cal-kpis');
  const chartMount = document.getElementById('cal-chart-mount');
  const takeaway = document.getElementById('cal-takeaway');

  function update() {
    const batchSize = Number(batchInput.value);
    const strictness = Number(strictInput.value);
    const useDeterministicFirst = detInput.checked;
    const splitCriteria = splitInput.checked;
    const useMultimodal = mmInput.checked;

    batchVal.textContent = `${batchSize.toLocaleString()} items`;
    strictVal.textContent = `${strictness} / 100 · ${strictnessBandLabel(strictness)}`;

    const sim = simulateCalibration({
      batchSize,
      strictness,
      useDeterministicFirst,
      splitCriteria,
      useMultimodal,
    });

    clear(kpiRoot);
    const escapeCls = sim.meetsTarget ? 'is-good' : sim.escapeRatePct <= 2.5 ? 'is-warn' : 'is-danger';
    const fpCls = sim.falsePositivePct <= 8.0 ? 'is-good' : sim.falsePositivePct <= 14.0 ? 'is-warn' : 'is-danger';

    const kpis = [
      {
        label: 'Shipped escape rate',
        num: `${sim.escapeRatePct.toFixed(2)}%`,
        sub: `~${sim.shippedDefects} of ${sim.batchSize.toLocaleString()} items`,
        cls: escapeCls,
      },
      {
        label: 'Defect recall',
        num: `${sim.defectRecallPct.toFixed(1)}%`,
        sub: `${sim.caughtDeterministic} caught at $0 (L0)`,
        cls: sim.defectRecallPct >= 92 ? 'is-good' : 'is-warn',
      },
      {
        label: 'False-fail regens',
        num: `${sim.falsePositivePct.toFixed(1)}%`,
        sub: `${sim.falseFailCount} clean item${sim.falseFailCount === 1 ? '' : 's'} flagged`,
        cls: fpCls,
      },
      {
        label: 'Est. judge spend',
        num: `$${sim.estimatedCostUsd.toFixed(0)}`,
        sub: useDeterministicFirst ? `Saved ${sim.costSavedPct}% via L0` : 'No L0 pre-filter active',
        cls: '',
      },
    ];

    for (const k of kpis) {
      kpiRoot.appendChild(
        el(
          'div',
          { className: 'kpi-box' },
          el('span', { className: 'kpi-label' }, k.label),
          el('span', { className: `kpi-num ${k.cls}` }, k.num),
          el('span', { className: 'kpi-sub' }, k.sub)
        )
      );
    }

    clear(chartMount);
    chartMount.appendChild(
      el(
        'div',
        { className: 'chart-readout-strip' },
        el('span', { className: 'chart-target-tag', dataset: { testid: 'cal-target-label' } }, 'SHADED BAND: <1.0% ESCAPE TARGET'),
        el(
          'span',
          { className: 'chart-op-tag', dataset: { testid: 'cal-op-readout' } },
          `POINT: ${sim.escapeRatePct.toFixed(2)}% escape @ ${sim.falsePositivePct.toFixed(1)}% FP`
        )
      )
    );
    chartMount.appendChild(el('span', { className: 'chart-axis-y-label' }, 'Y-AXIS: SHIPPED DEFECT ESCAPE RATE (%)'));
    chartMount.appendChild(renderCalibrationChart(sim));
    chartMount.appendChild(el('span', { className: 'chart-axis-x-label' }, 'X-AXIS: FALSE-FAIL REGEN RATE (% CLEAN ITEMS)'));

    if (!useMultimodal) {
      takeaway.textContent = `Without multimodal checks, visual chart and figure defects pass straight through regardless of text-judge strictness (${sim.escapeRatePct.toFixed(2)}% net escape; ~${sim.shippedDefects} of ${sim.batchSize.toLocaleString()} items).`;
    } else if (!useDeterministicFirst) {
      takeaway.textContent = `Turning off Layer 0 pushes structural checks onto LLM prompts across all ${sim.itemsReachingLLM.toLocaleString()} items, raising estimated spend to $${sim.estimatedCostUsd.toFixed(0)}.`;
    } else if (!splitCriteria) {
      takeaway.textContent = `Bundling rubric criteria into one prompt lowers semantic recall and raises the false-fail tax (${sim.falsePositivePct.toFixed(1)}%) to hold escape at ${sim.escapeRatePct.toFixed(2)}%.`;
    } else if (sim.meetsTarget) {
      takeaway.textContent = `Fail-closed operating point: Layer 0 catches ${sim.caughtDeterministic} structural defects at $0 and cuts spend by ${sim.costSavedPct}%, holding escape at ${sim.escapeRatePct.toFixed(2)}% (~${sim.shippedDefects} of ${sim.batchSize.toLocaleString()} items) with ${sim.falsePositivePct.toFixed(1)}% recoverable regenerations.`;
    } else {
      takeaway.textContent = `Current threshold keeps regenerations low (${sim.falsePositivePct.toFixed(1)}%) while letting ~${sim.shippedDefects} defective items out of ${sim.batchSize.toLocaleString()} ship. Raise strictness to bring escape below 1.0%.`;
    }
  }

  for (const input of [batchInput, strictInput, detInput, splitInput, mmInput]) {
    input.addEventListener('input', update);
    input.addEventListener('change', update);
  }

  resetBtn.addEventListener('click', () => {
    batchInput.value = '1000';
    strictInput.value = '74';
    detInput.checked = true;
    splitInput.checked = true;
    mmInput.checked = true;
    update();
  });

  update();
}
