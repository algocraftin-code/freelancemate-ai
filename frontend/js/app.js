// FreelanceMate AI — Application Shell & Router
import { api, esc, openModal, toast } from './api.js';
import { icon } from './icons.js';
import { getInitials, navigate, parseRoute, state } from './state.js';

import { renderDashboard } from './views/dashboard.js';
import { renderMeeting } from './views/meeting.js';
import { renderChat } from './views/chat.js';
import { renderProposals } from './views/proposals.js';
import { renderClients } from './views/clients.js';
import { renderProjects } from './views/projects.js';
import { renderEstimator } from './views/estimator.js';
import { renderInvoices } from './views/invoices.js';
import { renderTechnical } from './views/technical.js';
import { renderAnalytics } from './views/analytics.js';
import { renderSettings } from './views/settings.js';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Dashboard', icon: 'home' },
  { path: '/meeting', label: 'AI Meeting', icon: 'video', liveBadge: true },
  { path: '/chat', label: 'AI Chat', icon: 'chat' },
  { path: '/proposals', label: 'Proposals', icon: 'file' },
  { path: '/clients', label: 'Clients', icon: 'users' },
  { path: '/projects', label: 'Projects', icon: 'folder' },
  { path: '/estimator', label: 'Estimator', icon: 'calc' },
  { path: '/invoices', label: 'Invoices', icon: 'receipt' },
  { path: '/technical', label: 'Technical Assistant', icon: 'wrench' },
  { path: '/analytics', label: 'Analytics', icon: 'chart' },
  { path: '/settings', label: 'Settings', icon: 'settings' },
];

const ROUTES = {
  '/dashboard': renderDashboard,
  '/meeting': renderMeeting,
  '/chat': renderChat,
  '/proposals': renderProposals,
  '/clients': renderClients,
  '/projects': renderProjects,
  '/estimator': renderEstimator,
  '/invoices': renderInvoices,
  '/technical': renderTechnical,
  '/analytics': renderAnalytics,
  '/settings': renderSettings,
};

let notifCount = 0;

function renderSidebar(activePath) {
  const sidebar = document.getElementById('sidebar');
  const userName = state.settings.profile_name || 'Rohit Sharma';
  const userRole = state.settings.profile_role || 'Freelancer';

  sidebar.innerHTML = `
    <a href="#/dashboard" class="brand">
      <div class="brand-mark">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <path d="M6 5h12v4h-8v3h6v4h-6v4H6V5z" fill="#ffffff"/>
        </svg>
      </div>
      <div>
        <div class="brand-title">FreelanceMate AI</div>
        <div class="brand-sub">Your AI Freelancing Partner</div>
      </div>
    </a>
    <nav class="nav-list">
      ${NAV_ITEMS.map((it) => `
        <a href="#${it.path}" class="nav-item ${activePath === it.path ? 'active' : ''}" data-nav="${it.path}">
          ${icon(it.icon)}
          <span>${esc(it.label)}</span>
          ${it.liveBadge ? '<span class="pill pill-live nav-badge">Live</span>' : ''}
        </a>
      `).join('')}
    </nav>
    <div class="upgrade-card">
      <div class="upgrade-head">
        <span class="crown">${icon('crown')}</span>
        <span>Upgrade to Pro</span>
      </div>
      <p>Unlock more power for your freelancing journey.</p>
      <button type="button" class="btn btn-primary btn-sm btn-block" id="btn-go-pro">
        Go Pro ${icon('arrowRight')}
      </button>
    </div>
    <div class="user-footer" id="user-footer-btn" title="Open Settings">
      <div class="avatar">${esc(getInitials(userName))}</div>
      <div class="user-meta">
        <div class="user-name">${esc(userName)}</div>
        <div class="user-role">${esc(userRole)}</div>
      </div>
      <span class="muted">▾</span>
    </div>
  `;

  sidebar.querySelectorAll('[data-nav]').forEach((a) => {
    a.addEventListener('click', () => closeMobileMenu());
  });
  sidebar.querySelector('#user-footer-btn').onclick = () => {
    closeMobileMenu();
    navigate('/settings');
  };
  sidebar.querySelector('#btn-go-pro').onclick = () => {
    openModal({
      title: 'Local Workspace Edition',
      bodyHtml: `
        <p class="secondary">All 11 modules of <strong>FreelanceMate AI</strong> are unlocked locally on your machine with SQLite storage and optional Ollama AI integration.</p>
        <div class="card" style="margin-top:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Current Mode</strong>
            <span class="pill pill-green">Free Local Workspace</span>
          </div>
          <p class="muted" style="margin:8px 0 0;font-size:12.5px;">No cloud subscription or payment processing is active. Connect Ollama in Settings for full offline LLM responses.</p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary" id="pro-open-settings">Open AI Settings</button>
        </div>
      `,
      onMount: (body, close) => {
        body.querySelector('#pro-open-settings').onclick = () => { close(); navigate('/settings'); };
      },
    });
  };
}

function renderTopbar() {
  const topbar = document.getElementById('topbar');
  const onlineLabel = state.ai.connected ? 'Ollama Online' : 'Online';
  const onlineTitle = state.ai.connected
    ? `Backend + Ollama (${state.ai.model}) connected`
    : 'SQLite Backend Online • AI using Local Smart Assistant (connect Ollama in Settings)';

  topbar.innerHTML = `
    <div class="topbar-left">
      <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="Toggle Menu">${icon('menu')}</button>
      <button type="button" class="search-trigger" id="btn-global-search">
        ${icon('search')}
        <span>Search everything...</span>
        <span class="kbd">⌘ K</span>
      </button>
    </div>
    <div class="topbar-right">
      <div class="status-pill" title="${esc(onlineTitle)}">
        <span class="dot dot-green"></span>
        <span>${esc(onlineLabel)}</span>
      </div>
      <button type="button" class="icon-btn" id="btn-notifs" title="Notifications">
        ${icon('bell')}
        ${notifCount > 0 ? `<span class="notif-badge">${notifCount}</span>` : ''}
      </button>
      <button type="button" class="icon-btn" id="btn-theme-toggle" title="Toggle Midnight Contrast">
        ${icon('sun')}
      </button>
    </div>
  `;

  topbar.querySelector('#btn-mobile-menu').onclick = () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-backdrop').classList.toggle('open');
  };
  topbar.querySelector('#btn-global-search').onclick = openGlobalSearch;
  topbar.querySelector('#btn-notifs').onclick = toggleNotifications;
  topbar.querySelector('#btn-theme-toggle').onclick = () => {
    document.body.classList.toggle('theme-midnight');
    const isMid = document.body.classList.contains('theme-midnight');
    toast(isMid ? 'Midnight OLED theme enabled' : 'Navy Glow theme enabled');
  };
}

function closeMobileMenu() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-backdrop')?.classList.remove('open');
}

async function openGlobalSearch() {
  openModal({
    title: 'Global Search',
    bodyHtml: `
      <input id="global-search-input" class="input" placeholder="Search clients, meetings, proposals, projects, invoices, estimates, chats..." autofocus />
      <div id="global-search-results" class="search-results">
        <div class="muted" style="font-size:12.5px;padding:12px;">Type to search across your entire local SQLite workspace.</div>
      </div>
    `,
    onMount: (body, close) => {
      const inp = body.querySelector('#global-search-input');
      const resBox = body.querySelector('#global-search-results');
      let t = null;
      inp.focus();
      inp.addEventListener('input', () => {
        clearTimeout(t);
        const q = inp.value.trim();
        if (!q) {
          resBox.innerHTML = '<div class="muted" style="font-size:12.5px;padding:12px;">Type to search across your workspace.</div>';
          return;
        }
        t = setTimeout(async () => {
          try {
            const data = await api(`/api/search?q=${encodeURIComponent(q)}`);
            if (!data.results.length) {
              resBox.innerHTML = '<div class="muted" style="font-size:12.5px;padding:12px;">No matching records found.</div>';
              return;
            }
            resBox.innerHTML = data.results.map((r) => `
              <button type="button" class="search-item" data-route="${esc(r.route)}">
                <div>
                  <div style="font-weight:600;font-size:13px;">${esc(r.title)}</div>
                  <div class="muted" style="font-size:11.5px;">${esc(r.subtitle)}</div>
                </div>
                <span class="pill pill-violet">${esc(r.type)}</span>
              </button>
            `).join('');
            resBox.querySelectorAll('[data-route]').forEach((btn) => {
              btn.onclick = () => { close(); navigate(btn.dataset.route); };
            });
          } catch (err) {
            resBox.innerHTML = `<div class="muted" style="padding:12px;">${esc(err.message)}</div>`;
          }
        }, 160);
      });
    },
  });
}

async function toggleNotifications() {
  const existing = document.getElementById('notif-popover');
  if (existing) { existing.remove(); return; }
  const pop = document.createElement('div');
  pop.id = 'notif-popover';
  pop.className = 'notif-popover';
  pop.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>Upcoming & Alerts</strong><button type="button" class="btn-ghost btn-sm" id="close-notif">&times;</button></div><div class="muted" style="padding:12px 0;">Loading...</div>';
  document.getElementById('topbar').appendChild(pop);
  pop.querySelector('#close-notif').onclick = () => pop.remove();
  try {
    const data = await api('/api/notifications');
    notifCount = data.count || 0;
    const badgeHost = document.querySelector('#btn-notifs .notif-badge');
    if (badgeHost) badgeHost.textContent = String(notifCount);
    const body = data.items.length
      ? data.items.map((n) => `
          <a href="${esc(n.route)}" class="notif-item" data-nlink>
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
              <strong>${esc(n.title)}</strong>
              ${n.urgent ? '<span class="pill pill-rose">Urgent</span>' : ''}
            </div>
            <span>${esc(n.detail)}</span>
          </a>
        `).join('')
      : '<div class="muted" style="padding:14px 4px;font-size:12.5px;">All caught up! No urgent deadlines or pending invoices.</div>';
    pop.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong>Notifications (${notifCount})</strong><button type="button" class="btn-ghost btn-sm" id="close-notif">&times;</button></div>${body}`;
    pop.querySelector('#close-notif').onclick = () => pop.remove();
    pop.querySelectorAll('[data-nlink]').forEach((a) => a.onclick = () => pop.remove());
  } catch (err) {
    pop.innerHTML += `<div class="muted">${esc(err.message)}</div>`;
  }
}

export async function refreshShellState() {
  try {
    const [settingsRes, notifsRes] = await Promise.all([
      api('/api/settings'),
      api('/api/notifications'),
    ]);
    state.settings = { ...state.settings, ...(settingsRes.settings || {}) };
    state.ai = settingsRes.ai || state.ai;
    state.hasDemoData = !!settingsRes.has_demo_data;
    notifCount = notifsRes.count || 0;
  } catch {
    // Keep defaults if offline briefly
  }
  const { path } = parseRoute();
  renderSidebar(path);
  renderTopbar();
}

async function renderCurrentRoute() {
  if (typeof state.cleanup === 'function') {
    try { state.cleanup(); } catch { /* ignore */ }
    state.cleanup = null;
  }
  const { path, params } = parseRoute();
  const normalized = ROUTES[path] ? path : '/dashboard';
  renderSidebar(normalized);
  renderTopbar();

  const root = document.getElementById('view-root');
  root.innerHTML = '<div class="loading-screen"><div class="spinner"></div><span>Loading workspace...</span></div>';
  try {
    const cleanup = await ROUTES[normalized](root, params, { refreshShellState });
    if (typeof cleanup === 'function') state.cleanup = cleanup;
  } catch (err) {
    root.innerHTML = `
      <div class="card empty-state">
        ${icon('alert')}
        <h4>Could not load view</h4>
        <p>${esc(err.message)}</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-retry-view">Retry</button>
      </div>
    `;
    root.querySelector('#btn-retry-view').onclick = renderCurrentRoute;
  }
}

function init() {
  document.getElementById('sidebar-backdrop').onclick = closeMobileMenu;
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openGlobalSearch();
    }
    if (e.key === 'Escape') {
      document.getElementById('notif-popover')?.remove();
      const mr = document.getElementById('modal-root');
      if (mr && mr.innerHTML) mr.innerHTML = '';
    }
  });
  window.addEventListener('hashchange', renderCurrentRoute);
  refreshShellState().then(renderCurrentRoute);
}

init();
