// AI Chat View — clean ChatGPT-style workspace with modes, history, code copy & quick prompts
import { api, bindCodeCopy, copyText, esc, renderMarkdown, toast } from '../api.js';
import { icon } from '../icons.js';
import { consumePrefill, navigate, setPrefill } from '../state.js';

const MODES = ['General', 'Proposal', 'Technical', 'Meeting Notes'];
const QUICK_PROMPTS = [
  { label: 'Draft client reply', mode: 'General', text: 'Write a polite, confident reply to a client asking for a faster delivery date without reducing quality.' },
  { label: 'Generate proposal draft', mode: 'Proposal', text: 'Draft a proposal outline for a full-stack web app with payment gateway integration and 2-week timeline.' },
  { label: 'Estimate project hours', mode: 'General', text: 'Give a realistic hour breakdown and buffer recommendation for a FastAPI + React dashboard project.' },
  { label: 'Summarize latest meeting', mode: 'Meeting Notes', text: 'Summarize my latest client meeting with key requirements and action items.' },
  { label: 'Debug API error', mode: 'Technical', text: 'Give a clean debugging checklist for a 500 error on a payment webhook endpoint.' },
];

export async function renderChat(root, params) {
  let sessions = await api('/api/chats');
  let searchTerm = '';
  let activeId = Number(params.get('id')) || (sessions[0]?.id ?? null);
  let active = activeId ? await api(`/api/chats/${activeId}`) : null;
  let currentMode = active?.mode || 'General';
  let sending = false;

  // Handle prefill from Dashboard or other views
  const prefill = consumePrefill('chat');
  if (prefill && prefill.prompt) {
    currentMode = prefill.mode || 'General';
    const created = await api('/api/chats', { method: 'POST', body: { title: prefill.prompt.slice(0, 44), mode: currentMode } });
    active = await api(`/api/chats/${created.id}/messages`, { method: 'POST', body: { content: prefill.prompt, mode: currentMode } });
    activeId = active.id;
    sessions = await api('/api/chats');
  }

  async function selectSession(id) {
    active = await api(`/api/chats/${id}`);
    activeId = active.id;
    currentMode = active.mode || 'General';
    render();
  }

  async function newSession(mode = currentMode) {
    const created = await api('/api/chats', { method: 'POST', body: { title: 'New Conversation', mode } });
    sessions = await api('/api/chats');
    await selectSession(created.id);
    root.querySelector('#chat-input')?.focus();
  }

  async function sendPrompt(text, modeOverride) {
    const content = String(text || '').trim();
    if (!content || sending) return;
    sending = true;
    const mode = modeOverride || currentMode;
    try {
      if (!active) {
        const created = await api('/api/chats', { method: 'POST', body: { title: content.slice(0, 44), mode } });
        activeId = created.id;
      }
      render();
      active = await api(`/api/chats/${activeId}/messages`, { method: 'POST', body: { content, mode } });
      currentMode = active.mode || mode;
      sessions = await api(`/api/chats${searchTerm ? `?q=${encodeURIComponent(searchTerm)}` : ''}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      sending = false;
      render();
    }
  }

  function render() {
    const msgs = active?.messages || [];
    root.innerHTML = `
      <div class="chat-layout">
        <!-- Left History Pane -->
        <aside class="card chat-pane">
          <button type="button" class="btn btn-primary btn-block btn-sm" id="btn-new-chat">${icon('plus')} New Chat</button>
          <input id="chat-search" class="input" placeholder="Search conversations..." value="${esc(searchTerm)}" style="margin-top:10px;padding:7px 10px;" />
          <div class="chat-history-list" id="chat-hist-list">
            ${sessions.length ? sessions.map((s) => `
              <div class="chat-hist-item ${active?.id === s.id ? 'active' : ''}" data-sid="${s.id}">
                <span class="chat-hist-title" title="${esc(s.title)}">${esc(s.title)}</span>
                <button type="button" class="btn-ghost btn-sm" data-del-sid="${s.id}" style="padding:0 4px;" title="Delete">&times;</button>
              </div>
            `).join('') : '<div class="muted" style="font-size:12px;padding:12px 4px;">No conversations yet.</div>'}
          </div>
        </aside>

        <!-- Center Conversation Pane -->
        <section class="card chat-pane">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-bottom:10px;border-bottom:1px solid var(--border-glass);">
            <div class="seg-group">
              ${MODES.map((m) => `<button type="button" class="seg-btn ${currentMode === m ? 'active' : ''}" data-mode="${m}">${m}</button>`).join('')}
            </div>
            <div style="display:flex;gap:6px;">
              ${msgs.length ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-chat-to-proposal">${icon('file')} Open in Proposals</button>` : ''}
            </div>
          </div>

          <div class="chat-messages" id="chat-messages">
            ${msgs.length ? msgs.map((m, idx) => {
              const md = m.role === 'assistant' ? renderMarkdown(m.content).html : esc(m.content).replace(/\n/g, '<br/>');
              return `
                <div class="chat-msg ${m.role}">
                  <div class="md-body">${md}</div>
                  <div class="chat-msg-foot">
                    <span>${m.role === 'user' ? 'You' : esc(m.engine || 'FreelanceMate AI')}</span>
                    <button type="button" class="btn-ghost btn-sm" data-copy-msg="${idx}" style="padding:1px 6px;">Copy</button>
                    ${m.role === 'user' ? `<button type="button" class="btn-ghost btn-sm" data-edit-msg="${idx}" style="padding:1px 6px;">Edit</button>` : ''}
                  </div>
                </div>
              `;
            }).join('') : `
              <div class="empty-state" style="margin:auto;">
                <img src="/assets/ai-robot.jpg" alt="AI" class="ai-mascot" style="width:78px;height:78px;margin-bottom:12px;" />
                <h4>How can I help your freelance work today?</h4>
                <p>Choose a mode above or tap a quick prompt on the right. Every reply is editable and copyable.</p>
              </div>
            `}
            ${sending ? '<div class="chat-msg assistant"><span class="muted">Thinking...</span></div>' : ''}
          </div>

          <form id="chat-form" class="chat-composer">
            <textarea id="chat-input" class="textarea" style="min-height:46px;max-height:130px;padding:10px 12px;" placeholder="Ask anything in ${esc(currentMode)} mode... (Enter to send, Shift+Enter for newline)"></textarea>
            <button type="submit" class="btn btn-primary" ${sending ? 'disabled' : ''}>${icon('send')} Send</button>
          </form>
        </section>

        <!-- Right Quick Actions Pane -->
        <aside class="card chat-pane chat-right-pane">
          <div class="section-title" style="margin-bottom:10px;">Quick Prompts</div>
          <div class="prompt-list">
            ${QUICK_PROMPTS.map((q, i) => `
              <button type="button" class="prompt-pill" data-qp="${i}">
                ${icon('sparkle')}<span>${esc(q.label)}</span>
              </button>
            `).join('')}
          </div>
          <div style="margin-top:auto;padding:10px;border-radius:11px;background:rgba(124,77,255,0.1);border:1px solid var(--border-subtle);font-size:11.5px;color:var(--text-secondary);">
            <strong style="color:#c4b5fd;">Privacy Note</strong><br/>
            Chats stay inside your local SQLite database. Connect Ollama in Settings for offline LLM replies.
          </div>
        </aside>
      </div>
    `;

    const msgBox = root.querySelector('#chat-messages');
    msgBox.scrollTop = msgBox.scrollHeight;
    bindCodeCopy(msgBox);

    root.querySelector('#btn-new-chat').onclick = () => newSession(currentMode);
    let st = null;
    root.querySelector('#chat-search').oninput = (e) => {
      searchTerm = e.target.value;
      clearTimeout(st);
      st = setTimeout(async () => {
        sessions = await api(`/api/chats${searchTerm ? `?q=${encodeURIComponent(searchTerm)}` : ''}`);
        const list = root.querySelector('#chat-hist-list');
        if (list) {
          list.innerHTML = sessions.map((s) => `
            <div class="chat-hist-item ${active?.id === s.id ? 'active' : ''}" data-sid="${s.id}">
              <span class="chat-hist-title">${esc(s.title)}</span>
              <button type="button" class="btn-ghost btn-sm" data-del-sid="${s.id}" style="padding:0 4px;">&times;</button>
            </div>
          `).join('') || '<div class="muted" style="font-size:12px;padding:10px;">No matches.</div>';
          bindHistory();
        }
      }, 180);
    };

    function bindHistory() {
      root.querySelectorAll('[data-sid]').forEach((el) => {
        el.onclick = (e) => {
          if (e.target.closest('[data-del-sid]')) return;
          selectSession(Number(el.dataset.sid));
        };
      });
      root.querySelectorAll('[data-del-sid]').forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const delId = Number(btn.dataset.delSid);
          await api(`/api/chats/${delId}`, { method: 'DELETE' });
          sessions = await api('/api/chats');
          if (active?.id === delId) {
            active = sessions[0] ? await api(`/api/chats/${sessions[0].id}`) : null;
            activeId = active?.id ?? null;
          }
          render();
        };
      });
    }
    bindHistory();

    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.onclick = async () => {
        currentMode = btn.dataset.mode;
        if (active) await api(`/api/chats/${active.id}`, { method: 'PATCH', body: { mode: currentMode } });
        render();
      };
    });

    root.querySelectorAll('[data-copy-msg]').forEach((btn) => {
      btn.onclick = () => copyText(msgs[Number(btn.dataset.copyMsg)]?.content || '', 'Message copied!');
    });
    root.querySelectorAll('[data-edit-msg]').forEach((btn) => {
      btn.onclick = () => {
        const ta = root.querySelector('#chat-input');
        ta.value = msgs[Number(btn.dataset.editMsg)]?.content || '';
        ta.focus();
      };
    });

    root.querySelectorAll('[data-qp]').forEach((btn) => {
      btn.onclick = () => {
        const q = QUICK_PROMPTS[Number(btn.dataset.qp)];
        sendPrompt(q.text, q.mode);
      };
    });

    const toProp = root.querySelector('#btn-chat-to-proposal');
    if (toProp) {
      toProp.onclick = () => {
        const lastAssistant = [...msgs].reverse().find((m) => m.role === 'assistant');
        setPrefill('proposals', {
          title: active?.title || 'Proposal from AI Chat',
          requirements: lastAssistant?.content || '',
        });
        navigate('/proposals');
      };
    }

    const input = root.querySelector('#chat-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendPrompt(input.value);
      }
    });
    root.querySelector('#chat-form').onsubmit = (e) => {
      e.preventDefault();
      sendPrompt(input.value);
    };
  }

  render();
}
