import { SITE_CONFIG } from './data/site-config.js';
import { CASE_STUDIES, FIELD_NOTES } from './data/specimens.js';
import { clear, el } from './ui/dom.js';
import { mountInspector } from './ui/inspector.js';
import { mountCalibrationLab } from './ui/calibration-lab.js';
import { mountAppsShowcase } from './ui/apps-showcase.js';

function hydrateConfig() {
  document.title = `${SITE_CONFIG.displayName} — AI Verification & Systems`;

  const brandMark = document.getElementById('brand-mark');
  const brandTag = document.getElementById('brand-tag');
  const aboutHeading = document.getElementById('about-heading');
  const contactLoc = document.getElementById('contact-location');
  const contactAvail = document.getElementById('contact-availability');
  const contactActions = document.getElementById('contact-actions');
  const copyStatus = document.getElementById('copy-status');
  const footerLeft = document.getElementById('footer-left');

  if (brandMark) brandMark.textContent = SITE_CONFIG.mastheadMark;
  if (brandTag) brandTag.textContent = SITE_CONFIG.mastheadTag;
  if (aboutHeading) aboutHeading.textContent = SITE_CONFIG.displayName;
  if (contactLoc) contactLoc.textContent = SITE_CONFIG.location;
  if (contactAvail) contactAvail.textContent = SITE_CONFIG.contactNote;
  if (footerLeft) footerLeft.textContent = `${SITE_CONFIG.mastheadMark} · ${SITE_CONFIG.year}`;

  if (contactActions) {
    clear(contactActions);
    let renderedAny = false;

    if (SITE_CONFIG.email) {
      renderedAny = true;
      contactActions.appendChild(
        el('a', { className: 'btn btn-primary btn-sm', href: `mailto:${SITE_CONFIG.email}` }, 'Email')
      );
      contactActions.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn-ghost btn-sm',
            dataset: { testid: 'btn-copy-email' },
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(SITE_CONFIG.email);
                copyStatus.textContent = `Copied ${SITE_CONFIG.email}`;
              } catch {
                copyStatus.textContent = SITE_CONFIG.email;
              }
            },
          },
          'Copy email'
        )
      );
    }

    if (SITE_CONFIG.githubUrl) {
      renderedAny = true;
      contactActions.appendChild(
        el(
          'a',
          {
            className: 'btn btn-ghost btn-sm',
            href: SITE_CONFIG.githubUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          'GitHub'
        )
      );
    }

    if (SITE_CONFIG.linkedinUrl) {
      renderedAny = true;
      contactActions.appendChild(
        el(
          'a',
          {
            className: 'btn btn-ghost btn-sm',
            href: SITE_CONFIG.linkedinUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          'LinkedIn'
        )
      );
    }

    if (SITE_CONFIG.substackUrl) {
      renderedAny = true;
      contactActions.appendChild(
        el(
          'a',
          {
            className: 'btn btn-ghost btn-sm',
            href: SITE_CONFIG.substackUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          'Writing'
        )
      );
    }

    if (!renderedAny) {
      contactActions.appendChild(
        el('a', { className: 'btn btn-primary btn-sm', href: '#inspector' }, 'Back to Verifier Lab ↑')
      );
    }
  }
}

function renderCaseStudies() {
  const root = document.getElementById('cases-grid');
  if (!root) return;
  clear(root);

  for (const cs of CASE_STUDIES) {
    root.appendChild(
      el(
        'article',
        { className: 'case-card' },
        el(
          'div',
          { className: 'case-head' },
          el(
            'div',
            {},
            el('span', { className: 'case-tag' }, `${cs.index} · ${cs.tag}`),
            el('h3', { className: 'case-title' }, cs.title)
          ),
          el(
            'div',
            { className: 'case-metric-box' },
            el('span', { className: 'case-metric' }, cs.metric),
            el('span', { className: 'case-metric-label' }, cs.metricLabel)
          )
        ),
        el(
          'div',
          { className: 'case-body' },
          el('div', {}, el('span', { className: 'case-row-label' }, 'Failure mode'), el('p', {}, cs.problem)),
          el('div', {}, el('span', { className: 'case-row-label' }, 'Mechanism'), el('p', {}, cs.architecture)),
          el('div', {}, el('span', { className: 'case-row-label' }, 'Measured shift'), el('p', {}, cs.outcome))
        )
      )
    );
  }
}

function renderFieldNotes() {
  const root = document.getElementById('notes-list');
  if (!root) return;
  clear(root);

  FIELD_NOTES.forEach((note, idx) => {
    const isOpenDefault = idx === 0;
    const panelId = `panel-${note.id}`;
    const toggleLabel = el('span', { className: 'note-toggle-label' }, isOpenDefault ? 'Close −' : 'Read +');
    const panel = el(
      'div',
      { className: 'note-panel', id: panelId, hidden: !isOpenDefault },
      note.body.map((para) => el('p', {}, para))
    );

    const trigger = el(
      'button',
      {
        type: 'button',
        className: 'note-trigger',
        'aria-expanded': String(isOpenDefault),
        'aria-controls': panelId,
        onClick: () => {
          const expanded = trigger.getAttribute('aria-expanded') === 'true';
          trigger.setAttribute('aria-expanded', String(!expanded));
          panel.hidden = expanded;
          toggleLabel.textContent = expanded ? 'Read +' : 'Close −';
        },
      },
      el('span', { className: 'note-num' }, note.num),
      el(
        'span',
        {},
        el('span', { className: 'note-title' }, note.title),
        el('span', { className: 'note-lead' }, note.lead)
      ),
      toggleLabel
    );

    root.appendChild(el('article', { className: 'note-item' }, trigger, panel));
  });
}

function safeMount(label, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[portfolio] Failed to mount ${label}:`, err);
  }
}

function init() {
  safeMount('config', hydrateConfig);
  safeMount('inspector', () =>
    mountInspector(document.getElementById('specimen-tabs'), document.getElementById('inspector-stage'))
  );
  safeMount('calibration', mountCalibrationLab);
  safeMount('apps', () => mountAppsShowcase(document.getElementById('apps-stack')));
  safeMount('case-studies', renderCaseStudies);
  safeMount('field-notes', renderFieldNotes);
}

init();
