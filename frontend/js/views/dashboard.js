// Dashboard View — faithful dark navy + violet design connected to live SQLite API
import { api, esc, money, toast } from '../api.js';
import { renderAreaChart, sparklineSvg } from '../charts.js';
import { icon } from '../icons.js';
import { getCurrency, getFirstName, navigate, setPrefill } from '../state.js';

function greetingWord() {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function projectStyle(category) {
  switch ((category || '').toLowerCase()) {
    case 'crm': return { bg: 'linear-gradient(135deg,#0ea5e9,#2563eb)', ic: 'chart', bar: '#3b82f6' };
    case 'payment': return { bg: 'linear-gradient(135deg,#f59e0b,#ea580c)', ic: 'card', bar: '#f59e0b' };
    default: return { bg: 'linear-gradient(135deg,#6366f1,#a855f7)', ic: 'code', bar: '#22c55e' };
  }
}

export async function renderDashboard(root) {
  let range = '3M';
  let data = await api(`/api/dashboard?range=${range}`);
  const cur = data.settings?.currency_symbol || getCurrency();
  const firstName = (data.settings?.profile_name || getFirstName()).trim().split(/\s+/)[0] || 'Rohit';

  function render() {
    const k = data.kpis;
    const isDemo = data.has_demo_data;
    const aiOnlineLabel = data.ai?.connected ? 'Ollama Online' : 'Online (Local AI)';

    root.innerHTML = `
      <div class="dash-grid">
        <div class="dash-main">
          <!-- Hero Greeting Banner -->
          <section class="hero-banner">
            <div class="hero-text">
              <div class="hero-emoji">👋</div>
              <div>
                <h1 class="hero-title">${greetingWord()}, ${esc(firstName)}!</h1>
                <p class="hero-sub">
                  Your AI assistant is ready to help you grow your freelance business 🚀
                  ${isDemo ? ' <span class="pill pill-amber" style="margin-left:8px;vertical-align:middle;">Demo Data</span>' : ''}
                </p>
              </div>
            </div>
            <div class="hero-target" aria-hidden="true">🎯</div>
          </section>

          <!-- 4 Glowing KPI Cards -->
          <section class="kpi-grid">
            <div class="kpi-card kpi-blue" data-go="/clients">
              <div class="kpi-icon">${icon('users')}</div>
              <div class="kpi-label">Total Clients</div>
              <div class="kpi-bottom">
                <div>
                  <span class="kpi-value">${k.total_clients}</span>
                  <span class="kpi-delta" style="color:#60a5fa;">CRM</span>
                </div>
                ${sparklineSvg([3, 5, 4, 7, 6, 9, Math.max(4, k.total_clients)], '#38bdf8', 'sp1')}
              </div>
            </div>
            <div class="kpi-card kpi-green" data-go="/projects">
              <div class="kpi-icon">${icon('briefcase')}</div>
              <div class="kpi-label">Active Projects</div>
              <div class="kpi-bottom">
                <div>
                  <span class="kpi-value">${k.active_projects}</span>
                  <span class="kpi-delta" style="color:#4ade80;">Live</span>
                </div>
                ${sparklineSvg([2, 3, 2, 4, 3, 5, Math.max(2, k.active_projects)], '#22c55e', 'sp2')}
              </div>
            </div>
            <div class="kpi-card kpi-violet" data-go="/analytics">
              <div class="kpi-icon">${icon('rupee')}</div>
              <div class="kpi-label">This Month Earnings</div>
              <div class="kpi-bottom">
                <div>
                  <span class="kpi-value">${esc(money(k.month_earnings, cur))}</span>
                </div>
                ${sparklineSvg([10, 18, 16, 26, 30, 42, Math.max(15, Math.round(k.month_earnings / 3000))], '#a855f7', 'sp3')}
              </div>
            </div>
            <div class="kpi-card kpi-amber" data-go="/projects">
              <div class="kpi-icon">${icon('checkCircle')}</div>
              <div class="kpi-label">Pending Tasks</div>
              <div class="kpi-bottom">
                <div>
                  <span class="kpi-value">${k.pending_tasks}</span>
                  <span class="kpi-delta" style="color:#fbbf24;">Open</span>
                </div>
                ${sparklineSvg([9, 8, 10, 7, 6, 8, Math.max(1, k.pending_tasks)], '#f59e0b', 'sp4')}
              </div>
            </div>
          </section>

          <!-- Earnings Overview Area Chart -->
          <section class="card">
            <div class="card-header">
              <div class="card-header-left">
                <span style="color:#a78bfa;display:flex;">${icon('chart')}</span>
                <h2 class="section-title">Earnings Overview</h2>
                <span class="pill pill-violet">${esc(money(data.earnings.total, cur))} in ${range}</span>
              </div>
              <div class="seg-group" id="dash-range-tabs">
                ${['7D', '30D', '3M', '1Y'].map((r) => `
                  <button type="button" class="seg-btn ${range === r ? 'active' : ''}" data-range="${r}">${r}</button>
                `).join('')}
              </div>
            </div>
            <div class="chart-container" id="dash-earnings-chart"></div>
          </section>

          <!-- Bottom 2 Columns: My Projects + Upcoming Schedule -->
          <section class="dash-bottom-grid">
            <div class="card">
              <div class="card-header">
                <h2 class="section-title">My Projects</h2>
                <a href="#/projects" class="btn btn-ghost btn-sm" style="color:#a78bfa;">View All →</a>
              </div>
              ${data.projects.length ? data.projects.slice(0, 3).map((p) => {
                const st = projectStyle(p.category);
                return `
                  <div class="proj-row" data-proj="${p.id}">
                    <div class="proj-badge" style="background:${st.bg};">${icon(st.ic)}</div>
                    <div class="proj-info">
                      <div class="proj-name">${esc(p.name)}</div>
                      <div class="proj-meta">${esc(p.status)}${p.due_date ? ` • Due ${esc(p.due_date)}` : ''}</div>
                    </div>
                    <div class="proj-prog-wrap">
                      <div class="progress"><div style="width:${p.progress}%;background:${st.bar};"></div></div>
                      <span>${p.progress}%</span>
                    </div>
                  </div>
                `;
              }).join('') : '<div class="muted" style="padding:18px 0;">No active projects yet.</div>'}
            </div>

            <div class="card">
              <div class="card-header">
                <h2 class="section-title">Upcoming Schedule</h2>
                <a href="#/meeting" class="btn btn-ghost btn-sm" style="color:#a78bfa;">Open Meetings →</a>
              </div>
              ${data.schedule.length ? data.schedule.map((s) => {
                const badgeBg = s.kind === 'meeting' ? 'rgba(124,77,255,0.25)' : s.kind === 'deadline' ? 'rgba(244,63,94,0.22)' : 'rgba(34,197,94,0.22)';
                const badgeColor = s.kind === 'meeting' ? '#c4b5fd' : s.kind === 'deadline' ? '#fb7185' : '#4ade80';
                const icName = s.kind === 'meeting' ? 'video' : s.kind === 'deadline' ? 'flag' : 'bell';
                const btnCls = s.badge === 'primary' ? 'btn-primary' : s.badge === 'danger' ? 'btn-danger' : 'btn-success';
                return `
                  <div class="sched-row">
                    <div class="proj-badge" style="background:${badgeBg};color:${badgeColor};">${icon(icName)}</div>
                    <div class="sched-info">
                      <strong>${esc(s.title)}</strong>
                      <span>${esc(s.subtitle)}</span>
                    </div>
                    <a href="${esc(s.route)}" class="btn ${btnCls} btn-sm">${esc(s.action_label)}</a>
                  </div>
                `;
              }).join('') : '<div class="muted" style="padding:18px 0;">No upcoming events right now.</div>'}
            </div>
          </section>
        </div>

        <!-- Right Rail: AI Robot Assistant + Quick Actions -->
        <aside class="dash-rail">
          <div class="ai-card">
            <div class="ai-hero-row">
              <img src="/assets/ai-robot.jpg" alt="FreelanceMate AI Assistant" class="ai-mascot" />
              <div>
                <div style="font-size:15px;font-weight:700;">FreelanceMate AI</div>
                <div class="muted" style="font-size:11.5px;">Your Personal Assistant</div>
                <div style="margin-top:6px;display:flex;align-items:center;gap:6px;font-size:11.5px;color:#4ade80;">
                  <span class="dot dot-green"></span>
                  <span>${esc(aiOnlineLabel)}</span>
                </div>
              </div>
            </div>
            <div class="ai-bubble">
              Hello ${esc(firstName)}! 👋<br/>How can I help you today?
            </div>
            <div class="prompt-list">
              <button type="button" class="prompt-pill" data-prompt="Summarize latest meeting" data-mode="Meeting Notes">
                ${icon('calendar')}<span>Summarize latest meeting</span>
              </button>
              <button type="button" class="prompt-pill" data-prompt="Generate a client proposal for a FastAPI + Razorpay project" data-mode="Proposal">
                ${icon('send')}<span>Generate a proposal</span>
              </button>
              <button type="button" class="prompt-pill" data-route="/technical">
                ${icon('code')}<span>Explain this code</span>
              </button>
              <button type="button" class="prompt-pill" data-prompt="Plan milestones and tasks for my next freelance web app project" data-mode="General">
                ${icon('checkCircle')}<span>Plan my next project</span>
              </button>
            </div>
            <div class="voice-wave-box" id="dash-voice-box">
              <div class="wave-bars"><span></span><span></span><span></span><span></span><span></span></div>
              <button type="button" class="mic-orb" id="dash-mic-btn" title="Voice prompt (Browser Speech API)">
                ${icon('mic')}
              </button>
              <div class="wave-bars"><span></span><span></span><span></span><span></span><span></span></div>
            </div>
            <div class="muted" id="dash-voice-hint" style="font-size:11px;">Tap mic to ask by voice</div>
          </div>

          <div class="card">
            <h2 class="section-title" style="margin-bottom:12px;">Quick Actions</h2>
            <div class="quick-grid-2x2">
              <button type="button" class="quick-tile qt-violet" data-go="/meeting">
                ${icon('video')}<span>Start Meeting</span>
              </button>
              <button type="button" class="quick-tile qt-green" data-go="/proposals">
                ${icon('plus')}<span>New Proposal</span>
              </button>
              <button type="button" class="quick-tile qt-blue" data-go="/clients">
                ${icon('users')}<span>Add Client</span>
              </button>
              <button type="button" class="quick-tile qt-amber" data-go="/estimator">
                ${icon('calc')}<span>Estimate Project</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    `;

    renderAreaChart(root.querySelector('#dash-earnings-chart'), data.earnings.points, cur);

    root.querySelectorAll('[data-go]').forEach((el) => {
      el.addEventListener('click', () => navigate(el.dataset.go));
    });
    root.querySelectorAll('[data-proj]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/projects?id=${el.dataset.proj}`));
    });
    root.querySelectorAll('[data-prompt]').forEach((el) => {
      el.addEventListener('click', () => {
        setPrefill('chat', { prompt: el.dataset.prompt, mode: el.dataset.mode || 'General' });
        navigate('/chat');
      });
    });
    root.querySelectorAll('[data-route]').forEach((el) => {
      el.addEventListener('click', () => navigate(el.dataset.route));
    });
    root.querySelectorAll('[data-range]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        range = btn.dataset.range;
        data = await api(`/api/dashboard?range=${range}`);
        render();
      });
    });

    // Optional browser SpeechRecognition -> jump to AI Chat
    const micBtn = root.querySelector('#dash-mic-btn');
    const waveBox = root.querySelector('#dash-voice-box');
    const hint = root.querySelector('#dash-voice-hint');
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    micBtn.onclick = () => {
      if (!SpeechRec) {
        toast('Voice input unavailable in this browser — opening AI Chat.', 'info');
        navigate('/chat');
        return;
      }
      const rec = new SpeechRec();
      rec.lang = data.settings?.speech_lang || 'en-IN';
      waveBox.classList.add('active');
      micBtn.classList.add('recording');
      hint.textContent = 'Listening... speak your question';
      rec.onresult = (ev) => {
        const text = ev.results[0][0].transcript;
        setPrefill('chat', { prompt: text, mode: 'General' });
        navigate('/chat');
      };
      rec.onerror = () => {
        hint.textContent = 'Could not capture audio — try again or use AI Chat';
      };
      rec.onend = () => {
        waveBox.classList.remove('active');
        micBtn.classList.remove('recording');
      };
      rec.start();
    };
  }

  render();
}
