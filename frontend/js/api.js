// Fetch API wrapper, toast notifications, escaping & markdown rendering

export async function api(path, options = {}) {
  const opts = {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  };
  if (options.body !== undefined) {
    opts.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch(path, opts);
  } catch (err) {
    throw new Error('Cannot reach backend server. Make sure server.py is running.');
  }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function money(amount, currency = '₹') {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return `${currency}0`;
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  return `${currency}${Math.round(num).toLocaleString(locale)}`;
}

export function copyText(text, label = 'Copied to clipboard') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast(label, 'success')).catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); toast(label, 'success'); } catch { toast('Copy failed', 'error'); }
  ta.remove();
}

export function renderMarkdown(md) {
  const raw = String(md || '');
  const codeBlocks = [];
  let text = raw.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: lang || 'code', code: code.replace(/\n$/, '') });
    return `@@CODEBLOCK_${idx}@@`;
  });

  text = esc(text);
  // headings
  text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  text = text.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  text = text.replace(/^# (.+)$/gm, '<h1>$1</h1>');
  // blockquotes
  text = text.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
  // checkboxes
  text = text.replace(/^- \[ \] (.+)$/gm, '<li>&#9744; $1</li>');
  text = text.replace(/^- \[x\] (.+)$/gim, '<li>&#9745; $1</li>');
  // lists
  text = text.replace(/^- (.+)$/gm, '<li>$1</li>');
  text = text.replace(/^(\d+)\. (.+)$/gm, '<li>$2</li>');
  text = text.replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);
  // inline bold/italic/code
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/_(.+?)_/g, '<em>$1</em>');
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  // paragraphs
  text = text
    .split(/\n{2,}/)
    .map((chunk) => {
      const c = chunk.trim();
      if (!c) return '';
      if (/^<(h\d|ul|ol|blockquote|@@CODE)/.test(c) || c.startsWith('@@CODEBLOCK_')) return c;
      return `<p>${c.replace(/\n/g, '<br/>')}</p>`;
    })
    .join('\n');

  codeBlocks.forEach((b, i) => {
    const blockHtml = `<div class="code-block"><div class="code-block-head"><span>${esc(b.lang)}</span><button type="button" class="btn btn-ghost btn-sm" data-copy-code="${i}">Copy</button></div><pre><code>${esc(b.code)}</code></pre></div>`;
    text = text.replace(`@@CODEBLOCK_${i}@@`, blockHtml);
  });

  return { html: text, codeBlocks };
}

export function bindCodeCopy(container, codeBlocksMap) {
  container.querySelectorAll('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pre = btn.closest('.code-block')?.querySelector('pre code');
      if (pre) copyText(pre.textContent || '', 'Code copied!');
    });
  });
}

export function statusPillClass(status) {
  const s = String(status || '').toLowerCase();
  if (['paid', 'won', 'accepted', 'completed', 'done', 'live', 'online'].includes(s)) return 'pill-green';
  if (['partially paid', 'review', 'proposal', 'tentative', 'sent'].includes(s)) return 'pill-amber';
  if (['overdue', 'lost', 'declined', 'urgent'].includes(s)) return 'pill-rose';
  if (['in progress', 'meeting', 'contacted', 'ready'].includes(s)) return 'pill-blue';
  if (['planning', 'draft', 'new'].includes(s)) return 'pill-violet';
  return 'pill-neutral';
}

export function openModal({ title, bodyHtml, wide = false, onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  const close = () => { root.innerHTML = ''; };
  root.innerHTML = `
    <div class="modal-backdrop" id="active-modal-backdrop">
      <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button type="button" class="modal-close" id="active-modal-close" aria-label="Close">&times;</button>
        </div>
        <div id="active-modal-body">${bodyHtml}</div>
      </div>
    </div>
  `;
  root.querySelector('#active-modal-close').onclick = close;
  root.querySelector('#active-modal-backdrop').onclick = (e) => {
    if (e.target.id === 'active-modal-backdrop') close();
  };
  if (onMount) onMount(root.querySelector('#active-modal-body'), close);
  return close;
}

export function openDrawer({ title, bodyHtml, onMount }) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  const close = () => { root.innerHTML = ''; };
  root.innerHTML = `
    <div class="drawer-backdrop" id="active-drawer-backdrop">
      <div class="drawer" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button type="button" class="modal-close" id="active-drawer-close" aria-label="Close">&times;</button>
        </div>
        <div id="active-drawer-body">${bodyHtml}</div>
      </div>
    </div>
  `;
  root.querySelector('#active-drawer-close').onclick = close;
  root.querySelector('#active-drawer-backdrop').onclick = (e) => {
    if (e.target.id === 'active-drawer-backdrop') close();
  };
  if (onMount) onMount(root.querySelector('#active-drawer-body'), close);
  return close;
}
