// Lightweight shared app state & cross-module prefill bus

export const state = {
  settings: {
    profile_name: 'Rohit Sharma',
    profile_role: 'Freelancer',
    currency_symbol: '₹',
    default_hourly_rate: '1500',
  },
  ai: { connected: false, engine_label: 'Local Smart Fallback' },
  hasDemoData: false,
  prefill: null, // { target: 'chat'|'proposals'|'estimator'|'invoices'|'meeting'|'technical', data: {...} }
  cleanup: null, // optional cleanup fn returned by active view (timers, speech)
};

export function setPrefill(target, data) {
  state.prefill = { target, data };
}

export function consumePrefill(target) {
  if (state.prefill && state.prefill.target === target) {
    const d = state.prefill.data;
    state.prefill = null;
    return d;
  }
  return null;
}

export function navigate(hash) {
  if (!hash.startsWith('#')) hash = '#' + hash;
  if (window.location.hash === hash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

export function parseRoute() {
  const raw = (window.location.hash || '#/dashboard').slice(1);
  const [pathPart, queryPart] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : '/' + pathPart;
  const params = new URLSearchParams(queryPart || '');
  return { path: path || '/dashboard', params };
}

export function getCurrency() {
  return state.settings.currency_symbol || '₹';
}

export function getFirstName() {
  const full = (state.settings.profile_name || 'Rohit').trim();
  return full.split(/\s+/)[0] || 'Rohit';
}

export function getInitials(name) {
  const parts = String(name || 'R').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'R';
}
