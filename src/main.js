import { SITE_CONFIG } from './data/site-config.js';
import { ENZYME_TRIALS, HERO_CHART_CASE, getEnzymeChartSummary } from './data/specimens.js';
import { clear, el } from './ui/dom.js';
import { renderEnzymeTrialChart } from './ui/visual-diagrams.js';
import { mountInspector } from './ui/inspector.js';
import { mountHybridGrader, mountTimedExamSim } from './ui/apps-showcase.js';

function mountHeroChart(root) {
  if (!root) return;
  clear(root);

  const summary = getEnzymeChartSummary(ENZYME_TRIALS);
  let withChart = false;

  const textOnlyBtn = el(
    'button',
    {
      type: 'button',
      className: 'hero-mode-btn',
      dataset: { testid: 'mode-text-only' },
      onClick: () => {
        withChart = false;
        sync();
      },
    },
    'Text only'
  );

  const withChartBtn = el(
    'button',
    {
      type: 'button',
      className: 'hero-mode-btn mode-chart',
      dataset: { testid: 'mode-with-chart' },
      onClick: () => {
        withChart = true;
        sync();
      },
    },
    'With chart'
  );

  const titleEl = el('h2', { className: 'hero-chart-title', dataset: { testid: 'hero-chart-title' } }, '');
  const stageHost = el('div', { className: 'hero-svg-box' });
  const verdictPill = el('span', {
    className: 'hero-status-pill',
    role: 'status',
    'aria-live': 'polite',
    dataset: { testid: 'hero-chart-verdict' },
  });
  const noteEl = el('p', { className: 'hero-chart-note' });
  const actionRow = el('div', { className: 'hero-chart-reveal' });
  const valuesHost = el('div', {});

  const revealBtn = el(
    'button',
    {
      type: 'button',
      className: 'hero-reveal-btn',
      dataset: { testid: 'btn-see-slip' },
      onClick: () => {
        withChart = true;
        sync();
        withChartBtn.focus();
      },
    },
    'See how it slipped through'
  );

  let lastVerdictText = '';

  function sync() {
    textOnlyBtn.setAttribute('aria-pressed', String(!withChart));
    withChartBtn.setAttribute('aria-pressed', String(withChart));
    titleEl.textContent = withChart ? summary.withChartHeadline : summary.textOnlyHeadline;

    clear(stageHost);
    clear(valuesHost);

    if (!withChart) {
      // Withhold plotted values completely until the chart is inspected
      stageHost.appendChild(
        el(
          'div',
          { className: 'hero-textonly-card', dataset: { testid: 'hero-textonly-payload' } },
          el('span', { className: 'hero-payload-label' }, 'Sent to text-only check'),
          el('p', { className: 'hero-payload-stem' }, HERO_CHART_CASE.stem),
          el('p', { className: 'hero-payload-line' }, `Rationale: ${summary.rationale}`),
          el('div', { className: 'hero-omitted-box' }, 'Figure 1 image omitted from text-only check')
        )
      );
    } else {
      stageHost.appendChild(renderEnzymeTrialChart(true, { dark: true }));
      const tableBody = el(
        'tbody',
        {},
        ENZYME_TRIALS.map((row) =>
          el(
            'tr',
            { className: row.mismatch ? 'is-mismatch' : '' },
            el('td', {}, row.label),
            el('td', {}, row.claimed),
            el('td', {}, `${row.drawn} μmol/min`)
          )
        )
      );
      valuesHost.appendChild(
        el(
          'details',
          { className: 'hero-values-details' },
          el('summary', {}, 'Chart values (T1 to T4)'),
          el(
            'table',
            { className: 'hero-values-table' },
            el('thead', {}, el('tr', {}, el('th', {}, 'Trial'), el('th', {}, 'Claimed'), el('th', {}, 'Drawn'))),
            tableBody
          )
        )
      );
    }

    const nextText = withChart ? summary.withChartBadge : HERO_CHART_CASE.textOnlyBadge;
    if (nextText !== lastVerdictText) {
      verdictPill.textContent = nextText;
      lastVerdictText = nextText;
    }
    verdictPill.className = `hero-status-pill ${withChart ? 'is-fail' : 'is-warn'}`;
    noteEl.textContent = withChart ? summary.withChartNote : HERO_CHART_CASE.textOnlyNote;

    clear(actionRow);
    if (!withChart) {
      actionRow.appendChild(revealBtn);
    }
  }

  root.appendChild(
    el(
      'div',
      { className: 'hero-chart-head' },
      titleEl,
      el(
        'div',
        { className: 'hero-mode-switch', role: 'group', 'aria-label': 'Chart inspection mode' },
        textOnlyBtn,
        withChartBtn
      )
    )
  );
  root.appendChild(el('p', { className: 'hero-chart-claim' }, summary.claim));
  root.appendChild(stageHost);
  root.appendChild(el('div', { className: 'hero-chart-status' }, verdictPill, actionRow));
  root.appendChild(noteEl);
  root.appendChild(valuesHost);

  sync();
}

function wireCopyEmail() {
  const copyBtn = document.getElementById('btn-copy-email');
  const copyStatus = document.getElementById('copy-status');
  if (!copyBtn || !copyStatus || !SITE_CONFIG.email) return;

  copyBtn.hidden = false;
  copyBtn.disabled = false;
  let resetTimer = null;
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SITE_CONFIG.email);
      copyStatus.textContent = `Copied ${SITE_CONFIG.email}`;
      copyBtn.textContent = 'Copied';
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 2200);
    } catch {
      copyStatus.textContent = 'Copy blocked. Select the address above.';
    }
  });
}

function wireTabLinks(inspectorApi) {
  const heroEditCta = document.getElementById('hero-edit-cta');
  if (heroEditCta) {
    heroEditCta.textContent = 'Try the verifier';
  }
  const inspectorLead = document.getElementById('inspector-lead');
  if (inspectorLead) {
    inspectorLead.textContent =
      'Local structural, quote, and negation checks for exam items and general clinical/fintech/legal documents (semantic truth needs model review). Chart and blind solve are scripted.';
  }
  if (!inspectorApi?.selectTab) return;

  document.querySelectorAll('[data-open-tab]').forEach((link) => {
    link.addEventListener('click', () => {
      const targetTab = link.getAttribute('data-open-tab');
      if (targetTab) inspectorApi.selectTab(targetTab);
      if (link.hasAttribute('data-focus-editor')) {
        requestAnimationFrame(() => {
          const targetField =
            document.getElementById('edit-stem') ||
            document.getElementById('inspector-stage');
          targetField?.focus?.({ preventScroll: true });
        });
      }
    });
  });
}

function safeMount(label, fn) {
  try {
    return fn();
  } catch (err) {
    console.error(`[portfolio] Failed to mount ${label}:`, err);
    return null;
  }
}

function init() {
  document.title = SITE_CONFIG.displayName;
  safeMount('hero-chart', () => mountHeroChart(document.getElementById('hero-chart-mount')));
  const inspectorApi = safeMount('inspector', () =>
    mountInspector(document.getElementById('specimen-tabs'), document.getElementById('inspector-stage'))
  );
  safeMount('timed-exam-sim', () => mountTimedExamSim(document.getElementById('timed-exam-sim-mount')));
  safeMount('hybrid-grader', () => mountHybridGrader(document.getElementById('hybrid-grader-mount')));
  safeMount('copy-email', wireCopyEmail);
  safeMount('tab-links', () => wireTabLinks(inspectorApi));
}

init();
