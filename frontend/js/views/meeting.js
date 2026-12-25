// AI Meeting Assistant View — faithful layout matching Reference Image 2
// Manual transcript mode + optional browser speech recognition + mandatory approval before speaking.
import { api, copyText, esc, openModal, toast } from '../api.js';
import { icon } from '../icons.js';
import { navigate, setPrefill, state } from '../state.js';

function fmtTimer(sec) {
  const s = Math.max(0, Number(sec || 0));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export async function renderMeeting(root, params) {
  let meetings = await api('/api/meetings');
  const clients = await api('/api/clients');
  let activeId = Number(params.get('id')) || (meetings[0]?.id ?? null);
  let active = activeId ? await api(`/api/meetings/${activeId}`) : null;
  let langView = 'EN'; // 'EN' | 'HI'
  let elapsed = active?.duration_seconds || 0;
  let timerHandle = null;
  let activeRec = null;

  function syncTimer() {
    if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
    if (active && active.status === 'Live') {
      timerHandle = setInterval(() => {
        elapsed += 1;
        const el = root.querySelector('#meeting-timer');
        if (el) el.textContent = fmtTimer(elapsed);
      }, 1000);
    }
  }

  async function reloadMeeting(id) {
    active = await api(`/api/meetings/${id}`);
    activeId = active.id;
    elapsed = active.duration_seconds || 0;
    meetings = await api('/api/meetings');
    render();
    syncTimer();
  }

  function openNewMeetingModal() {
    openModal({
      title: 'Start New AI Meeting',
      bodyHtml: `
        <form id="new-meeting-form" class="form-grid">
          <div class="field full">
            <label>Meeting Title</label>
            <input name="title" class="input" placeholder="e.g. FastAPI + Razorpay Discovery Call" required />
          </div>
          <div class="field">
            <label>Client</label>
            <select name="client_id" class="select">
              <option value="">Select client (optional)</option>
              ${clients.map((c) => `<option value="${c.id}">${esc(c.name)} ${c.company ? `(${esc(c.company)})` : ''}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Meeting Mode</label>
            <select name="mode" class="select">
              <option>Hybrid</option>
              <option>Manual Transcript</option>
              <option>Discovery Call</option>
              <option>Technical Review</option>
            </select>
          </div>
          <div class="field full">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" name="consent_confirmed" checked style="accent-color:#7c4dff;" />
              <span>I have participant consent before capturing audio or saving meeting notes.</span>
            </label>
          </div>
          <div class="modal-footer full" style="grid-column:1/-1;">
            <button type="submit" class="btn btn-primary">Create Meeting Workspace</button>
          </div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#new-meeting-form').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const created = await api('/api/meetings', {
            method: 'POST',
            body: {
              title: fd.get('title'),
              client_id: fd.get('client_id') ? Number(fd.get('client_id')) : null,
              mode: fd.get('mode'),
              consent_confirmed: !!fd.get('consent_confirmed'),
            },
          });
          close();
          toast('Meeting workspace created!', 'success');
          await reloadMeeting(created.id);
        };
      },
    });
  }

  function showIntegrationNotice(platform) {
    openModal({
      title: `${platform} — Companion Mode`,
      bodyHtml: `
        <div class="card" style="border-color:rgba(245,158,11,0.4);background:rgba(245,158,11,0.08);">
          <strong style="color:#fbbf24;">Live ${esc(platform)} bot integration is not connected</strong>
          <p class="secondary" style="margin:6px 0 0;font-size:13px;">
            FreelanceMate AI does not simulate fake live ${esc(platform)} audio streams. Keep your ${esc(platform)} call open in another tab, and use <strong>Manual Transcript Mode</strong> or your browser's local microphone input right here for private Hindi explanations and approval-gated English replies.
          </p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary" id="btn-ok-integ">Use Manual Mode</button>
        </div>
      `,
      onMount: (body, close) => { body.querySelector('#btn-ok-integ').onclick = close; },
    });
  }

  function render() {
    if (!active) {
      root.innerHTML = `
        <div class="card empty-state">
          ${icon('video')}
          <h4>No meetings yet</h4>
          <p>Create your first AI meeting workspace for live transcripts, private Hindi explanations, and approval-gated replies.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-new-meeting">${icon('plus')} New Meeting</button>
        </div>
      `;
      root.querySelector('#btn-empty-new-meeting').onclick = openNewMeetingModal;
      return;
    }

    const isLive = active.status === 'Live';
    const isEnded = active.status === 'Ended';
    const replyVal = active.suggested_reply || '';

    root.innerHTML = `
      <!-- Header Row -->
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('video')}</div>
          <div>
            <h1 class="page-title">AI Meeting Assistant</h1>
            <p class="page-subtitle">Real-time meeting support with AI. Understand, respond and take notes.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <select id="meeting-switcher" class="select" style="width:auto;min-width:210px;" title="Switch meeting">
            ${meetings.map((m) => `<option value="${m.id}" ${m.id === active.id ? 'selected' : ''}>${esc(m.title)} (${esc(m.status)})</option>`).join('')}
          </select>
          <div style="display:flex;align-items:center;gap:8px;background:rgba(16,21,54,0.9);border:1px solid var(--border-subtle);border-radius:11px;padding:4px 6px 4px 12px;">
            <span class="secondary" style="font-size:12px;">Meeting Mode:</span>
            <select id="meeting-mode-select" class="select" style="width:auto;padding:5px 10px;background:var(--violet-gradient);border:none;font-weight:600;">
              ${['Hybrid', 'Manual Transcript', 'Discovery Call', 'Technical Review'].map((md) => `<option value="${md}" ${active.mode === md ? 'selected' : ''}>${md}</option>`).join('')}
            </select>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-new-meeting">${icon('plus')} New</button>
        </div>
      </div>

      <div class="meeting-shell">
        <div class="meeting-main">
          <!-- Session Control Bar -->
          <div class="meeting-bar">
            <div class="meeting-bar-group">
              <span class="pill ${isLive ? 'pill-green' : isEnded ? 'pill-neutral' : 'pill-violet'}">
                <span class="dot ${isLive ? 'dot-green' : isEnded ? 'dot-amber' : 'dot-rose'}"></span>
                ${isLive ? 'Live' : isEnded ? 'Ended' : 'Ready'}
              </span>
              <span class="timer-mono" id="meeting-timer">${fmtTimer(elapsed)}</span>
              <span class="muted" style="font-size:12px;">${esc(active.client_name || 'No client linked')}</span>
              <span class="pill pill-amber" title="Zoom/Google Meet bots are not connected — using local manual/mic mode">Manual Mode</span>
            </div>
            <div class="meeting-bar-group">
              <button type="button" class="platform-pill selected" id="btn-gmeet">
                <span style="color:#38bdf8;">●</span> Google Meet
              </button>
              <button type="button" class="platform-pill" id="btn-zoom">
                <span style="color:#60a5fa;">●</span> Zoom
              </button>
              ${isLive
                ? `<button type="button" class="btn btn-danger btn-sm" id="btn-toggle-session">${icon('phoneOff')} End Meeting</button>`
                : `<button type="button" class="btn btn-primary btn-sm" id="btn-toggle-session">${icon('video')} ${isEnded ? 'Reopen Session' : 'Start Session'}</button>`
              }
            </div>
          </div>

          <!-- Center Split: Transcript | Hindi Explanation + Suggested Reply -->
          <div class="meeting-center-grid">
            <div class="card" style="display:flex;flex-direction:column;">
              <div class="card-header">
                <div class="card-header-left">
                  <span style="color:#a78bfa;display:flex;">${icon('mic')}</span>
                  <h2 class="section-title">Live Transcript</h2>
                </div>
                <div class="seg-group">
                  <button type="button" class="seg-btn ${langView === 'EN' ? 'active' : ''}" data-lang="EN">EN</button>
                  <button type="button" class="seg-btn ${langView === 'HI' ? 'active' : ''}" data-lang="HI">⇄ HI</button>
                </div>
              </div>
              <div class="transcript-list" id="transcript-list">
                ${(active.transcript || []).length ? active.transcript.map((t) => `
                  <div class="t-msg">
                    <div class="t-avatar ${t.speaker === 'Client' ? 't-client' : 't-you'}">${t.speaker === 'Client' ? 'C' : 'R'}</div>
                    <div style="flex:1;min-width:0;">
                      <div class="t-meta"><strong>${esc(t.speaker === 'Client' ? 'Client' : 'You')}</strong><span>${esc(t.timestamp_label || '')}</span></div>
                      <div class="t-text">${esc(t.text)}</div>
                      ${langView === 'HI' && t.hindi_translation ? `<div class="t-hi">${esc(t.hindi_translation)}</div>` : ''}
                    </div>
                  </div>
                `).join('') : '<div class="muted" style="padding:18px 8px;text-align:center;">Paste what the client said below to get an instant Hindi explanation and English reply suggestion.</div>'}
              </div>
              <form id="transcript-form" style="display:flex;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-glass);">
                <select name="speaker" class="select" style="width:94px;">
                  <option value="Client">Client</option>
                  <option value="You">You</option>
                </select>
                <input name="text" class="input" placeholder="Add or paste transcript line..." required />
                <button type="submit" class="btn btn-primary btn-sm" id="btn-add-line">${icon('send')}</button>
              </form>
            </div>

            <div class="ai-explain-stack">
              <div class="card">
                <div class="card-header" style="margin-bottom:10px;">
                  <div class="card-header-left">
                    <span style="color:#fbbf24;display:flex;">${icon('sparkle')}</span>
                    <h2 class="section-title">AI Explanation (Hindi)</h2>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-hindi">${icon('copy')} Copy</button>
                </div>
                <div class="hindi-box" id="hindi-explanation-box">${esc(active.hindi_explanation || 'क्लाइंट की बात ट्रांसक्रिप्ट में जोड़ने पर यहाँ हिंदी में आसान मतलब और स्कोप संकेत दिखेंगे।')}</div>
              </div>

              <div class="card">
                <div class="card-header" style="margin-bottom:10px;">
                  <div class="card-header-left">
                    <span style="color:#c4b5fd;display:flex;">${icon('send')}</span>
                    <h2 class="section-title">Suggested Reply (English)</h2>
                  </div>
                  <span class="pill pill-violet">Editable</span>
                </div>
                <textarea id="suggested-reply-input" class="textarea" style="min-height:112px;" placeholder="AI suggested reply will appear here...">${esc(replyVal)}</textarea>
                <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-copy-reply">${icon('copy')} Copy</button>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-use-reply">Use This ${icon('send')}</button>
                </div>
              </div>
            </div>
          </div>

          <!-- Bottom Row: Meeting Notes | Voice Response | Ready to Send -->
          <div class="meeting-bottom-grid">
            <div class="card print-doc">
              <div class="card-header" style="margin-bottom:8px;">
                <div class="card-header-left">
                  <span style="color:#a78bfa;display:flex;">${icon('file')}</span>
                  <h2 class="section-title">Meeting Notes</h2>
                </div>
                <button type="button" class="btn btn-secondary btn-sm no-print" id="btn-download-pdf">${icon('download')} Download PDF</button>
              </div>
              <div id="meeting-notes-list">
                ${(active.notes || []).length ? active.notes.map((n) => `
                  <label class="note-check-row ${n.done ? 'done' : ''}">
                    <input type="checkbox" data-note-id="${n.id}" ${n.done ? 'checked' : ''} />
                    <span style="flex:1;">${esc(n.content)}</span>
                    <button type="button" class="btn-ghost btn-sm no-print" data-del-note="${n.id}" title="Remove" style="padding:0 5px;">&times;</button>
                  </label>
                `).join('') : '<div class="muted" style="font-size:12.5px;padding:8px 0;">No notes yet.</div>'}
              </div>
              <form id="note-form" class="no-print" style="display:flex;gap:6px;margin-top:8px;">
                <input name="content" class="input" placeholder="Add requirement or action item..." style="padding:6px 10px;" required />
                <button type="submit" class="btn btn-secondary btn-sm">Add</button>
              </form>
            </div>

            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;text-align:center;">
              <div class="card-header-left">
                <span style="color:#60a5fa;display:flex;">${icon('mic')}</span>
                <h2 class="section-title">Voice Response</h2>
              </div>
              <div class="voice-wave-box" id="meeting-wave-box" style="padding:18px 0;">
                <div class="wave-bars"><span></span><span></span><span></span><span></span><span></span></div>
                <button type="button" class="mic-orb" id="btn-meeting-mic" title="Capture client/your voice line">
                  ${icon('mic')}
                </button>
                <div class="wave-bars"><span></span><span></span><span></span><span></span><span></span></div>
              </div>
              <div class="muted" id="meeting-mic-hint" style="font-size:12px;">Press to speak (adds line to transcript)</div>
            </div>

            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                  <span style="color:#22c55e;display:flex;">${icon('checkCircle')}</span>
                  <strong style="font-size:15px;">Ready to Send</strong>
                </div>
                <p class="muted" style="margin:0;font-size:12px;">Please approve the response before speaking or sending to client.</p>
                <label style="display:flex;align-items:center;gap:7px;margin-top:10px;font-size:11.5px;color:var(--text-secondary);cursor:pointer;">
                  <input type="checkbox" id="consent-check" ${active.consent_confirmed ? 'checked' : ''} style="accent-color:#22c55e;" />
                  <span>Participant consent confirmed</span>
                </label>
                <label style="display:flex;align-items:center;gap:7px;margin-top:6px;font-size:11.5px;color:var(--text-secondary);cursor:pointer;">
                  <input type="checkbox" id="disclose-ai-check" checked style="accent-color:#7c4dff;" />
                  <span>Disclose AI assistant identity (never impersonate)</span>
                </label>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <button type="button" class="btn btn-primary btn-block" id="btn-approve-speak">
                  ${icon('mic')} Approve & Speak
                </button>
                <button type="button" class="btn btn-secondary btn-block" id="btn-edit-response">
                  ${icon('edit')} Edit Response
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Sidebar: AI Meeting Assistant Mascot & Quick Actions -->
        <aside class="ai-card">
          <img src="/assets/ai-robot.jpg" alt="AI Meeting Assistant" class="ai-mascot ai-mascot-lg" />
          <div class="ai-bubble" style="text-align:center;">
            I'm your AI Meeting Assistant.<br/>Always here to help! 🚀
          </div>
          <div class="section-title" style="text-align:left;margin-bottom:10px;">Quick Actions</div>
          <div class="prompt-list" style="margin-bottom:0;">
            <button type="button" class="prompt-pill" id="qa-summarize">${icon('file')}<span>Summarize Meeting</span></button>
            <button type="button" class="prompt-pill" id="qa-proposal">${icon('rocket')}<span>Generate Proposal</span></button>
            <button type="button" class="prompt-pill" id="qa-followup">${icon('help')}<span>Ask Follow-up Questions</span></button>
            <button type="button" class="prompt-pill" id="qa-save-notes">${icon('download')}<span>Save Notes</span></button>
          </div>
          ${active.summary ? `
            <div style="margin-top:12px;text-align:left;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid var(--border-subtle);font-size:12px;color:var(--text-secondary);">
              <strong style="color:var(--text-primary);display:block;margin-bottom:3px;">Latest Summary</strong>
              ${esc(active.summary)}
            </div>
          ` : ''}
        </aside>
      </div>
    `;

    const trList = root.querySelector('#transcript-list');
    if (trList) trList.scrollTop = trList.scrollHeight;

    // Bind events
    root.querySelector('#meeting-switcher').onchange = (e) => reloadMeeting(Number(e.target.value));
    root.querySelector('#meeting-mode-select').onchange = async (e) => {
      await api(`/api/meetings/${active.id}`, { method: 'PATCH', body: { mode: e.target.value } });
      active.mode = e.target.value;
      toast(`Mode set to ${e.target.value}`);
    };
    root.querySelector('#btn-new-meeting').onclick = openNewMeetingModal;
    root.querySelector('#btn-gmeet').onclick = () => showIntegrationNotice('Google Meet');
    root.querySelector('#btn-zoom').onclick = () => showIntegrationNotice('Zoom');

    root.querySelector('#btn-toggle-session').onclick = async () => {
      const nextStatus = active.status === 'Live' ? 'Ended' : 'Live';
      active = await api(`/api/meetings/${active.id}`, {
        method: 'PATCH',
        body: { status: nextStatus, duration_seconds: elapsed },
      });
      toast(nextStatus === 'Live' ? 'Meeting session started' : 'Meeting ended & saved', nextStatus === 'Live' ? 'success' : 'info');
      render();
      syncTimer();
    };

    root.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.onclick = () => { langView = btn.dataset.lang; render(); };
    });

    root.querySelector('#transcript-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const text = String(fd.get('text') || '').trim();
      const speaker = String(fd.get('speaker') || 'Client');
      if (!text) return;
      const btn = root.querySelector('#btn-add-line');
      btn.disabled = true;
      try {
        active = await api(`/api/meetings/${active.id}/transcript`, {
          method: 'POST',
          body: { speaker, text, auto_note: true },
        });
        if (speaker === 'Client') toast(`AI updated Hindi explanation & reply (${active.engine || 'Local AI'})`, 'success');
        render();
        syncTimer();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };

    root.querySelector('#btn-copy-hindi').onclick = () => copyText(active.hindi_explanation || '', 'Hindi explanation copied!');
    root.querySelector('#btn-copy-reply').onclick = () => copyText(root.querySelector('#suggested-reply-input').value, 'Reply copied!');
    root.querySelector('#btn-use-reply').onclick = async () => {
      const txt = root.querySelector('#suggested-reply-input').value.trim();
      if (!txt) return toast('Write a reply first', 'error');
      await api(`/api/meetings/${active.id}`, { method: 'PATCH', body: { suggested_reply: txt } });
      active.suggested_reply = txt;
      toast('Reply staged — click "Approve & Speak" when ready.', 'success');
    };

    root.querySelector('#consent-check').onchange = async (e) => {
      await api(`/api/meetings/${active.id}`, { method: 'PATCH', body: { consent_confirmed: e.target.checked } });
      active.consent_confirmed = e.target.checked ? 1 : 0;
    };

    root.querySelector('#btn-approve-speak').onclick = async () => {
      let txt = root.querySelector('#suggested-reply-input').value.trim();
      if (!txt) return toast('Enter or generate a reply before approving.', 'error');
      const disclose = root.querySelector('#disclose-ai-check')?.checked;
      const firstName = (state.settings.profile_name || 'Rohit').split(/\s+/)[0];
      const spokenText = disclose && !/ai assistant/i.test(txt)
        ? `Speaking as ${firstName}'s AI assistant: ${txt}`
        : txt;
      active = await api(`/api/meetings/${active.id}/approve`, {
        method: 'POST',
        body: { text: spokenText, add_to_transcript: true },
      });
      try {
        const sp = await api('/api/speech/speak', { method: 'POST', body: { text: spokenText, approved: true } });
        if (sp.spoken) {
          toast('Approved & speaking via macOS voice!', 'success');
        } else if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(spokenText);
          utt.lang = state.settings.speech_lang || 'en-IN';
          window.speechSynthesis.speak(utt);
          toast('Approved & speaking locally!', 'success');
        } else {
          toast('Approved & added to transcript.', 'success');
        }
      } catch {
        toast('Approved & added to transcript.', 'success');
      }
      render();
      syncTimer();
    };

    root.querySelector('#btn-edit-response').onclick = () => {
      const ta = root.querySelector('#suggested-reply-input');
      ta.focus();
      ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    // Notes
    root.querySelectorAll('[data-note-id]').forEach((cb) => {
      cb.onchange = async () => {
        active = await api(`/api/meetings/${active.id}/notes/${cb.dataset.noteId}`, {
          method: 'PATCH',
          body: { done: cb.checked },
        });
        render();
        syncTimer();
      };
    });
    root.querySelectorAll('[data-del-note]').forEach((btn) => {
      btn.onclick = async () => {
        active = await api(`/api/meetings/${active.id}/notes/${btn.dataset.delNote}`, { method: 'DELETE' });
        render();
        syncTimer();
      };
    });
    root.querySelector('#note-form').onsubmit = async (e) => {
      e.preventDefault();
      const content = new FormData(e.target).get('content');
      active = await api(`/api/meetings/${active.id}/notes`, { method: 'POST', body: { content, kind: 'action' } });
      render();
      syncTimer();
    };

    root.querySelector('#btn-download-pdf').onclick = () => window.print();

    // Right Quick Actions
    root.querySelector('#qa-summarize').onclick = async () => {
      const res = await api(`/api/meetings/${active.id}/summarize`, { method: 'POST' });
      active = res;
      openModal({
        title: 'AI Meeting Summary',
        bodyHtml: `<div class="md-body"><p>${esc(res.summary)}</p></div><div class="modal-footer"><button type="button" class="btn btn-secondary" id="sum-copy">Copy Summary</button><button type="button" class="btn btn-primary" id="sum-prop">Create Proposal Draft</button></div>`,
        onMount: (b, close) => {
          b.querySelector('#sum-copy').onclick = () => copyText(res.summary, 'Summary copied');
          b.querySelector('#sum-prop').onclick = () => {
            close();
            setPrefill('proposals', {
              client_id: active.client_id,
              meeting_id: active.id,
              title: `${active.title} Proposal`,
              requirements: (active.notes || []).map((n) => n.content).join('\n') || active.summary,
            });
            navigate('/proposals');
          };
        },
      });
      render();
      syncTimer();
    };

    root.querySelector('#qa-proposal').onclick = () => {
      const reqs = (active.notes || []).map((n) => n.content).join('\n')
        || (active.transcript || []).filter((t) => t.speaker === 'Client').map((t) => t.text).join('\n');
      setPrefill('proposals', {
        client_id: active.client_id,
        meeting_id: active.id,
        title: `${active.title} Proposal`,
        requirements: reqs,
      });
      navigate('/proposals');
    };

    root.querySelector('#qa-followup').onclick = async () => {
      const res = await api(`/api/meetings/${active.id}/followup-questions`, { method: 'POST' });
      openModal({
        title: 'Suggested Follow-up Questions',
        bodyHtml: res.questions.map((q) => `
          <div class="card" style="padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <span style="font-size:13px;">${esc(q)}</span>
            <button type="button" class="btn btn-primary btn-sm" data-use-q="${esc(q)}">Use</button>
          </div>
        `).join(''),
        onMount: (b, close) => {
          b.querySelectorAll('[data-use-q]').forEach((btn) => {
            btn.onclick = () => {
              root.querySelector('#suggested-reply-input').value = btn.dataset.useQ;
              close();
              toast('Question inserted into Suggested Reply');
            };
          });
        },
      });
    };

    root.querySelector('#qa-save-notes').onclick = async () => {
      await api(`/api/meetings/${active.id}`, { method: 'PATCH', body: { duration_seconds: elapsed } });
      toast('Meeting notes & state saved to SQLite!', 'success');
    };

    // Browser Mic -> transcript
    const micBtn = root.querySelector('#btn-meeting-mic');
    const wave = root.querySelector('#meeting-wave-box');
    const hint = root.querySelector('#meeting-mic-hint');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    micBtn.onclick = () => {
      if (!active.consent_confirmed) {
        return toast('Please confirm participant consent before recording audio.', 'error');
      }
      if (!SpeechRec) {
        return toast('Browser speech recognition not supported — type/paste into the transcript box.', 'info');
      }
      if (activeRec) { activeRec.stop(); activeRec = null; return; }
      activeRec = new SpeechRec();
      activeRec.lang = state.settings.speech_lang || 'en-IN';
      wave.classList.add('active');
      micBtn.classList.add('recording');
      hint.textContent = 'Listening... click again to stop';
      activeRec.onresult = async (ev) => {
        const text = ev.results[0][0].transcript;
        active = await api(`/api/meetings/${active.id}/transcript`, {
          method: 'POST',
          body: { speaker: 'Client', text, auto_note: true },
        });
        toast('Voice line transcribed & analyzed!', 'success');
        render();
        syncTimer();
      };
      activeRec.onend = () => {
        wave.classList.remove('active');
        micBtn.classList.remove('recording');
        hint.textContent = 'Press to speak (adds line to transcript)';
        activeRec = null;
      };
      activeRec.start();
    };
  }

  render();
  syncTimer();

  return () => {
    if (timerHandle) clearInterval(timerHandle);
    if (activeRec) { try { activeRec.stop(); } catch { /* ignore */ } }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };
}
