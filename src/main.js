import { SITE_CONFIG } from './data/site-config.js';
import { FIELD_NOTES } from './data/specimens.js';
import { clear, el } from './ui/dom.js';
import { mountInspector } from './ui/inspector.js';
import { mountAppsShowcase } from './ui/apps-showcase.js';

function getContactItems() {
  const items = [];
  if (SITE_CONFIG.email) {
    items.push({
      id: 'email',
      label: 'Email',
      detail: SITE_CONFIG.email,
      href: `mailto:${SITE_CONFIG.email}`,
      external: false,
    });
  }
  if (SITE_CONFIG.linkedinUrl) {
    items.push({
      id: 'linkedin',
      label: 'LinkedIn',
      detail: 'Ilma Cohadzic Toprak',
      href: SITE_CONFIG.linkedinUrl,
      external: true,
    });
  }
  if (SITE_CONFIG.xUrl) {
    items.push({
      id: 'x',
      label: 'X',
      detail: SITE_CONFIG.xHandle || '@ilmAI_',
      href: SITE_CONFIG.xUrl,
      external: true,
    });
  }
  if (SITE_CONFIG.substackUrl) {
    items.push({
      id: 'substack',
      label: 'Substack',
      detail: SITE_CONFIG.substackName || 'The Verification Layer',
      href: SITE_CONFIG.substackUrl,
      external: true,
    });
  }
  if (SITE_CONFIG.githubUrl) {
    items.push({
      id: 'github',
      label: 'GitHub',
      detail: SITE_CONFIG.githubHandle || '@ilmych',
      href: SITE_CONFIG.githubUrl,
      external: true,
    });
  }
  return items;
}

function hydrateConfig() {
  document.title = SITE_CONFIG.displayName;

  const brandText = document.getElementById('brand-mark-text');
  const heroContacts = document.getElementById('hero-contacts');
  const contactActions = document.getElementById('contact-actions');
  const copyStatus = document.getElementById('copy-status');
  const footerLeft = document.getElementById('footer-left');

  if (brandText) brandText.textContent = SITE_CONFIG.displayName;
  if (footerLeft) footerLeft.textContent = `${SITE_CONFIG.displayName} · ${SITE_CONFIG.year}`;

  const contacts = getContactItems();

  if (heroContacts) {
    clear(heroContacts);
    for (const c of contacts) {
      const attrs = {
        className: 'hero-contact-link',
        href: c.href,
        dataset: { testid: `hero-contact-${c.id}` },
      };
      if (c.external) {
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }
      heroContacts.appendChild(
        el(
          'a',
          attrs,
          c.label,
          c.external ? el('span', { className: 'sr-only' }, ' (opens in new tab)') : null
        )
      );
    }
  }

  if (contactActions) {
    clear(contactActions);

    for (const c of contacts) {
      const attrs = {
        className: 'contact-tile',
        href: c.href,
        dataset: { testid: `contact-${c.id}` },
      };
      if (c.external) {
        attrs.target = '_blank';
        attrs.rel = 'noopener noreferrer';
      }
      contactActions.appendChild(
        el(
          'a',
          attrs,
          el(
            'span',
            { className: 'contact-tile-top' },
            el(
              'span',
              { className: 'contact-tile-label' },
              c.label,
              c.external ? el('span', { className: 'sr-only' }, ' (opens in new tab)') : null
            ),
            el('span', { className: 'contact-tile-arrow', 'aria-hidden': 'true' }, c.external ? '↗' : '→')
          ),
          el('span', { className: 'contact-tile-detail' }, c.detail)
        )
      );
    }

    if (SITE_CONFIG.email) {
      contactActions.appendChild(
        el(
          'button',
          {
            type: 'button',
            className: 'contact-tile contact-tile-btn',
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
          el(
            'span',
            { className: 'contact-tile-top' },
            el('span', { className: 'contact-tile-label' }, 'Copy email'),
            el('span', { className: 'contact-tile-arrow', 'aria-hidden': 'true' }, '⧉')
          ),
          el('span', { className: 'contact-tile-detail' }, SITE_CONFIG.email)
        )
      );
    }
  }
}

function renderFieldNotes() {
  const root = document.getElementById('notes-list');
  if (!root) return;
  clear(root);

  FIELD_NOTES.forEach((note, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    root.appendChild(
      el(
        'article',
        { className: 'note-card', id: note.id },
        el('span', { className: 'note-num' }, num),
        el('h3', { className: 'note-title' }, note.title),
        note.body.map((para) => el('p', {}, para))
      )
    );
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
  safeMount('apps', () => mountAppsShowcase(document.getElementById('apps-stack')));
  safeMount('field-notes', renderFieldNotes);
}

init();
