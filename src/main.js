import { SITE_CONFIG } from './data/site-config.js';
import { FIELD_NOTES } from './data/specimens.js';
import { clear, el } from './ui/dom.js';
import { mountInspector } from './ui/inspector.js';
import { mountAppsShowcase } from './ui/apps-showcase.js';

function hydrateConfig() {
  document.title = SITE_CONFIG.displayName;

  const brandMark = document.getElementById('brand-mark');
  const contactActions = document.getElementById('contact-actions');
  const copyStatus = document.getElementById('copy-status');
  const footerLeft = document.getElementById('footer-left');

  if (brandMark) brandMark.textContent = SITE_CONFIG.displayName;
  if (footerLeft) footerLeft.textContent = `${SITE_CONFIG.displayName} · ${SITE_CONFIG.year}`;

  if (contactActions) {
    clear(contactActions);
    let renderedAny = false;

    if (SITE_CONFIG.email) {
      renderedAny = true;
      contactActions.appendChild(
        el('a', { className: 'text-action', href: `mailto:${SITE_CONFIG.email}` }, SITE_CONFIG.email)
      );
      contactActions.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'btn',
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

    const externalLinks = [
      { url: SITE_CONFIG.linkedinUrl, label: 'LinkedIn' },
      { url: SITE_CONFIG.xUrl, label: 'X' },
      { url: SITE_CONFIG.githubUrl, label: 'GitHub' },
      { url: SITE_CONFIG.substackUrl, label: 'Writing' },
    ];

    for (const link of externalLinks) {
      if (!link.url) continue;
      renderedAny = true;
      contactActions.appendChild(
        el(
          'a',
          {
            className: 'text-action',
            href: link.url,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          link.label
        )
      );
    }

    if (!renderedAny) {
      contactActions.appendChild(
        el('a', { className: 'text-action', href: '#inspector' }, 'Back to QC checker ↑')
      );
    }
  }
}

function renderFieldNotes() {
  const root = document.getElementById('notes-list');
  if (!root) return;
  clear(root);

  for (const note of FIELD_NOTES) {
    root.appendChild(
      el(
        'article',
        { className: 'note-entry', id: note.id },
        el('h3', { className: 'note-title' }, note.title),
        note.body.map((para) => el('p', {}, para))
      )
    );
  }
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
  safeMount('apps', () => mountAppsShowcase(document.getElementById('apps-stack')));
  safeMount('field-notes', renderFieldNotes);
}

init();
