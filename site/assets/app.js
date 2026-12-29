document.addEventListener('DOMContentLoaded', () => {
  const FORM_ENDPOINT = '/api/contact';
  const HEALTH_ENDPOINT = '/api/health';
  const REPOS_JSON_URL = '/assets/repos.json';
  const GH_ORG_URL = 'https://github.com/RockAutomaton';

  // 1. Dynamic copyright year
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // 2. Dark / Light mode toggle
  const html = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const themeLabel = document.getElementById('theme-label');

  function updateThemeLabel() {
    if (themeLabel) {
      themeLabel.textContent = html.classList.contains('dark') ? 'Light' : 'Dark';
    }
  }
  updateThemeLabel();

  function toggleTheme() {
    html.classList.toggle('dark');
    try {
      localStorage.setItem('theme', html.classList.contains('dark') ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
    updateThemeLabel();
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', toggleTheme);
  }

  // 3. Mobile navigation toggle
  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener('click', () => {
      const isHidden = mobileMenu.classList.toggle('hidden');
      menuBtn.setAttribute('aria-expanded', String(!isHidden));
    });

    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.add('hidden');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // 4. Print / Save CV buttons (ensure light mode while printing)
  let wasDarkBeforePrint = false;
  window.addEventListener('beforeprint', () => {
    wasDarkBeforePrint = html.classList.contains('dark');
    if (wasDarkBeforePrint) {
      html.classList.remove('dark');
    }
  });
  window.addEventListener('afterprint', () => {
    if (wasDarkBeforePrint) {
      html.classList.add('dark');
      wasDarkBeforePrint = false;
    }
  });

  ['print-cv-btn', 'print-cv-btn-secondary'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => window.print());
    }
  });

  // 5. Toast notification helper
  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('opacity-0');
    toast.classList.add('opacity-100');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('opacity-100');
      toast.classList.add('opacity-0');
    }, 3200);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'true');
        ta.className = 'sr-only';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg);
    } catch {
      showToast('Could not copy — please select and copy manually.');
    }
  }

  function prefillContact(offerName, briefText) {
    const offerSelect = document.getElementById('offer');
    if (offerSelect && offerName) {
      const match = Array.from(offerSelect.options).find(
        (opt) => opt.value === offerName || opt.textContent.trim() === offerName
      );
      if (match) offerSelect.value = match.value;
    }
    const messageEl = document.getElementById('message');
    if (messageEl && typeof briefText === 'string' && briefText.trim().length > 0) {
      messageEl.value = briefText.trim();
    }
    const contactSection = document.getElementById('contact');
    if (contactSection) {
      contactSection.scrollIntoView({ behavior: 'smooth' });
    }
    const nameInput = document.getElementById('name');
    if (nameInput) nameInput.focus({ preventScroll: true });
  }

  // 6. Service row "Enquire" buttons -> pre-select topic & scroll to form
  document.querySelectorAll('.offer-select-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefillContact(btn.getAttribute('data-offer') || '');
    });
  });

  // 7. Project category filter tabs
  const filterButtons = document.querySelectorAll('.filter-btn');
  const projectCards = document.querySelectorAll('.project-card');
  if (filterButtons.length && projectCards.length) {
    const activeClasses = ['bg-ink', 'text-paper', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const inactiveClasses = ['text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.getAttribute('data-filter') || 'all';

        filterButtons.forEach((b) => {
          b.classList.remove(...activeClasses);
          b.classList.add(...inactiveClasses);
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.remove(...inactiveClasses);
        btn.classList.add(...activeClasses);
        btn.setAttribute('aria-pressed', 'true');

        projectCards.forEach((card) => {
          const category = card.getAttribute('data-category');
          card.classList.toggle('hidden', filter !== 'all' && category !== filter);
        });
      });
    });
  }

  // 8. One-click clone command buttons
  document.querySelectorAll('[data-copy-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = btn.getAttribute('data-copy-cmd');
      if (cmd) copyText(cmd, 'Copied git clone command.');
    });
  });

  // 9. Hydrate build-time GitHub repo metadata from /assets/repos.json
  (async () => {
    const slots = document.querySelectorAll('[data-repo-meta]');
    if (!slots.length) return;
    try {
      const res = await fetch(REPOS_JSON_URL, { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.repos) return;

      const fmt = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
      slots.forEach((slot) => {
        const name = slot.getAttribute('data-repo-meta');
        const repo = name ? data.repos[name] : null;
        if (!repo) return;
        const parts = [];
        if (repo.stars > 0) parts.push(`★ ${repo.stars}`);
        if (repo.pushedAt) {
          const d = new Date(repo.pushedAt);
          if (!Number.isNaN(d.getTime())) parts.push(`Updated ${fmt.format(d)}`);
        }
        if (parts.length) slot.textContent = parts.join(' · ');
      });
    } catch {
      // Keep static fallback text
    }
  })();

  // 9b. Pure-DOM syntax highlighters (zero innerHTML, strict-CSP safe)
  function appendTok(parent, text, cls) {
    if (!cls) {
      parent.appendChild(document.createTextNode(text));
      return;
    }
    const span = document.createElement('span');
    span.className = cls;
    span.textContent = text;
    parent.appendChild(span);
  }

  function renderJsonHighlighted(el, obj) {
    if (!el) return;
    const text = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    el.textContent = '';
    const tokenRe = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > last) {
        appendTok(el, text.slice(last, match.index), null);
      }
      if (match[1] !== undefined) {
        if (match[2]) {
          appendTok(el, match[1], 'tok-key');
          appendTok(el, match[2], null);
        } else {
          appendTok(el, match[1], 'tok-str');
        }
      } else if (match[3] !== undefined) {
        appendTok(el, match[3], 'tok-bool');
      } else {
        appendTok(el, match[0], 'tok-num');
      }
      last = tokenRe.lastIndex;
    }
    if (last < text.length) appendTok(el, text.slice(last), null);
  }

  function renderBicepHighlighted(el, code) {
    if (!el) return;
    el.textContent = '';
    const tokenRe = /(\/\/[^\n]*)|('(?:\\.|[^'\\])*')|\b(module|param|var|resource|output|true|false)\b|\b(\d+)\b/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(code)) !== null) {
      if (match.index > last) {
        appendTok(el, code.slice(last, match.index), null);
      }
      if (match[1]) appendTok(el, match[1], 'tok-cmt');
      else if (match[2]) appendTok(el, match[2], 'tok-str');
      else if (match[3]) appendTok(el, match[3], 'tok-kw');
      else if (match[4]) appendTok(el, match[4], 'tok-num');
      last = tokenRe.lastIndex;
    }
    if (last < code.length) appendTok(el, code.slice(last), null);
  }

  function renderKqlHighlighted(el, query) {
    if (!el) return;
    el.textContent = '';
    const tokenRe = /("(?:\\.|[^"\\])*")|\b(where|extend|project|order|by|desc|asc|has|parse_json|tostring|todouble|toint)\b/g;
    let last = 0;
    let match;
    while ((match = tokenRe.exec(query)) !== null) {
      if (match.index > last) {
        appendTok(el, query.slice(last, match.index), null);
      }
      if (match[1]) appendTok(el, match[1], 'tok-str');
      else if (match[2]) appendTok(el, match[2], 'tok-kw');
      last = tokenRe.lastIndex;
    }
    if (last < query.length) appendTok(el, query.slice(last), null);
  }

  // 10. Workbench Tabs + Live Entra MCP Pipeline Inspector
  const labTabBtns = document.querySelectorAll('.lab-tab-btn');
  const labPanels = {
    mcp: document.getElementById('lab-panel-mcp'),
    alerts: document.getElementById('lab-panel-alerts'),
  };
  if (labTabBtns.length) {
    const ltActive = ['bg-ink', 'text-paper', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const ltInactive = ['text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    labTabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-lab-tab');
        labTabBtns.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-selected', String(active));
          b.classList.remove(...(active ? ltInactive : ltActive));
          b.classList.add(...(active ? ltActive : ltInactive));
        });
        Object.entries(labPanels).forEach(([key, panel]) => {
          if (panel) panel.classList.toggle('hidden', key !== target);
        });
      });
    });
  }

  const simPipelineEl = document.getElementById('sim-pipeline');
  const simRequestCode = document.getElementById('sim-request-code');
  const simResponseCode = document.getElementById('sim-response-code');
  const simStatusBadge = document.getElementById('sim-status-badge');
  const simExecBadge = document.getElementById('sim-exec-badge');
  const simSigPill = document.getElementById('sim-sig-pill');
  const simVerdict = document.getElementById('sim-verdict');
  const simQuota = document.getElementById('sim-quota');
  const simRunBtn = document.getElementById('sim-run-btn');
  const simToolSelect = document.getElementById('sim-tool-select');
  const simSourceLink = document.getElementById('sim-source-link');
  const simStackBtns = document.querySelectorAll('.sim-stack-btn');
  const simScenarioBtns = document.querySelectorAll('.sim-scenario-btn');
  const simViewBtns = document.querySelectorAll('.sim-view-btn');

  if (simPipelineEl && simRequestCode && simResponseCode && simRunBtn) {
    const MCP_DEMO_ENDPOINT = '/api/mcp-demo';
    const simState = {
      stack: 'python',
      scenario: 'valid',
      tool: 'get_service_health',
      view: 'response',
      lastPayload: null,
      cooldown: false,
    };

    const STACK_SOURCES = {
      python: `${GH_ORG_URL}/azure-entra-fastmcp-starter/blob/main/src/entra_fastmcp/auth.py`,
      dotnet: `${GH_ORG_URL}/azure-entra-mcp-dotnet-starter/blob/main/src/EntraMcpStarter/Auth/EntraJwtSetup.cs`,
    };

    const INITIAL_PIPELINE = [
      { id: 'bearer', label: '1. Bearer JWT', status: 'idle', detail: 'Authorization header' },
      { id: 'signature_exp', label: '2. Signature & Exp', status: 'idle', detail: 'HS256 + exp claim' },
      { id: 'scope_role', label: '3. Scope / Role', status: 'idle', detail: 'scp: mcp.invoke' },
      { id: 'tool_audit', label: '4. Tool & Audit', status: 'idle', detail: 'JSON-RPC + audit log' },
    ];

    const TOOL_ARGS = {
      get_service_health: { region: 'uksouth' },
      check_dlq_backlog: { namespace: 'sb-prod-uksouth', maxItems: 5 },
      list_expiring_secrets: { vault: 'kv-prod-uksouth', withinDays: 30 },
    };

    const DEFAULT_KQL = [
      'ContainerAppConsoleLogs_CL',
      '| where Log_s has "mcp_"',
      '| extend audit = parse_json(Log_s)',
      '| project TimeGenerated, user_sub = tostring(audit.user_sub), tool_name = tostring(audit.tool_name),',
      '    latency_ms = todouble(audit.latency_ms), token_count = toint(audit.token_count), status = tostring(audit.status)',
      '| order by TimeGenerated desc',
    ].join('\n');

    function renderPipeline(stages) {
      simPipelineEl.textContent = '';
      stages.forEach((stage) => {
        const card = document.createElement('div');
        let borderCls = 'border-stoneborder dark:border-darkborder bg-paper/60 dark:bg-white/[0.02]';
        let dotCls = 'bg-neutral-400';
        let statusText = 'ready';
        if (stage.status === 'pass') {
          borderCls = 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10';
          dotCls = 'bg-emerald-500';
          statusText = 'pass';
        } else if (stage.status === 'fail') {
          borderCls = 'border-rose-500/60 bg-rose-500/5 dark:bg-rose-500/10';
          dotCls = 'bg-rose-500';
          statusText = 'blocked';
        } else if (stage.status === 'skipped') {
          borderCls = 'border-stoneborder/60 dark:border-darkborder/60 opacity-55';
          dotCls = 'bg-neutral-500';
          statusText = 'skipped';
        }
        card.className = `px-3 py-2 rounded-md border transition-colors ${borderCls}`;
        const top = document.createElement('div');
        top.className = 'flex items-center justify-between gap-1.5 font-mono text-[11px] font-medium';
        const left = document.createElement('span');
        left.className = 'flex items-center gap-1.5';
        const dot = document.createElement('span');
        dot.className = `w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`;
        const lbl = document.createElement('span');
        lbl.textContent = stage.label;
        left.appendChild(dot);
        left.appendChild(lbl);
        const st = document.createElement('span');
        st.className = 'text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400';
        st.textContent = statusText;
        top.appendChild(left);
        top.appendChild(st);
        const detail = document.createElement('div');
        detail.className = 'mt-1 font-mono text-[10px] text-neutral-500 dark:text-neutral-400 truncate';
        detail.textContent = stage.detail;
        card.appendChild(top);
        card.appendChild(detail);
        simPipelineEl.appendChild(card);
      });
    }

    function renderRequestPreview() {
      const preview = {
        authorization: simState.scenario === 'expired' ? 'Bearer <expired-jwt>' : 'Bearer <entra-jwt>',
        decoded_claims: {
          aud: 'api://rock-automaton-mcp',
          oid: simState.scenario === 'scope' ? '3b91e04c-22a8-4f10-8a11' : '7f4c2a1b-91d4-4e20-9c31',
          scp: simState.scenario === 'scope' ? 'user.read' : 'mcp.invoke',
          exp: simState.scenario === 'expired' ? '<past>' : '<+59m>',
        },
        mcp_request: {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: {
            name: simState.tool,
            arguments: TOOL_ARGS[simState.tool] || {},
          },
        },
      };
      renderJsonHighlighted(simRequestCode, preview);
      if (simSourceLink) simSourceLink.href = STACK_SOURCES[simState.stack] || STACK_SOURCES.python;
    }

    function renderResponsePane() {
      const p = simState.lastPayload;
      if (!p) {
        if (simState.view === 'kql') {
          renderKqlHighlighted(simResponseCode, DEFAULT_KQL);
        } else if (simState.view === 'audit') {
          renderJsonHighlighted(simResponseCode, {
            hint: 'Click "Run Live Request" to execute real JWT validation on Azure Functions and inspect the emitted audit event.',
          });
        } else {
          renderJsonHighlighted(simResponseCode, {
            hint: 'Click "Run Live Request" to execute POST /api/mcp-demo (rate-capped at 15 runs / 10m per IP).',
          });
        }
        return;
      }

      if (simState.view === 'audit') {
        renderJsonHighlighted(simResponseCode, p.auditEvent);
      } else if (simState.view === 'kql') {
        renderKqlHighlighted(simResponseCode, p.kqlQuery);
      } else {
        const display = p.wwwAuthenticate
          ? { 'www-authenticate': p.wwwAuthenticate, body: p.mcpResponse }
          : p.mcpResponse;
        renderJsonHighlighted(simResponseCode, display);
      }
    }

    function setStatusBadge(code, text) {
      if (!simStatusBadge) return;
      const allCls = [
        'bg-emerald-500/15', 'text-emerald-700', 'dark:text-emerald-300',
        'bg-rose-500/15', 'text-rose-700', 'dark:text-rose-300',
        'bg-amber-500/15', 'text-amber-700', 'dark:text-amber-300',
      ];
      simStatusBadge.classList.remove(...allCls);
      if (code === 200) simStatusBadge.classList.add('bg-emerald-500/15', 'text-emerald-700', 'dark:text-emerald-300');
      else if (code === 401) simStatusBadge.classList.add('bg-rose-500/15', 'text-rose-700', 'dark:text-rose-300');
      else simStatusBadge.classList.add('bg-amber-500/15', 'text-amber-700', 'dark:text-amber-300');
      simStatusBadge.textContent = `${code} ${text}`;
    }

    async function runLiveDemo() {
      if (simState.cooldown) return;
      simState.cooldown = true;
      simRunBtn.disabled = true;
      simRunBtn.textContent = 'Running…';
      if (simExecBadge) simExecBadge.textContent = 'Executing…';

      try {
        const t0 = performance.now();
        const res = await fetch(MCP_DEMO_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            stack: simState.stack,
            scenario: simState.scenario,
            tool: simState.tool,
          }),
        });
        const elapsed = Math.round(performance.now() - t0);
        const payload = await res.json();

        if (res.status === 429) {
          setStatusBadge(429, 'Rate Limited');
          if (simVerdict) simVerdict.textContent = payload.error || 'Demo rate limit reached. Try again shortly.';
          if (simQuota) simQuota.textContent = '0 / 15 runs · wait 10m';
          if (simExecBadge) simExecBadge.textContent = 'Locked (429)';
          return;
        }
        if (!res.ok) {
          throw new Error(payload.error || `HTTP ${res.status}`);
        }

        simState.lastPayload = payload;
        renderJsonHighlighted(simRequestCode, {
          authorization: 'Bearer <signed-hs256-jwt>',
          header: payload.jwt.header,
          claims: payload.jwt.claims,
          mcp_request: payload.mcpRequest,
        });
        if (simSigPill) {
          simSigPill.textContent = payload.jwt.signatureVerified ? 'HS256 · sig valid' : 'HS256 · invalid';
        }
        if (simSourceLink && payload.sourceUrl) simSourceLink.href = payload.sourceUrl;
        setStatusBadge(payload.simulatedStatus, payload.simulatedStatusText);
        if (simVerdict) simVerdict.textContent = payload.verdict;
        if (simExecBadge) simExecBadge.textContent = `Live Azure Function · ${elapsed}ms`;
        if (simQuota && payload.rateLimit) {
          simQuota.textContent = `${payload.rateLimit.remaining} / ${payload.rateLimit.limit} runs · ${payload.rateLimit.windowMinutes}m limit`;
        }
        renderResponsePane();

        // Animate 4-stage pipeline lighting up sequentially
        const stages = payload.pipeline || [];
        renderPipeline(INITIAL_PIPELINE);
        stages.forEach((_, idx) => {
          setTimeout(() => {
            renderPipeline(
              stages.map((s, i) => (i <= idx ? s : INITIAL_PIPELINE[i]))
            );
          }, (idx + 1) * 90);
        });
      } catch (err) {
        if (simVerdict) simVerdict.textContent = `Could not reach /api/mcp-demo: ${err.message || 'network error'}`;
        if (simExecBadge) simExecBadge.textContent = 'Offline';
      } finally {
        setTimeout(() => {
          simState.cooldown = false;
          simRunBtn.disabled = false;
          simRunBtn.textContent = 'Run Live Request →';
        }, 800);
      }
    }

    const stackActive = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const stackInactive = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    const scenActive = ['border-accent/60', 'text-accent', 'dark:border-accentdark/70', 'dark:text-accentdark', 'bg-accent/5', 'dark:bg-accentdark/10'];
    const scenInactive = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

    simStackBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        simState.stack = btn.getAttribute('data-sim-stack') || 'python';
        simStackBtns.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-pressed', String(active));
          b.classList.remove(...(active ? stackInactive : stackActive));
          b.classList.add(...(active ? stackActive : stackInactive));
        });
        renderRequestPreview();
      });
    });

    simScenarioBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        simState.scenario = btn.getAttribute('data-sim-scenario') || 'valid';
        simScenarioBtns.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-pressed', String(active));
          b.classList.remove(...(active ? scenInactive : scenActive));
          b.classList.add(...(active ? scenActive : scenInactive));
        });
        renderRequestPreview();
      });
    });

    if (simToolSelect) {
      simToolSelect.addEventListener('change', () => {
        simState.tool = simToolSelect.value || 'get_service_health';
        renderRequestPreview();
      });
    }

    simViewBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        simState.view = btn.getAttribute('data-sim-view') || 'response';
        simViewBtns.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-selected', String(active));
          b.classList.toggle('bg-white/10', active);
          b.classList.toggle('text-[#E8E6DF]', active);
          b.classList.toggle('text-neutral-400', !active);
        });
        renderResponsePane();
      });
    });

    simRunBtn.addEventListener('click', runLiveDemo);

    // Initial passive render (0 Azure Function executions on page load)
    renderPipeline(INITIAL_PIPELINE);
    renderRequestPreview();
    renderResponsePane();
    if (simVerdict) {
      simVerdict.textContent =
        'Pick a stack, token scenario, and tool — then click Run Live Request to execute real HS256 JWT validation on Azure Functions.';
    }
  }

  // 11. Workbench Tab 2: Azure Alerting Matrix & Bicep Builder
  const bicepBtns = document.querySelectorAll('.bicep-svc-btn');
  const bicepOutput = document.getElementById('bicep-output');
  const bicepRulesList = document.getElementById('bicep-rules-list');
  const bicepCount = document.getElementById('bicep-count-badge');
  const bicepModCount = document.getElementById('bicep-mod-count');
  const bicepSevSummary = document.getElementById('bicep-sev-summary');
  const bicepCopyBtn = document.getElementById('bicep-copy-btn');
  const bicepEnquireBtn = document.getElementById('bicep-enquire-btn');

  if (bicepBtns.length && bicepOutput && bicepRulesList && bicepCount) {
    const BICEP_MODULES = {
      'container-apps': {
        label: 'Container Apps',
        modName: 'containerAppsAlerts',
        file: 'container-apps-alerts.bicep',
        estMonthlyGbp: 0.40,
        rules: [
          { sev: 1, title: 'Container Restarts (Crash Loop / OOM)', desc: 'Restarts >= threshold in 15m' },
          { sev: 1, title: 'HTTP 5xx Responses', desc: 'Elevated 5xx error count over 5m' },
          { sev: 1, title: 'Replicas Below Minimum', desc: 'Avg replicas < minReplicas over 5m' },
          { sev: 2, title: 'High CPU Utilization', desc: 'Avg CPU > threshold over 5m' },
          { sev: 2, title: 'High Memory Utilization', desc: 'Avg memory > threshold over 5m' },
        ],
      },
      'service-bus': {
        label: 'Service Bus DLQ',
        modName: 'serviceBusDlqAlerts',
        file: 'service-bus-dlq-alerts.bicep',
        estMonthlyGbp: 0.32,
        rules: [
          { sev: 1, title: 'DLQ Critical Backlog', desc: 'Dead-lettered messages >= critical threshold (5m)' },
          { sev: 1, title: 'Namespace Server Errors', desc: 'Server errors >= threshold over 5m' },
          { sev: 2, title: 'DLQ Warning', desc: 'Any dead-lettered message detected (5m)' },
          { sev: 2, title: 'Throttled Requests', desc: 'Throttling spikes over 15m' },
        ],
      },
      'log-analytics': {
        label: 'Log Analytics',
        modName: 'logAnalyticsAlerts',
        file: 'log-analytics-ingestion-alerts.bicep',
        estMonthlyGbp: 1.10,
        rules: [
          { sev: 1, title: 'Daily Cap FinOps Guardrail', desc: '24h billable ingestion hits GB budget cap' },
          { sev: 2, title: 'Ingestion Spike (KQL)', desc: 'Hourly volume >= multiplier vs 47h rolling avg' },
        ],
      },
      'key-vault': {
        label: 'Key Vault',
        modName: 'keyVaultAlerts',
        file: 'key-vault-alerts.bicep',
        estMonthlyGbp: 0.24,
        rules: [
          { sev: 1, title: 'Availability Drop', desc: 'Avg availability < minAvailability (5m)' },
          { sev: 2, title: 'Vault Saturation', desc: 'Approaching throttling limits (5m)' },
          { sev: 2, title: 'High API Latency', desc: 'Service API latency > threshold (15m)' },
        ],
      },
      sql: {
        label: 'SQL Database',
        modName: 'sqlDatabaseAlerts',
        file: 'sql-database-alerts.bicep',
        estMonthlyGbp: 0.40,
        rules: [
          { sev: 1, title: 'Storage Near Limit', desc: 'Max storage % >= threshold (15m)' },
          { sev: 1, title: 'Failed Connections', desc: 'System connection failures over 5m' },
          { sev: 2, title: 'High CPU / DTU', desc: 'Avg CPU or DTU > threshold (5m)' },
          { sev: 2, title: 'Database Deadlocks', desc: 'Deadlocks >= threshold over 5m' },
        ],
      },
      aks: {
        label: 'AKS',
        modName: 'aksAlerts',
        file: 'aks-alerts.bicep',
        estMonthlyGbp: 0.32,
        rules: [
          { sev: 1, title: 'Unhealthy Pods', desc: 'Pods stuck in Failed / Pending (15m)' },
          { sev: 1, title: 'Node Disk Usage', desc: 'Avg node disk % > threshold (15m)' },
          { sev: 2, title: 'Node CPU Usage', desc: 'Avg node CPU % > threshold (5m)' },
          { sev: 2, title: 'Node Memory Usage', desc: 'Working-set memory % > threshold (5m)' },
        ],
      },
    };

    const selected = new Set(['container-apps', 'service-bus', 'log-analytics']);
    const btnActive = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const btnInactive = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    let currentSnippet = '';

    function renderBicep(lastAddedKey = null) {
      const keys = Object.keys(BICEP_MODULES).filter((k) => selected.has(k));
      let totalRules = 0;
      let sev1Count = 0;
      let sev2Count = 0;
      let estCost = 0;

      bicepRulesList.textContent = '';

      if (!keys.length) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-neutral-500 font-mono py-4 text-center';
        empty.textContent = 'Select one or more Azure services above.';
        bicepRulesList.appendChild(empty);
        bicepCount.textContent = '0 rules';
        if (bicepModCount) bicepModCount.textContent = '0 modules';
        if (bicepSevSummary) bicepSevSummary.textContent = '';
        currentSnippet = '// Select one or more Azure services to generate modules';
        renderBicepHighlighted(bicepOutput, currentSnippet);
        return;
      }

      keys.forEach((k) => {
        const mod = BICEP_MODULES[k];
        totalRules += mod.rules.length;
        estCost += mod.estMonthlyGbp;

        const group = document.createElement('div');
        group.className = 'pb-2.5 border-b border-stoneborder/70 dark:border-darkborder/70 last:border-b-0 last:pb-0';

        const header = document.createElement('div');
        header.className = 'flex items-center justify-between gap-2 mb-1.5 font-mono text-[11px]';
        const name = document.createElement('span');
        name.className = 'font-medium text-ink dark:text-[#E8E6DF]';
        name.textContent = mod.label;
        const link = document.createElement('a');
        link.href = `${GH_ORG_URL}/azure-alerts-bicep-kit/blob/main/modules/${mod.file}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className = 'text-accent dark:text-accentdark underline underline-offset-4 hover:opacity-80 truncate';
        link.textContent = `${mod.file} ↗`;
        header.appendChild(name);
        header.appendChild(link);
        group.appendChild(header);

        const list = document.createElement('ul');
        list.className = 'space-y-1';
        mod.rules.forEach((r) => {
          if (r.sev === 1) sev1Count += 1;
          else sev2Count += 1;
          const li = document.createElement('li');
          li.className = 'flex items-start gap-2 text-[11px] leading-snug';
          const badge = document.createElement('span');
          badge.className =
            'shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] ' +
            (r.sev === 1
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300');
          badge.textContent = `Sev ${r.sev}`;
          const textWrap = document.createElement('span');
          textWrap.className = 'text-neutral-700 dark:text-neutral-300';
          const strong = document.createElement('strong');
          strong.className = 'font-medium text-ink dark:text-[#E8E6DF]';
          strong.textContent = r.title;
          textWrap.appendChild(strong);
          textWrap.appendChild(document.createTextNode(` — ${r.desc}`));
          li.appendChild(badge);
          li.appendChild(textWrap);
          list.appendChild(li);
        });
        group.appendChild(list);
        bicepRulesList.appendChild(group);
      });

      bicepCount.textContent = `${totalRules} rules · ~£${estCost.toFixed(2)}/mo est.`;
      if (bicepModCount) bicepModCount.textContent = `${keys.length} ${keys.length === 1 ? 'module' : 'modules'}`;
      if (bicepSevSummary) bicepSevSummary.textContent = `${sev1Count} Sev 1 · ${sev2Count} Sev 2`;

      const lines = [
        '// Deploy shared Action Group (Common Alert Schema)',
        "module ag './modules/action-group.bicep' = {",
        "  name: 'action-group'",
        '  params: {',
        "    name: 'ag-prod-ops'",
        "    groupShortName: 'ProdOps'",
        "    emailReceivers: [{ name: 'ops', emailAddress: alertEmail }]",
        '  }',
        '}',
      ];

      keys.forEach((k) => {
        const mod = BICEP_MODULES[k];
        lines.push(
          '',
          `// ${mod.label} (${mod.rules.length} rules)`,
          `module ${mod.modName} './modules/${mod.file}' = {`,
          `  name: '${k}-alerts'`,
          '  params: {',
          '    actionGroupId: ag.outputs.id',
          '  }',
          '}'
        );
      });

      currentSnippet = lines.join('\n');
      renderBicepHighlighted(bicepOutput, currentSnippet);

      if (lastAddedKey) {
        bicepOutput.scrollTo({ top: bicepOutput.scrollHeight, behavior: 'smooth' });
      }
    }

    bicepBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const svc = btn.getAttribute('data-bicep-svc');
        if (!svc) return;
        let added = null;
        if (selected.has(svc)) {
          selected.delete(svc);
          btn.setAttribute('aria-pressed', 'false');
          btn.classList.remove(...btnActive);
          btn.classList.add(...btnInactive);
        } else {
          selected.add(svc);
          added = svc;
          btn.setAttribute('aria-pressed', 'true');
          btn.classList.remove(...btnInactive);
          btn.classList.add(...btnActive);
        }
        renderBicep(added);
      });
    });

    if (bicepCopyBtn) {
      bicepCopyBtn.addEventListener('click', () => {
        if (currentSnippet) copyText(currentSnippet, 'Copied Bicep snippet.');
      });
    }

    if (bicepEnquireBtn) {
      bicepEnquireBtn.addEventListener('click', () => {
        const labels = Object.keys(BICEP_MODULES)
          .filter((k) => selected.has(k))
          .map((k) => BICEP_MODULES[k].label);
        const listText = labels.length ? labels.join(', ') : 'Azure Monitor baseline';
        prefillContact(
          'Azure Alerting, IaC & Health Check',
          `Hi Ethan,\n\nWe'd like help auditing and deploying Azure Monitor alerting in Bicep covering: ${listText}.\n\nCould you share availability for a fixed-fee sprint?`
        );
      });
    }

    renderBicep();
  }

  // 12. Quick Scope Builder in #contact
  const scopeBtns = document.querySelectorAll('.scope-btn');
  const scopeEstimate = document.getElementById('scope-estimate');
  const scopeDraftBtn = document.getElementById('scope-draft-btn');

  if (scopeBtns.length && scopeEstimate && scopeDraftBtn) {
    const scopeState = {
      need: 'Azure Alerting, IaC & Health Check',
      stack: 'Bicep / Terraform',
      timeline: 'This Month',
    };
    const ESTIMATES = {
      'Azure Alerting, IaC & Health Check': '£2,500 fixed · 1–2 weeks',
      'Production Entra-Secured MCP Server': '£5,500 – £9,500 fixed · 2–3 weeks',
      'Internal Ops Tooling & Automation': '£3,500 – £7,500 fixed · 1–3 weeks',
      'Async CloudOps & AI Retainer': '£1,500 – £3,000 / mo · UK hours',
    };
    const scActive = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const scInactive = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

    scopeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.getAttribute('data-scope-group');
        const val = btn.getAttribute('data-scope-val');
        if (!group || !val) return;
        scopeState[group] = val;
        document.querySelectorAll(`.scope-btn[data-scope-group="${group}"]`).forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-pressed', String(active));
          b.classList.remove(...(active ? scInactive : scActive));
          b.classList.add(...(active ? scActive : scInactive));
        });
        scopeEstimate.textContent = ESTIMATES[scopeState.need] || '';
      });
    });

    scopeDraftBtn.addEventListener('click', () => {
      const brief = [
        'Hi Ethan,',
        '',
        `We're looking at ${scopeState.need} using ${scopeState.stack}.`,
        `Target timeline: ${scopeState.timeline}.`,
        '',
        'Brief context: ',
      ].join('\n');
      prefillContact(scopeState.need, brief);
      const msgEl = document.getElementById('message');
      if (msgEl) {
        msgEl.focus({ preventScroll: true });
        msgEl.setSelectionRange(msgEl.value.length, msgEl.value.length);
      }
    });
  }

  // 13. ⌘K / Ctrl+K Command Palette
  const cmdkModal = document.getElementById('cmdk-modal');
  const cmdkOpenBtn = document.getElementById('cmdk-open-btn');
  const cmdkCloseBtn = document.getElementById('cmdk-close-btn');
  const cmdkBackdrop = document.getElementById('cmdk-backdrop');
  const cmdkInput = document.getElementById('cmdk-input');
  const cmdkList = document.getElementById('cmdk-list');

  if (cmdkModal && cmdkInput && cmdkList) {
    const COMMANDS = [
      { label: 'Go to Fixed-Fee Services', hint: '#services', run: () => document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Go to Selected Work & Tooling', hint: '#work', run: () => document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Go to Open-Source Repositories', hint: '#opensource', run: () => document.getElementById('opensource')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Go to Interactive Demos', hint: '#labs', run: () => document.getElementById('labs')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Go to Experience & CV', hint: '#cv', run: () => document.getElementById('cv')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Go to Contact Form', hint: '#contact', run: () => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }) },
      { label: 'Open Engineering Tools Hub', hint: '/tools.html', run: () => { window.location.href = '/tools.html'; } },
      { label: 'Tool: Entra ID / JWT Inspector', hint: 'Go CLI / Browser', run: () => { window.location.href = '/tools.html#jwt'; } },
      { label: 'Tool: Azure CAF Resource Namer', hint: '.NET 10 / Browser', run: () => { window.location.href = '/tools.html#caf'; } },
      { label: 'Tool: Cron & NCRONTAB Explainer', hint: 'Python / Browser', run: () => { window.location.href = '/tools.html#cron'; } },
      { label: 'Tool: LLM Token & Cost Estimator', hint: 'TS / Browser', run: () => { window.location.href = '/tools.html#tokens'; } },
      { label: 'Tool: DevOps Pocket Knife', hint: 'JSON / B64 / Keys', run: () => { window.location.href = '/tools.html#knife'; } },
      { label: 'Open entra-jwt-inspect (Go)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/entra-jwt-inspect`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-caf-namer (.NET 10)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-caf-namer`, '_blank', 'noopener,noreferrer') },
      { label: 'Open ncrontab-explain (Python)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/ncrontab-explain`, '_blank', 'noopener,noreferrer') },
      { label: 'Open llm-token-cost (TypeScript)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/llm-token-cost`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-alerts-bicep-kit', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-alerts-bicep-kit`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-entra-fastmcp-starter', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-entra-fastmcp-starter`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-entra-mcp-dotnet-starter', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-entra-mcp-dotnet-starter`, '_blank', 'noopener,noreferrer') },
      { label: 'Open portfolio source', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/portfolio`, '_blank', 'noopener,noreferrer') },
      { label: 'Copy git clone: azure-alerts-bicep-kit', hint: 'Clipboard', run: () => copyText(`git clone ${GH_ORG_URL}/azure-alerts-bicep-kit.git`, 'Copied git clone command.') },
      { label: 'Copy git clone: azure-entra-fastmcp-starter', hint: 'Clipboard', run: () => copyText(`git clone ${GH_ORG_URL}/azure-entra-fastmcp-starter.git`, 'Copied git clone command.') },
      { label: 'Copy git clone: azure-entra-mcp-dotnet-starter', hint: 'Clipboard', run: () => copyText(`git clone ${GH_ORG_URL}/azure-entra-mcp-dotnet-starter.git`, 'Copied git clone command.') },
      { label: 'Download CV (PDF)', hint: '1-page A4', run: () => { const a = document.createElement('a'); a.href = '/Rock-Automaton-Ethan-C-CV.pdf'; a.download = 'Rock-Automaton-Ethan-C-CV.pdf'; a.click(); } },
      { label: 'Print CV', hint: 'Browser', run: () => window.print() },
      { label: 'Toggle Dark / Light Theme', hint: 'Theme', run: toggleTheme },
    ];

    let filtered = COMMANDS.slice();
    let activeIdx = 0;

    function closeCmdk() {
      cmdkModal.classList.add('hidden');
      cmdkInput.value = '';
    }

    function renderCmdk() {
      cmdkList.textContent = '';
      if (!filtered.length) {
        const empty = document.createElement('li');
        empty.className = 'px-4 py-3 text-neutral-500';
        empty.textContent = 'No matching commands.';
        cmdkList.appendChild(empty);
        return;
      }

      filtered.forEach((cmd, idx) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(idx === activeIdx));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'w-full flex items-center justify-between gap-3 px-4 py-2 text-left transition ' +
          (idx === activeIdx
            ? 'bg-ink text-paper dark:bg-[#E8E6DF] dark:text-charcoal'
            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-white/[0.06]');
        const lbl = document.createElement('span');
        lbl.textContent = cmd.label;
        const hnt = document.createElement('span');
        hnt.className = idx === activeIdx ? 'opacity-75' : 'text-neutral-500 dark:text-neutral-400';
        hnt.textContent = cmd.hint;
        btn.appendChild(lbl);
        btn.appendChild(hnt);
        btn.addEventListener('click', () => {
          closeCmdk();
          cmd.run();
        });
        li.appendChild(btn);
        cmdkList.appendChild(li);
      });
    }

    function openCmdk() {
      filtered = COMMANDS.slice();
      activeIdx = 0;
      cmdkModal.classList.remove('hidden');
      renderCmdk();
      cmdkInput.focus();
    }

    cmdkInput.addEventListener('input', () => {
      const q = cmdkInput.value.trim().toLowerCase();
      filtered = q
        ? COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q))
        : COMMANDS.slice();
      activeIdx = 0;
      renderCmdk();
    });

    cmdkInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length) {
          activeIdx = (activeIdx + 1) % filtered.length;
          renderCmdk();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length) {
          activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
          renderCmdk();
        }
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        const cmd = filtered[activeIdx];
        closeCmdk();
        cmd.run();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeCmdk();
      }
    });

    if (cmdkOpenBtn) cmdkOpenBtn.addEventListener('click', openCmdk);
    if (cmdkCloseBtn) cmdkCloseBtn.addEventListener('click', closeCmdk);
    if (cmdkBackdrop) cmdkBackdrop.addEventListener('click', closeCmdk);

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdkModal.classList.contains('hidden')) openCmdk();
        else closeCmdk();
      } else if (e.key === 'Escape' && !cmdkModal.classList.contains('hidden')) {
        closeCmdk();
      }
    });
  }

  // 14. Live /api/health status pill in footer
  (async () => {
    const dot = document.getElementById('api-health-dot');
    const txt = document.getElementById('api-health-text');
    if (!dot || !txt) return;
    try {
      const t0 = performance.now();
      const res = await fetch(HEALTH_ENDPOINT, { headers: { Accept: 'application/json' } });
      const elapsed = Math.round(performance.now() - t0);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const ok = payload && payload.status === 'ok';
      dot.className = `w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`;
      const ms = typeof payload.latencyMs === 'number' && payload.latencyMs > 0 ? payload.latencyMs : elapsed;
      txt.textContent = ok ? `API Operational · UK South · ${ms}ms` : 'API Degraded · UK South';
    } catch {
      dot.className = 'w-1.5 h-1.5 rounded-full bg-neutral-400';
      txt.textContent = 'API Status Unavailable';
    }
  })();

  // 15. Spam-safe form submission (/api/contact)
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const honeypot = contactForm.querySelector('input[name="_gotcha"]');
      if (honeypot && honeypot.value) return;

      const name = (document.getElementById('name')?.value || '').trim();
      const email = (document.getElementById('email')?.value || '').trim();
      const offer = document.getElementById('offer')?.value || '';
      const message = (document.getElementById('message')?.value || '').trim();
      const statusEl = document.getElementById('form-status');
      const submitBtn = document.getElementById('submit-btn');

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
      }

      try {
        const res = await fetch(FORM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name,
            email,
            offer,
            message,
            _gotcha: honeypot ? honeypot.value : '',
          }),
        });

        if (res.ok) {
          contactForm.reset();
          if (statusEl) statusEl.textContent = "Message sent. I'll reply within one UK working day.";
          showToast('Message sent.');
        } else {
          let errMsg = 'Could not send right now. Please try again shortly.';
          try {
            const payload = await res.json();
            if (payload && typeof payload.error === 'string') {
              errMsg = payload.error;
            }
          } catch {
            // Keep fallback error message
          }
          if (statusEl) statusEl.textContent = errMsg;
          showToast(res.status === 429 ? 'Rate limit reached.' : 'Submission failed — please retry.');
        }
      } catch {
        if (statusEl) statusEl.textContent = 'Network error. Please try again shortly.';
        showToast('Network error.');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Send message →';
        }
      }
    });
  }
});
