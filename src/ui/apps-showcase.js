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

const TIMED_EXAM_SIM_QUESTION = {
  number: 'Q 14 of 27',
  stem: 'In a timed session where a browser disconnects mid-answer, which persistence rule prevents duplicate or lost responses on reconnect?',
  options: [
    { key: 'A', text: 'Buffer each selection locally with a deterministic idempotency key and block submission until the queue flushes.' },
    { key: 'B', text: 'Discard unsent selections on reconnect and ask the test taker to re-answer the section.' },
    { key: 'C', text: 'Allow immediate submission while offline and reconcile missing fields after grading.' },
    { key: 'D', text: 'Restart the server countdown clock whenever client connectivity drops.' },
  ],
};

/**
 * Interactive offline-queue and idempotent reconnect simulator for the Timed exams app card.
 * Demonstrates the real reliability model (local write queue, submit lock, flush on reconnect)
 * directly in the browser without requiring a live backend.
 */
export function mountTimedExamSim(root) {
  if (!root) return;
  clear(root);

  const state = {
    online: true,
    selected: 'A',
    eliminated: new Set(['B']),
    queuedOps: [],
    syncedCount: 13,
    submitted: false,
    secondsLeft: 26 * 60 + 14,
    seq: 1401,
    log: 'Online · Session synced with server clock. Click Simulate Wi-Fi drop to test offline queueing.',
  };

  let clockEl = null;
  let timerId = null;

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  function ensureClockRunning() {
    if (timerId !== null || typeof setInterval === 'undefined') return;
    timerId = setInterval(() => {
      if (state.submitted || state.secondsLeft <= 0) return;
      state.secondsLeft -= 1;
      if (clockEl) {
        clockEl.textContent = `Server clock ${formatTime(state.secondsLeft)}`;
      }
    }, 1000);
  }

  function render() {
    clear(root);

    const connPillCls = state.submitted
      ? 'pill-pass'
      : !state.online
        ? 'pill-fail'
        : state.queuedOps.length > 0
          ? 'pill-warn'
          : 'pill-pass';
    const connText = state.submitted
      ? 'Submitted · 0 lost'
      : !state.online
        ? `Offline · ${state.queuedOps.length} queued`
        : state.queuedOps.length > 0
          ? `Pending sync (${state.queuedOps.length})`
          : 'Online · Synced';

    clockEl = el('span', { className: 'sim-clock', dataset: { testid: 'sim-clock' } }, `Server clock ${formatTime(state.secondsLeft)}`);
    const topBar = el(
      'div',
      { className: 'sim-bar' },
      el(
        'div',
        { className: 'sim-bar-left' },
        el('span', { className: 'mono-label' }, TIMED_EXAM_SIM_QUESTION.number),
        clockEl
      ),
      el(
        'span',
        {
          className: `status-pill ${connPillCls}`,
          role: 'status',
          'aria-live': 'polite',
          dataset: { testid: 'sim-conn-status' },
        },
        connText
      )
    );

    const optList = el(
      'div',
      { className: 'sim-options', role: 'radiogroup', 'aria-label': 'Simulated exam choices' },
      TIMED_EXAM_SIM_QUESTION.options.map((opt) => {
        const isSelected = state.selected === opt.key;
        const isElim = state.eliminated.has(opt.key);
        return el(
          'div',
          { className: `sim-opt-row ${isSelected ? 'is-selected' : ''} ${isElim ? 'is-eliminated' : ''}` },
          el(
            'button',
            {
              type: 'button',
              className: 'sim-opt-btn',
              'aria-pressed': String(isSelected),
              disabled: state.submitted ? true : undefined,
              dataset: { testid: `sim-opt-${opt.key}` },
              onClick: () => {
                if (state.submitted) return;
                state.selected = opt.key;
                state.eliminated.delete(opt.key);
                state.seq += 1;
                const keyId = `req-${state.seq}`;
                if (state.online) {
                  state.syncedCount += 1;
                  state.log = `Saved Choice ${opt.key} to server (${keyId}, HTTP 200).`;
                } else {
                  state.queuedOps.push({ keyId, choice: opt.key });
                  state.log = `Offline: buffered Choice ${opt.key} in local queue (${keyId}). Submit locked until flush.`;
                }
                render();
                root.querySelector(`[data-testid="sim-opt-${opt.key}"]`)?.focus();
              },
            },
            el('span', { className: 'option-letter' }, opt.key),
            el('span', { className: 'sim-opt-text' }, opt.text)
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'sim-strike-btn',
              'aria-label': isElim ? `Restore Choice ${opt.key}` : `Cross out Choice ${opt.key}`,
              'aria-pressed': String(isElim),
              disabled: state.submitted ? true : undefined,
              onClick: () => {
                if (state.submitted) return;
                if (state.eliminated.has(opt.key)) {
                  state.eliminated.delete(opt.key);
                } else {
                  state.eliminated.add(opt.key);
                  if (state.selected === opt.key) {
                    state.selected = '';
                    state.seq += 1;
                    const keyId = `req-${state.seq}`;
                    if (state.online) {
                      state.syncedCount += 1;
                      state.log = `Cleared Choice ${opt.key} on cross-out (${keyId}, HTTP 200).`;
                    } else {
                      state.queuedOps.push({ keyId, choice: '(cleared)' });
                      state.log = `Offline: buffered clear of Choice ${opt.key} (${keyId}). Submit locked until flush.`;
                    }
                  }
                }
                render();
              },
            },
            isElim ? 'Undo' : 'Cross out'
          )
        );
      })
    );

    const dropBtn = el(
      'button',
      {
        type: 'button',
        className: state.online ? 'btn' : 'btn btn-primary',
        disabled: state.submitted ? true : undefined,
        dataset: { testid: 'btn-sim-network' },
        onClick: () => {
          if (state.submitted) return;
          if (state.online) {
            state.online = false;
            state.log = 'Network dropped. Pick another choice to queue it locally while submission stays locked.';
          } else {
            state.online = true;
            const flushed = state.queuedOps.length;
            if (flushed > 0) {
              const keys = state.queuedOps.map((o) => o.keyId).join(', ');
              const firstKey = state.queuedOps[0].keyId;
              state.syncedCount += flushed;
              state.queuedOps = [];
              state.log = `Reconnected: flushed ${flushed}/${flushed} queued write${flushed === 1 ? '' : 's'} (${keys}). Duplicate retry of ${firstKey} ignored idempotently; submit unlocked.`;
            } else {
              state.log = 'Reconnected: queue empty, session synced.';
            }
          }
          render();
          root.querySelector('[data-testid="btn-sim-network"]')?.focus();
        },
      },
      state.online ? 'Simulate Wi-Fi drop' : 'Reconnect & flush queue'
    );

    const submitBlocked = !state.online || state.queuedOps.length > 0 || !state.selected || state.submitted;
    const submitBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn-primary',
        disabled: submitBlocked ? true : undefined,
        dataset: { testid: 'btn-sim-submit' },
        onClick: () => {
          if (submitBlocked) return;
          state.submitted = true;
          state.log = `Exam submitted with Choice ${state.selected} confirmed (${state.syncedCount} synced writes, 0 lost).`;
          render();
        },
      },
      state.submitted ? 'Submitted' : !state.online ? 'Submit locked (offline)' : 'Submit exam'
    );

    const resetBtn = state.submitted
      ? el(
          'button',
          {
            type: 'button',
            className: 'btn',
            dataset: { testid: 'btn-sim-reset' },
            onClick: () => {
              state.online = true;
              state.selected = 'A';
              state.eliminated = new Set(['B']);
              state.queuedOps = [];
              state.syncedCount = 13;
              state.submitted = false;
              state.secondsLeft = 26 * 60 + 14;
              state.log = 'Session reset. Click Simulate Wi-Fi drop to test offline queueing.';
              render();
            },
          },
          'Reset simulation'
        )
      : null;

    const queueNote =
      state.queuedOps.length > 0
        ? el(
            'p',
            { className: 'sim-queue-banner', dataset: { testid: 'sim-queue-banner' } },
            `Local write queue (${state.queuedOps.length}): ${state.queuedOps.map((o) => `${o.keyId} → ${o.choice}`).join(' · ')}`
          )
        : null;

    root.appendChild(
      el(
        'div',
        { className: 'sim-box' },
        el(
          'div',
          { className: 'toolbar' },
          el('span', { className: 'mono-label' }, 'Try the offline queue (client-side simulation)'),
          el('span', { className: 'mono-meta' }, 'Idempotent flush + submit guard')
        ),
        topBar,
        el('p', { className: 'sim-stem' }, TIMED_EXAM_SIM_QUESTION.stem),
        optList,
        queueNote,
        el('div', { className: 'toolbar-actions' }, dropBtn, submitBtn, resetBtn),
        el('p', { className: 'sim-log', role: 'status', 'aria-live': 'polite', dataset: { testid: 'sim-log' } }, state.log)
      )
    );
  }

  render();
  ensureClockRunning();
}
