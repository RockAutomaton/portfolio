document.addEventListener('DOMContentLoaded', () => {
  const html = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const themeLabel = document.getElementById('theme-label');

  function updateThemeLabel() {
    if (themeLabel) {
      themeLabel.textContent = html.classList.contains('dark') ? 'Light' : 'Dark';
    }
  }
  updateThemeLabel();

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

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

  const menuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (menuBtn && mobileMenu) {
    menuBtn.addEventListener('click', () => {
      const hidden = mobileMenu.classList.toggle('hidden');
      menuBtn.setAttribute('aria-expanded', String(!hidden));
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('opacity-0');
    toast.classList.add('opacity-100');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('opacity-100');
      toast.classList.add('opacity-0');
    }, 2600);
  }

  async function copyText(text, msg = 'Copied to clipboard.') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('Copy failed — please select manually.');
    }
  }

  document.querySelectorAll('[data-copy-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = btn.getAttribute('data-copy-cmd');
      if (cmd) copyText(cmd, 'Copied command.');
    });
  });

  // Safe DOM syntax highlighting helpers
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

  function renderJson(el, obj) {
    if (!el) return;
    const text = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    el.textContent = '';
    const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) appendTok(el, text.slice(last, m.index), null);
      if (m[1] !== undefined) {
        if (m[2]) {
          appendTok(el, m[1], 'tok-key');
          appendTok(el, m[2], null);
        } else {
          appendTok(el, m[1], 'tok-str');
        }
      } else if (m[3] !== undefined) {
        appendTok(el, m[3], 'tok-bool');
      } else {
        appendTok(el, m[0], 'tok-num');
      }
      last = re.lastIndex;
    }
    if (last < text.length) appendTok(el, text.slice(last), null);
  }

  function renderBicep(el, code) {
    if (!el) return;
    el.textContent = '';
    const re = /(\/\/[^\n]*)|('(?:\\.|[^'\\])*')|\b(var|param|module|resource|output|true|false)\b|\b(\d+)\b/g;
    let last = 0;
    let m;
    while ((m = re.exec(code)) !== null) {
      if (m.index > last) appendTok(el, code.slice(last, m.index), null);
      if (m[1]) appendTok(el, m[1], 'tok-cmt');
      else if (m[2]) appendTok(el, m[2], 'tok-str');
      else if (m[3]) appendTok(el, m[3], 'tok-kw');
      else if (m[4]) appendTok(el, m[4], 'tok-num');
      last = re.lastIndex;
    }
    if (last < code.length) appendTok(el, code.slice(last), null);
  }

  function renderKql(el, query) {
    if (!el) return;
    el.textContent = '';
    const re = /("(?:\\.|[^"\\])*")|\b(where|extend|project|order|by|desc|asc|has|parse_json|tostring|todouble|toint)\b/g;
    let last = 0;
    let m;
    while ((m = re.exec(query)) !== null) {
      if (m.index > last) appendTok(el, query.slice(last, m.index), null);
      if (m[1]) appendTok(el, m[1], 'tok-str');
      else if (m[2]) appendTok(el, m[2], 'tok-kw');
      last = re.lastIndex;
    }
    if (last < query.length) appendTok(el, query.slice(last), null);
  }

  // Tab switching synced with URL hash (#mcp, #alerts, #jwt, #caf, #cron, #tokens, #knife)
  const TAB_IDS = ['mcp', 'alerts', 'jwt', 'caf', 'cron', 'tokens', 'knife'];
  const tabBtns = document.querySelectorAll('.tool-tab-btn');
  const activeTabCls = ['bg-ink', 'text-paper', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
  const inactiveTabCls = ['text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

  function activateTab(id, pushHash = false) {
    const key = TAB_IDS.includes(id) ? id : 'mcp';
    tabBtns.forEach((btn) => {
      const active = btn.getAttribute('data-tool-tab') === key;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.remove(...(active ? inactiveTabCls : activeTabCls));
      btn.classList.add(...(active ? activeTabCls : inactiveTabCls));
      if (active) {
        btn.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      }
    });
    TAB_IDS.forEach((tid) => {
      const panel = document.getElementById(`tool-panel-${tid}`);
      if (panel) panel.classList.toggle('hidden', tid !== key);
    });
    if (pushHash) {
      try {
        history.replaceState(null, '', `#${key}`);
      } catch {
        // Ignore history restrictions
      }
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activateTab(btn.getAttribute('data-tool-tab') || 'mcp', true);
    });
  });

  window.addEventListener('hashchange', () => {
    activateTab(window.location.hash.replace('#', ''), false);
  });
  activateTab(window.location.hash.replace('#', ''), false);

  const GH_ORG_URL = 'https://github.com/RockAutomaton';

  // --- Demo 1: Live Entra MCP Pipeline Inspector ---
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
    const simState = { stack: 'python', scenario: 'valid', tool: 'get_service_health', view: 'response', lastPayload: null, cooldown: false };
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
      renderJson(simRequestCode, {
        authorization: simState.scenario === 'expired' ? 'Bearer <expired-jwt>' : 'Bearer <entra-jwt>',
        decoded_claims: {
          aud: 'api://rock-automaton-mcp',
          oid: simState.scenario === 'scope' ? '3b91e04c-22a8-4f10-8a11' : '7f4c2a1b-91d4-4e20-9c31',
          scp: simState.scenario === 'scope' ? 'user.read' : 'mcp.invoke',
          exp: simState.scenario === 'expired' ? '<past>' : '<+59m>',
        },
        mcp_request: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: simState.tool, arguments: TOOL_ARGS[simState.tool] || {} } },
      });
      if (simSourceLink) simSourceLink.href = STACK_SOURCES[simState.stack] || STACK_SOURCES.python;
    }

    function renderResponsePane() {
      const p = simState.lastPayload;
      if (!p) {
        if (simState.view === 'kql') renderKql(simResponseCode, DEFAULT_KQL);
        else if (simState.view === 'audit') renderJson(simResponseCode, { hint: 'Click "Run Live Request" to execute real JWT validation on Azure Functions and inspect the emitted audit event.' });
        else renderJson(simResponseCode, { hint: 'Click "Run Live Request" to execute POST /api/mcp-demo (rate-capped at 15 runs / 10m per IP).' });
        return;
      }
      if (simState.view === 'audit') renderJson(simResponseCode, p.auditEvent);
      else if (simState.view === 'kql') renderKql(simResponseCode, p.kqlQuery);
      else renderJson(simResponseCode, p.wwwAuthenticate ? { 'www-authenticate': p.wwwAuthenticate, body: p.mcpResponse } : p.mcpResponse);
    }

    function setStatusBadge(code, text) {
      if (!simStatusBadge) return;
      simStatusBadge.classList.remove(
        'bg-emerald-500/15', 'text-emerald-700', 'dark:text-emerald-300',
        'bg-rose-500/15', 'text-rose-700', 'dark:text-rose-300',
        'bg-amber-500/15', 'text-amber-700', 'dark:text-amber-300'
      );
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
        const res = await fetch('/api/mcp-demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ stack: simState.stack, scenario: simState.scenario, tool: simState.tool }),
        });
        const elapsed = Math.round(performance.now() - t0);
        const payload = await res.json();
        if (res.status === 429) {
          setStatusBadge(429, 'Rate Limited');
          if (simVerdict) simVerdict.textContent = payload.error || 'Demo rate limit reached.';
          if (simQuota) simQuota.textContent = '0 / 15 runs · wait 10m';
          if (simExecBadge) simExecBadge.textContent = 'Locked (429)';
          return;
        }
        if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
        simState.lastPayload = payload;
        renderJson(simRequestCode, { authorization: 'Bearer <signed-hs256-jwt>', header: payload.jwt.header, claims: payload.jwt.claims, mcp_request: payload.mcpRequest });
        if (simSigPill) simSigPill.textContent = payload.jwt.signatureVerified ? 'HS256 · sig valid' : 'HS256 · invalid';
        if (simSourceLink && payload.sourceUrl) simSourceLink.href = payload.sourceUrl;
        setStatusBadge(payload.simulatedStatus, payload.simulatedStatusText);
        if (simVerdict) simVerdict.textContent = payload.verdict;
        if (simExecBadge) simExecBadge.textContent = `Live Azure Function · ${elapsed}ms`;
        if (simQuota && payload.rateLimit) simQuota.textContent = `${payload.rateLimit.remaining} / ${payload.rateLimit.limit} runs · ${payload.rateLimit.windowMinutes}m limit`;
        renderResponsePane();
        const stages = payload.pipeline || [];
        renderPipeline(INITIAL_PIPELINE);
        stages.forEach((_, idx) => {
          setTimeout(() => renderPipeline(stages.map((s, i) => (i <= idx ? s : INITIAL_PIPELINE[i]))), (idx + 1) * 90);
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

    const sAct = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const sInact = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    const scAct = ['border-accent/60', 'text-accent', 'dark:border-accentdark/70', 'dark:text-accentdark', 'bg-accent/5', 'dark:bg-accentdark/10'];
    const scInact = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

    simStackBtns.forEach((btn) => btn.addEventListener('click', () => {
      simState.stack = btn.getAttribute('data-sim-stack') || 'python';
      simStackBtns.forEach((b) => {
        const a = b === btn;
        b.setAttribute('aria-pressed', String(a));
        b.classList.remove(...(a ? sInact : sAct));
        b.classList.add(...(a ? sAct : sInact));
      });
      renderRequestPreview();
    }));
    simScenarioBtns.forEach((btn) => btn.addEventListener('click', () => {
      simState.scenario = btn.getAttribute('data-sim-scenario') || 'valid';
      simScenarioBtns.forEach((b) => {
        const a = b === btn;
        b.setAttribute('aria-pressed', String(a));
        b.classList.remove(...(a ? scInact : scAct));
        b.classList.add(...(a ? scAct : scInact));
      });
      renderRequestPreview();
    }));
    simToolSelect?.addEventListener('change', () => {
      simState.tool = simToolSelect.value || 'get_service_health';
      renderRequestPreview();
    });
    simViewBtns.forEach((btn) => btn.addEventListener('click', () => {
      simState.view = btn.getAttribute('data-sim-view') || 'response';
      simViewBtns.forEach((b) => {
        const a = b === btn;
        b.setAttribute('aria-selected', String(a));
        b.classList.toggle('bg-white/10', a);
        b.classList.toggle('text-[#E8E6DF]', a);
        b.classList.toggle('text-neutral-400', !a);
      });
      renderResponsePane();
    }));
    simRunBtn.addEventListener('click', runLiveDemo);
    renderPipeline(INITIAL_PIPELINE);
    renderRequestPreview();
    renderResponsePane();
    if (simVerdict) simVerdict.textContent = 'Pick a stack, token scenario, and tool — then click Run Live Request to execute real HS256 JWT validation on Azure Functions.';
  }

  // --- Demo 2: Azure Alerting Matrix & Bicep Builder ---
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
        label: 'Container Apps', modName: 'containerAppsAlerts', file: 'container-apps-alerts.bicep', estMonthlyGbp: 0.40,
        rules: [
          { sev: 1, title: 'Container Restarts (Crash Loop / OOM)', desc: 'Restarts >= threshold in 15m' },
          { sev: 1, title: 'HTTP 5xx Responses', desc: 'Elevated 5xx error count over 5m' },
          { sev: 1, title: 'Replicas Below Minimum', desc: 'Avg replicas < minReplicas over 5m' },
          { sev: 2, title: 'High CPU Utilization', desc: 'Avg CPU > threshold over 5m' },
          { sev: 2, title: 'High Memory Utilization', desc: 'Avg memory > threshold over 5m' },
        ],
      },
      'service-bus': {
        label: 'Service Bus DLQ', modName: 'serviceBusDlqAlerts', file: 'service-bus-dlq-alerts.bicep', estMonthlyGbp: 0.32,
        rules: [
          { sev: 1, title: 'DLQ Critical Backlog', desc: 'Dead-lettered messages >= critical threshold (5m)' },
          { sev: 1, title: 'Namespace Server Errors', desc: 'Server errors >= threshold over 5m' },
          { sev: 2, title: 'DLQ Warning', desc: 'Any dead-lettered message detected (5m)' },
          { sev: 2, title: 'Throttled Requests', desc: 'Throttling spikes over 15m' },
        ],
      },
      'log-analytics': {
        label: 'Log Analytics', modName: 'logAnalyticsAlerts', file: 'log-analytics-ingestion-alerts.bicep', estMonthlyGbp: 1.10,
        rules: [
          { sev: 1, title: 'Daily Cap FinOps Guardrail', desc: '24h billable ingestion hits GB budget cap' },
          { sev: 2, title: 'Ingestion Spike (KQL)', desc: 'Hourly volume >= multiplier vs 47h rolling avg' },
        ],
      },
      'key-vault': {
        label: 'Key Vault', modName: 'keyVaultAlerts', file: 'key-vault-alerts.bicep', estMonthlyGbp: 0.24,
        rules: [
          { sev: 1, title: 'Availability Drop', desc: 'Avg availability < minAvailability (5m)' },
          { sev: 2, title: 'Vault Saturation', desc: 'Approaching throttling limits (5m)' },
          { sev: 2, title: 'High API Latency', desc: 'Service API latency > threshold (15m)' },
        ],
      },
      sql: {
        label: 'SQL Database', modName: 'sqlDatabaseAlerts', file: 'sql-database-alerts.bicep', estMonthlyGbp: 0.40,
        rules: [
          { sev: 1, title: 'Storage Near Limit', desc: 'Max storage % >= threshold (15m)' },
          { sev: 1, title: 'Failed Connections', desc: 'System connection failures over 5m' },
          { sev: 2, title: 'High CPU / DTU', desc: 'Avg CPU or DTU > threshold (5m)' },
          { sev: 2, title: 'Database Deadlocks', desc: 'Deadlocks >= threshold over 5m' },
        ],
      },
      aks: {
        label: 'AKS', modName: 'aksAlerts', file: 'aks-alerts.bicep', estMonthlyGbp: 0.32,
        rules: [
          { sev: 1, title: 'Unhealthy Pods', desc: 'Pods stuck in Failed / Pending (15m)' },
          { sev: 1, title: 'Node Disk Usage', desc: 'Avg node disk % > threshold (15m)' },
          { sev: 2, title: 'Node CPU Usage', desc: 'Avg node CPU % > threshold (5m)' },
          { sev: 2, title: 'Node Memory Usage', desc: 'Working-set memory % > threshold (5m)' },
        ],
      },
    };
    const selected = new Set(['container-apps', 'service-bus', 'log-analytics']);
    const bAct = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const bInact = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    let currentSnippet = '';

    function renderAlertMatrix(lastAddedKey = null) {
      const keys = Object.keys(BICEP_MODULES).filter((k) => selected.has(k));
      let totalRules = 0; let sev1 = 0; let sev2 = 0; let estCost = 0;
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
        renderBicep(bicepOutput, currentSnippet);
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
          if (r.sev === 1) sev1 += 1; else sev2 += 1;
          const li = document.createElement('li');
          li.className = 'flex items-start gap-2 text-[11px] leading-snug';
          const badge = document.createElement('span');
          badge.className = `shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] ${r.sev === 1 ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`;
          badge.textContent = `Sev ${r.sev}`;
          const tw = document.createElement('span');
          tw.className = 'text-neutral-700 dark:text-neutral-300';
          const strong = document.createElement('strong');
          strong.className = 'font-medium text-ink dark:text-[#E8E6DF]';
          strong.textContent = r.title;
          tw.appendChild(strong);
          tw.appendChild(document.createTextNode(` — ${r.desc}`));
          li.appendChild(badge);
          li.appendChild(tw);
          list.appendChild(li);
        });
        group.appendChild(list);
        bicepRulesList.appendChild(group);
      });
      bicepCount.textContent = `${totalRules} rules · ~£${estCost.toFixed(2)}/mo est.`;
      if (bicepModCount) bicepModCount.textContent = `${keys.length} ${keys.length === 1 ? 'module' : 'modules'}`;
      if (bicepSevSummary) bicepSevSummary.textContent = `${sev1} Sev 1 · ${sev2} Sev 2`;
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
        lines.push('', `// ${mod.label} (${mod.rules.length} rules)`, `module ${mod.modName} './modules/${mod.file}' = {`, `  name: '${k}-alerts'`, '  params: {', '    actionGroupId: ag.outputs.id', '  }', '}');
      });
      currentSnippet = lines.join('\n');
      renderBicep(bicepOutput, currentSnippet);
      if (lastAddedKey) bicepOutput.scrollTo({ top: bicepOutput.scrollHeight, behavior: 'smooth' });
    }

    bicepBtns.forEach((btn) => btn.addEventListener('click', () => {
      const svc = btn.getAttribute('data-bicep-svc');
      if (!svc) return;
      let added = null;
      if (selected.has(svc)) {
        selected.delete(svc);
        btn.setAttribute('aria-pressed', 'false');
        btn.classList.remove(...bAct);
        btn.classList.add(...bInact);
      } else {
        selected.add(svc);
        added = svc;
        btn.setAttribute('aria-pressed', 'true');
        btn.classList.remove(...bInact);
        btn.classList.add(...bAct);
      }
      renderAlertMatrix(added);
    }));
    bicepCopyBtn?.addEventListener('click', () => { if (currentSnippet) copyText(currentSnippet, 'Copied Bicep snippet.'); });
    bicepEnquireBtn?.addEventListener('click', () => {
      const labels = Object.keys(BICEP_MODULES).filter((k) => selected.has(k)).map((k) => BICEP_MODULES[k].label);
      const qs = new URLSearchParams({ offer: 'alerting', services: labels.join(', ') || 'Azure Monitor baseline' });
      window.location.href = `/?${qs.toString()}#contact`;
    });
    renderAlertMatrix();
  }

  // --- Tool 1: Entra ID / JWT Inspector ---
  const jwtInput = document.getElementById('jwt-input');
  const jwtReqScope = document.getElementById('jwt-req-scope');
  const jwtHeaderOut = document.getElementById('jwt-header-out');
  const jwtPayloadOut = document.getElementById('jwt-payload-out');
  const jwtStatusRow = document.getElementById('jwt-status-row');
  const jwtSummaryGrid = document.getElementById('jwt-summary-grid');

  function b64UrlEncodeUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }

  function b64UrlDecodeUtf8(str) {
    const norm = str.replaceAll('-', '+').replaceAll('_', '/');
    const pad = (4 - (norm.length % 4)) % 4;
    const bin = atob(norm + '='.repeat(pad));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function humanDelta(sec) {
    const s = Math.abs(Math.round(sec));
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
    if (s < 172800) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
    return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
  }

  function makeBadge(text, tone) {
    const span = document.createElement('span');
    const toneCls = {
      ok: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      bad: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      warn: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      neutral: 'border border-stoneborder dark:border-darkborder text-neutral-600 dark:text-neutral-400',
    }[tone] || '';
    span.className = `px-2 py-0.5 rounded ${toneCls}`;
    span.textContent = text;
    return span;
  }

  function sampleJwt() {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = { typ: 'JWT', alg: 'RS256', kid: 'sample-entra-jwks-key-2026' };
    const claims = {
      iss: 'https://login.microsoftonline.com/00000000-0000-0000-0000-000000000001/v2.0',
      aud: 'api://rock-automaton-mcp',
      tid: '00000000-0000-0000-0000-000000000001',
      oid: '7f4c2a1b-91d4-4e20-9c31-112233445566',
      azp: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      scp: 'mcp.invoke user.read',
      roles: ['Mcp.Reader'],
      iat: nowSec - 300,
      nbf: nowSec - 300,
      exp: nowSec + 3300,
    };
    return `${b64UrlEncodeUtf8(JSON.stringify(header))}.${b64UrlEncodeUtf8(JSON.stringify(claims))}.sample-signature-not-for-prod`;
  }

  function inspectJwt() {
    if (!jwtInput || !jwtHeaderOut || !jwtPayloadOut || !jwtStatusRow || !jwtSummaryGrid) return;
    jwtStatusRow.textContent = '';
    jwtSummaryGrid.textContent = '';
    let raw = jwtInput.value.trim();
    if (!raw) {
      jwtStatusRow.appendChild(makeBadge('Waiting for JWT…', 'neutral'));
      renderJson(jwtHeaderOut, { hint: 'Paste a JWT above or click "Load Sample Entra Token".' });
      renderJson(jwtPayloadOut, { note: 'Decoded locally in your browser. Nothing is transmitted.' });
      return;
    }
    if (raw.toLowerCase().startsWith('bearer ')) raw = raw.slice(7).trim();
    const parts = raw.split('.');
    if (parts.length !== 3) {
      jwtStatusRow.appendChild(makeBadge('Invalid format: expected 3 dot-separated parts', 'bad'));
      jwtHeaderOut.textContent = '';
      jwtPayloadOut.textContent = '';
      return;
    }
    try {
      const header = JSON.parse(b64UrlDecodeUtf8(parts[0]));
      const claims = JSON.parse(b64UrlDecodeUtf8(parts[1]));
      const nowSec = Math.floor(Date.now() / 1000);

      if (typeof claims.exp === 'number') {
        const diff = claims.exp - nowSec;
        jwtStatusRow.appendChild(
          diff <= 0
            ? makeBadge(`Expired ${humanDelta(diff)} ago`, 'bad')
            : makeBadge(`Valid — expires in ${humanDelta(diff)}`, 'ok')
        );
      } else {
        jwtStatusRow.appendChild(makeBadge('No exp claim', 'warn'));
      }

      if (typeof claims.nbf === 'number' && nowSec < claims.nbf) {
        jwtStatusRow.appendChild(makeBadge(`Not valid for ${humanDelta(claims.nbf - nowSec)}`, 'warn'));
      }
      jwtStatusRow.appendChild(makeBadge(`alg: ${header.alg || 'none'}`, 'neutral'));

      const scopes = typeof claims.scp === 'string' ? claims.scp.trim().split(/\s+/).filter(Boolean) : [];
      const roles = Array.isArray(claims.roles) ? claims.roles.map(String) : [];
      const req = jwtReqScope ? jwtReqScope.value.trim() : '';
      if (req) {
        const has = scopes.includes(req) || roles.includes(req);
        jwtStatusRow.appendChild(makeBadge(`Scope "${req}": ${has ? 'OK' : 'MISSING'}`, has ? 'ok' : 'bad'));
      }

      const items = [
        ['Tenant (tid)', claims.tid || '—'],
        ['Object ID (oid)', claims.oid || '—'],
        ['Audience (aud)', Array.isArray(claims.aud) ? claims.aud.join(', ') : (claims.aud || '—')],
        ['App ID (azp/appid)', claims.azp || claims.appid || '—'],
        ['Scopes (scp)', scopes.length ? scopes.join(', ') : '—'],
        ['Roles', roles.length ? roles.join(', ') : '—'],
      ];
      items.forEach(([k, v]) => {
        const card = document.createElement('div');
        card.className = 'p-2.5 rounded-md border border-stoneborder dark:border-darkborder bg-paper/60 dark:bg-[#171715]';
        const lbl = document.createElement('div');
        lbl.className = 'font-mono text-[10px] uppercase tracking-wider text-neutral-500';
        lbl.textContent = k;
        const val = document.createElement('div');
        val.className = 'font-mono text-[11px] text-ink dark:text-[#E8E6DF] mt-0.5 break-all';
        val.textContent = String(v);
        card.appendChild(lbl);
        card.appendChild(val);
        jwtSummaryGrid.appendChild(card);
      });

      renderJson(jwtHeaderOut, header);
      renderJson(jwtPayloadOut, claims);
    } catch (err) {
      jwtStatusRow.appendChild(makeBadge(`Decode error: ${err.message}`, 'bad'));
    }
  }

  document.getElementById('jwt-sample-btn')?.addEventListener('click', () => {
    if (jwtInput) jwtInput.value = sampleJwt();
    inspectJwt();
  });
  document.getElementById('jwt-clear-btn')?.addEventListener('click', () => {
    if (jwtInput) jwtInput.value = '';
    inspectJwt();
  });
  jwtInput?.addEventListener('input', inspectJwt);
  jwtReqScope?.addEventListener('input', inspectJwt);
  if (jwtInput) {
    jwtInput.value = sampleJwt();
    inspectJwt();
  }

  // --- Tool 2: Azure CAF Resource Namer ---
  const cafWorkload = document.getElementById('caf-workload');
  const cafEnv = document.getElementById('caf-env');
  const cafRegion = document.getElementById('caf-region');
  const cafInstance = document.getElementById('caf-instance');
  const cafBody = document.getElementById('caf-table-body');
  const cafBicepOut = document.getElementById('caf-bicep-out');
  const REGION_CODES = {
    uksouth: 'uks',
    ukwest: 'ukw',
    westeurope: 'weu',
    northeurope: 'neu',
    eastus2: 'eus2',
    westus2: 'wus2',
  };
  const CAF_RULES = [
    { key: 'rg', label: 'Resource Group', max: 90, alnum: false, varName: 'resourceGroupName' },
    { key: 'swa', label: 'Static Web App', max: 60, alnum: false, varName: 'staticWebAppName' },
    { key: 'ca', label: 'Container App', max: 32, alnum: false, varName: 'containerAppName' },
    { key: 'cae', label: 'Container Apps Env', max: 60, alnum: false, varName: 'containerAppsEnvName' },
    { key: 'kv', label: 'Key Vault', max: 24, alnum: false, varName: 'keyVaultName' },
    { key: 'st', label: 'Storage Account', max: 24, alnum: true, varName: 'storageAccountName' },
    { key: 'sbns', label: 'Service Bus Namespace', max: 50, alnum: false, varName: 'serviceBusName' },
    { key: 'law', label: 'Log Analytics', max: 63, alnum: false, varName: 'logAnalyticsName' },
    { key: 'appi', label: 'App Insights', max: 255, alnum: false, varName: 'appInsightsName' },
    { key: 'sql', label: 'SQL Server', max: 63, alnum: false, varName: 'sqlServerName' },
    { key: 'aks', label: 'AKS Cluster', max: 63, alnum: false, varName: 'aksClusterName' },
    { key: 'acr', label: 'Container Registry', max: 50, alnum: true, varName: 'containerRegistryName' },
  ];
  let latestCafBicep = '';

  function renderCaf() {
    if (!cafWorkload || !cafEnv || !cafRegion || !cafInstance || !cafBody || !cafBicepOut) return;
    const w = cafWorkload.value.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app';
    const env = cafEnv.value.toLowerCase().replace(/[^a-z0-9]/g, '') || 'prod';
    const reg = REGION_CODES[cafRegion.value] || cafRegion.value.slice(0, 4);
    const inst = cafInstance.value.replace(/[^0-9]/g, '') || '001';

    cafBody.textContent = '';
    const bicepLines = [];

    CAF_RULES.forEach((r) => {
      const raw = r.alnum ? `${r.key}${w}${env}${reg}${inst}` : `${r.key}-${w}-${env}-${reg}-${inst}`;
      const truncated = raw.length > r.max;
      const finalName = truncated ? raw.slice(0, r.max).replace(/-+$/, '') : raw;
      bicepLines.push(`var ${r.varName} = '${finalName}'`);

      const tr = document.createElement('tr');
      const tdRes = document.createElement('td');
      tdRes.className = 'px-2 sm:px-3 py-2 text-neutral-600 dark:text-neutral-400';
      tdRes.textContent = r.label;
      const tdName = document.createElement('td');
      tdName.className = 'px-2 sm:px-3 py-2 text-ink dark:text-[#E8E6DF]';
      tdName.textContent = finalName;
      const tdLen = document.createElement('td');
      tdLen.className = `px-2 sm:px-3 py-2 whitespace-nowrap ${truncated ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500 dark:text-neutral-400'}`;
      tdLen.textContent = `${finalName.length}/${r.max}${truncated ? '*' : ''}`;
      const tdCopy = document.createElement('td');
      tdCopy.className = 'px-2 sm:px-3 py-2 text-right';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'underline underline-offset-4 text-accent dark:text-accentdark hover:opacity-80';
      btn.textContent = 'Copy';
      btn.addEventListener('click', () => copyText(finalName, `Copied ${finalName}`));
      tdCopy.appendChild(btn);

      tr.appendChild(tdRes);
      tr.appendChild(tdName);
      tr.appendChild(tdLen);
      tr.appendChild(tdCopy);
      cafBody.appendChild(tr);
    });

    latestCafBicep = bicepLines.join('\n');
    renderBicep(cafBicepOut, latestCafBicep);
  }

  [cafWorkload, cafEnv, cafRegion, cafInstance].forEach((el) => {
    el?.addEventListener('input', renderCaf);
    el?.addEventListener('change', renderCaf);
  });
  document.getElementById('caf-copy-bicep-btn')?.addEventListener('click', () => {
    copyText(latestCafBicep, 'Copied CAF Bicep variables.');
  });
  renderCaf();

  // --- Tool 3: Cron & Azure NCRONTAB Explainer ---
  const cronInput = document.getElementById('cron-input');
  const cronDesc = document.getElementById('cron-description');
  const cronFmtPill = document.getElementById('cron-format-pill');
  const cronBody = document.getElementById('cron-runs-body');
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const londonFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  });
  const utcFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  });

  function parseCronField(expr, min, max, wrapDow = false) {
    const out = new Set();
    for (const rawPart of expr.split(',')) {
      const part = rawPart.trim();
      if (!part) throw new Error(`Empty field token in "${expr}"`);
      let base = part;
      let step = 1;
      if (part.includes('/')) {
        const [b, s] = part.split('/');
        base = b;
        step = Number.parseInt(s, 10);
        if (!Number.isInteger(step) || step <= 0) throw new Error(`Invalid step "${part}"`);
      }
      let start;
      let end;
      if (base === '*') {
        start = min;
        end = max;
      } else if (base.includes('-')) {
        const [a, b] = base.split('-');
        start = Number.parseInt(a, 10);
        end = Number.parseInt(b, 10);
      } else {
        start = end = Number.parseInt(base, 10);
      }
      if (wrapDow && start === 7) start = 0;
      if (wrapDow && end === 7) end = 0;
      if (Number.isNaN(start) || Number.isNaN(end) || start < min || end > max || start > end) {
        throw new Error(`Value out of range (${min}-${max}) in "${part}"`);
      }
      for (let v = start; v <= end; v += step) out.add(v);
    }
    return out;
  }

  function describeCron(raw, fmt) {
    const [sec, min, hr, dom, mon, dow] = raw;
    const bits = [];
    if (sec.startsWith('*/')) bits.push(`Every ${sec.slice(2)} seconds`);
    else if (min.startsWith('*/') && hr === '*') bits.push(`Every ${min.slice(2)} minutes`);
    else if (min === '0' && hr === '*') bits.push('Every hour on the hour');
    else if (min === '0' && hr.startsWith('*/')) bits.push(`Every ${hr.slice(2)} hours`);
    else if (/^\d+$/.test(min) && /^\d+$/.test(hr)) {
      const suf = fmt.startsWith('ncrontab') && sec !== '0' ? `:${sec.padStart(2, '0')}` : '';
      bits.push(`At ${hr.padStart(2, '0')}:${min.padStart(2, '0')}${suf}`);
    } else bits.push(`At sec=${sec}, min=${min}, hour=${hr}`);

    if (dow === '1-5') bits.push('Monday through Friday');
    else if (dow !== '*') {
      const names = dow.split(',').map((d) => (/^\d+$/.test(d) ? DOW[Number(d) % 7] : d));
      bits.push(`on ${names.join(', ')}`);
    }
    if (dom !== '*') bits.push(`on day ${dom} of month`);
    if (mon !== '*') bits.push(`in month ${mon}`);
    return bits.join(' ');
  }

  function renderCron() {
    if (!cronInput || !cronDesc || !cronFmtPill || !cronBody) return;
    cronBody.textContent = '';
    try {
      const fields = cronInput.value.trim().split(/\s+/).filter(Boolean);
      let fmt;
      let raw;
      if (fields.length === 5) {
        fmt = 'cron (5-field)';
        raw = ['0', ...fields];
      } else if (fields.length === 6) {
        fmt = 'ncrontab (6-field)';
        raw = fields;
      } else {
        throw new Error(`Expected 5 (cron) or 6 (NCRONTAB) fields, got ${fields.length}`);
      }
      const secs = parseCronField(raw[0], 0, 59);
      const mins = parseCronField(raw[1], 0, 59);
      const hrs = parseCronField(raw[2], 0, 23);
      const doms = parseCronField(raw[3], 1, 31);
      const mons = parseCronField(raw[4], 1, 12);
      const dows = parseCronField(raw[5], 0, 6, true);
      const domWild = raw[3] === '*';
      const dowWild = raw[5] === '*';

      cronFmtPill.textContent = fmt;
      cronDesc.textContent = describeCron(raw, fmt);

      const results = [];
      const cursor = new Date();
      cursor.setUTCMilliseconds(0);
      cursor.setUTCSeconds(cursor.getUTCSeconds() + 1);
      const limit = cursor.getTime() + 366 * 86400 * 1000;

      while (results.length < 5 && cursor.getTime() <= limit) {
        if (!mons.has(cursor.getUTCMonth() + 1)) {
          cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
          cursor.setUTCHours(0, 0, 0, 0);
          continue;
        }
        const dayMatch =
          domWild || dowWild
            ? doms.has(cursor.getUTCDate()) && dows.has(cursor.getUTCDay())
            : doms.has(cursor.getUTCDate()) || dows.has(cursor.getUTCDay());
        if (!dayMatch) {
          cursor.setUTCDate(cursor.getUTCDate() + 1);
          cursor.setUTCHours(0, 0, 0, 0);
          continue;
        }
        if (!hrs.has(cursor.getUTCHours())) {
          cursor.setUTCHours(cursor.getUTCHours() + 1, 0, 0, 0);
          continue;
        }
        if (!mins.has(cursor.getUTCMinutes())) {
          cursor.setUTCMinutes(cursor.getUTCMinutes() + 1, 0, 0);
          continue;
        }
        if (!secs.has(cursor.getUTCSeconds())) {
          cursor.setUTCSeconds(cursor.getUTCSeconds() + 1, 0);
          continue;
        }
        results.push(new Date(cursor.getTime()));
        cursor.setUTCSeconds(cursor.getUTCSeconds() + 1, 0);
      }

      results.forEach((dt, i) => {
        const tr = document.createElement('tr');
        const c1 = document.createElement('td');
        c1.className = 'px-3 py-2 text-neutral-500';
        c1.textContent = String(i + 1);
        const c2 = document.createElement('td');
        c2.className = 'px-3 py-2';
        c2.textContent = utcFmt.format(dt);
        const c3 = document.createElement('td');
        c3.className = 'px-3 py-2 text-accent dark:text-accentdark';
        c3.textContent = londonFmt.format(dt);
        tr.appendChild(c1);
        tr.appendChild(c2);
        tr.appendChild(c3);
        cronBody.appendChild(tr);
      });
    } catch (err) {
      cronFmtPill.textContent = 'Invalid';
      cronDesc.textContent = err.message;
    }
  }

  document.querySelectorAll('.cron-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (cronInput) cronInput.value = btn.getAttribute('data-cron-preset') || '';
      renderCron();
    });
  });
  cronInput?.addEventListener('input', renderCron);
  renderCron();

  // --- Tool 4: LLM Token & API Cost Estimator ---
  const tokInput = document.getElementById('tok-input');
  const tokOutput = document.getElementById('tok-output');
  const tokCachePct = document.getElementById('tok-cache-pct');
  const tokCustomIn = document.getElementById('tok-custom-in');
  const tokCustomOut = document.getElementById('tok-custom-out');
  const tokSyncBadge = document.getElementById('tok-sync-badge');
  const tokChars = document.getElementById('tok-chars');
  const tokWords = document.getElementById('tok-words');
  const tokCount = document.getElementById('tok-count');
  const tokCtxPct = document.getElementById('tok-ctx-pct');
  const tokCtxBar = document.getElementById('tok-ctx-bar');
  const tokBody = document.getElementById('tok-table-body');

  let MODELS = [
    { label: 'Gemini 4 Carbon', provider: 'Google', contextWindow: 1_048_576, inputPerMillionUsd: 4.0, outputPerMillionUsd: 20.0, cacheReadPerMillionUsd: 0.2 },
    { label: 'Gemini 4 Neon', provider: 'Google', contextWindow: 1_048_576, inputPerMillionUsd: 3.0, outputPerMillionUsd: 15.0, cacheReadPerMillionUsd: 0.15 },
    { label: 'Gemini 4 Hydrogen', provider: 'Google', contextWindow: 1_048_576, inputPerMillionUsd: 1.5, outputPerMillionUsd: 7.5, cacheReadPerMillionUsd: 0.075 },
    { label: 'Gemini Helium', provider: 'Google', contextWindow: 1_048_576, inputPerMillionUsd: 1.5, outputPerMillionUsd: 7.5, cacheReadPerMillionUsd: 0.075 },
    { label: 'Claude Mythos 5.2', provider: 'Anthropic', contextWindow: 1_000_000, inputPerMillionUsd: 8.0, outputPerMillionUsd: 40.0, cacheReadPerMillionUsd: 0.2 },
    { label: 'Claude Opus 5.6', provider: 'Anthropic', contextWindow: 1_000_000, inputPerMillionUsd: 4.0, outputPerMillionUsd: 20.0, cacheReadPerMillionUsd: 0.2 },
    { label: 'Claude Sonnet 5.6', provider: 'Anthropic', contextWindow: 1_000_000, inputPerMillionUsd: 2.0, outputPerMillionUsd: 10.0, cacheReadPerMillionUsd: 0.1 },
    { label: 'Claude Haiku 5.5', provider: 'Anthropic', contextWindow: 1_000_000, inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.5, cacheReadPerMillionUsd: 0.01 },
    { label: 'GPT-6.3 Astra', provider: 'OpenAI', contextWindow: 922_000, inputPerMillionUsd: 8.0, outputPerMillionUsd: 40.0, cacheReadPerMillionUsd: 0.4 },
    { label: 'GPT-6.2 Sol', provider: 'OpenAI', contextWindow: 922_000, inputPerMillionUsd: 2.0, outputPerMillionUsd: 10.0, cacheReadPerMillionUsd: 0.1 },
    { label: 'GPT-6.1 Terra', provider: 'OpenAI', contextWindow: 922_000, inputPerMillionUsd: 1.0, outputPerMillionUsd: 5.0, cacheReadPerMillionUsd: 0.05 },
    { label: 'GPT-6 Luna', provider: 'OpenAI', contextWindow: 922_000, inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.5, cacheReadPerMillionUsd: 0.01 },
  ];
  let selectedProvider = 'all';
  const tokProviderBtns = document.querySelectorAll('.tok-provider-btn');

  // Token-aware zero-dep estimator (handles prose, numbers, and dense JSON/code punctuation)
  function estimateTokensSmart(text) {
    if (!text.trim()) return 0;
    const chunks = text.match(/[A-Za-z]+|\d+|[^\sA-Za-z\d]/g) || [];
    let total = 0;
    for (const ch of chunks) {
      if (/^[A-Za-z]+$/.test(ch)) {
        total += ch.length <= 5 ? 1 : Math.ceil(ch.length / 4.2);
      } else if (/^\d+$/.test(ch)) {
        total += Math.ceil(ch.length / 2.5);
      } else {
        total += 0.85;
      }
    }
    return Math.max(1, Math.round(total));
  }

  function fmtRate(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    return v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`;
  }

  function fmtMoney(v) {
    return v < 10 ? `$${v.toFixed(2)}` : `$${v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function renderTokens() {
    if (!tokInput || !tokOutput || !tokBody) return;
    const text = tokInput.value;
    const chars = text.length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const inTok = estimateTokensSmart(text);
    const outTok = Math.max(0, Number.parseInt(tokOutput.value || '0', 10) || 0);
    const cacheFrac = Math.min(0.95, Math.max(0, (Number.parseFloat(tokCachePct?.value || '0') || 0) / 100));
    const pct200 = Math.min(100, (inTok / 200_000) * 100);

    if (tokChars) tokChars.textContent = chars.toLocaleString('en-GB');
    if (tokWords) tokWords.textContent = words.toLocaleString('en-GB');
    if (tokCount) tokCount.textContent = `~${inTok.toLocaleString('en-GB')}`;
    if (tokCtxPct) tokCtxPct.textContent = `${pct200.toFixed(2)}%`;
    if (tokCtxBar) tokCtxBar.style.width = `${Math.max(inTok ? 1 : 0, pct200)}%`;

    const rowsToShow =
      selectedProvider === 'all'
        ? MODELS.slice()
        : MODELS.filter((m) => m.provider === selectedProvider);
    const customInVal = tokCustomIn && tokCustomIn.value !== '' ? Number.parseFloat(tokCustomIn.value) : NaN;
    const customOutVal = tokCustomOut && tokCustomOut.value !== '' ? Number.parseFloat(tokCustomOut.value) : NaN;
    if (Number.isFinite(customInVal) && customInVal >= 0 && Number.isFinite(customOutVal) && customOutVal >= 0) {
      rowsToShow.unshift({
        label: 'Custom Rate',
        contextWindow: 200_000,
        inputPerMillionUsd: customInVal,
        outputPerMillionUsd: customOutVal,
        cacheReadPerMillionUsd: null,
        isCustom: true,
      });
    }

    tokBody.textContent = '';
    rowsToShow.forEach((m) => {
      const cacheRate = typeof m.cacheReadPerMillionUsd === 'number' ? m.cacheReadPerMillionUsd : m.inputPerMillionUsd;
      const effectiveInRate = m.inputPerMillionUsd * (1 - cacheFrac) + cacheRate * cacheFrac;
      const perCall = (inTok / 1e6) * effectiveInRate + (outTok / 1e6) * m.outputPerMillionUsd;
      const tr = document.createElement('tr');
      if (m.isCustom) {
        tr.className = 'bg-accent/5 dark:bg-accentdark/10';
      }
      const cells = [
        m.label,
        `${fmtRate(m.inputPerMillionUsd)} / ${fmtRate(m.cacheReadPerMillionUsd)} / ${fmtRate(m.outputPerMillionUsd)}`,
        `${((inTok / m.contextWindow) * 100).toFixed(2)}%`,
        fmtMoney(perCall * 1_000),
        fmtMoney(perCall * 10_000),
        fmtMoney(perCall * 100_000),
      ];
      cells.forEach((val, idx) => {
        const td = document.createElement('td');
        td.className = `px-2 sm:px-3 py-2 whitespace-nowrap ${
          idx === 0
            ? m.isCustom
              ? 'text-accent dark:text-accentdark font-medium'
              : 'text-ink dark:text-[#E8E6DF]'
            : 'text-neutral-600 dark:text-neutral-300'
        }`;
        td.textContent = val;
        tr.appendChild(td);
      });
      tokBody.appendChild(tr);
    });
  }

  document.getElementById('tok-sample-btn')?.addEventListener('click', () => {
    if (tokInput) {
      tokInput.value =
        'You are a pragmatic Azure SRE assistant operating inside a UK financial services tenant. Given structured Log Analytics KQL output and Service Bus dead-letter queue summaries, identify the single most likely root cause, cite exact resource names, and propose a safe remediation step. Never invent secrets, never execute destructive actions, and flag Sev 1 customer-facing impact immediately.';
    }
    renderTokens();
  });
  [tokInput, tokOutput, tokCachePct, tokCustomIn, tokCustomOut].forEach((el) => {
    el?.addEventListener('input', renderTokens);
  });

  if (tokProviderBtns.length) {
    const provActive = ['border-ink', 'bg-ink', 'text-paper', 'dark:border-[#E8E6DF]', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
    const provInactive = ['border-stoneborder', 'dark:border-darkborder', 'text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];
    tokProviderBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedProvider = btn.getAttribute('data-tok-provider') || 'all';
        tokProviderBtns.forEach((b) => {
          const active = b === btn;
          b.setAttribute('aria-pressed', String(active));
          b.classList.remove(...(active ? provInactive : provActive));
          b.classList.add(...(active ? provActive : provInactive));
        });
        renderTokens();
      });
    });
  }

  renderTokens();

  // Hydrate live pricing from build-time /assets/models.json (strict 'self' CSP)
  (async () => {
    try {
      const res = await fetch('/assets/models.json', { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (Array.isArray(data.models) && data.models.length > 0) {
        MODELS = data.models;
        renderTokens();
      }
      if (tokSyncBadge && data.syncedAt) {
        const d = new Date(data.syncedAt);
        const label = Number.isNaN(d.getTime())
          ? 'Synced'
          : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        tokSyncBadge.textContent = `Pricing synced ${label}`;
      }
    } catch {
      if (tokSyncBadge) tokSyncBadge.textContent = 'Bundled pricing';
    }
  })();

  // --- Tool 5: DevOps Pocket Knife ---
  const jsonInput = document.getElementById('json-input');
  const jsonStatus = document.getElementById('json-status');
  document.getElementById('json-format-btn')?.addEventListener('click', () => {
    if (!jsonInput || !jsonStatus) return;
    try {
      jsonInput.value = JSON.stringify(JSON.parse(jsonInput.value), null, 2);
      jsonStatus.textContent = 'Valid JSON (formatted)';
      jsonStatus.className = 'font-mono text-[11px] text-emerald-600 dark:text-emerald-400';
    } catch (err) {
      jsonStatus.textContent = err.message;
      jsonStatus.className = 'font-mono text-[11px] text-rose-600 dark:text-rose-400';
    }
  });
  document.getElementById('json-minify-btn')?.addEventListener('click', () => {
    if (!jsonInput || !jsonStatus) return;
    try {
      jsonInput.value = JSON.stringify(JSON.parse(jsonInput.value));
      jsonStatus.textContent = 'Valid JSON (minified)';
      jsonStatus.className = 'font-mono text-[11px] text-emerald-600 dark:text-emerald-400';
    } catch (err) {
      jsonStatus.textContent = err.message;
      jsonStatus.className = 'font-mono text-[11px] text-rose-600 dark:text-rose-400';
    }
  });
  document.getElementById('json-copy-btn')?.addEventListener('click', () => {
    if (jsonInput?.value) copyText(jsonInput.value, 'Copied JSON.');
  });

  const b64Input = document.getElementById('b64-input');
  const b64Status = document.getElementById('b64-status');
  document.getElementById('b64-encode-btn')?.addEventListener('click', () => {
    if (!b64Input || !b64Status) return;
    const bytes = new TextEncoder().encode(b64Input.value);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    b64Input.value = btoa(bin);
    b64Status.textContent = 'Encoded';
  });
  document.getElementById('b64-decode-btn')?.addEventListener('click', () => {
    if (!b64Input || !b64Status) return;
    try {
      const bin = atob(b64Input.value.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      b64Input.value = new TextDecoder().decode(bytes);
      b64Status.textContent = 'Decoded';
    } catch {
      b64Status.textContent = 'Invalid Base64 input';
    }
  });
  document.getElementById('b64-copy-btn')?.addEventListener('click', () => {
    if (b64Input?.value) copyText(b64Input.value, 'Copied Base64.');
  });

  const genOut = document.getElementById('gen-output');
  function randomBytes(n) {
    const arr = new Uint8Array(n);
    crypto.getRandomValues(arr);
    return arr;
  }
  document.getElementById('gen-uuid-btn')?.addEventListener('click', () => {
    if (genOut) genOut.value = crypto.randomUUID();
  });
  document.getElementById('gen-hex-btn')?.addEventListener('click', () => {
    if (genOut) genOut.value = Array.from(randomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  });
  document.getElementById('gen-b64url-btn')?.addEventListener('click', () => {
    if (!genOut) return;
    let bin = '';
    randomBytes(32).forEach((b) => { bin += String.fromCharCode(b); });
    genOut.value = btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  });
  document.getElementById('gen-pw-btn')?.addEventListener('click', () => {
    if (!genOut) return;
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+';
    const bytes = randomBytes(24);
    genOut.value = Array.from(bytes, (b) => charset[b % charset.length]).join('');
  });
  document.getElementById('gen-copy-btn')?.addEventListener('click', () => {
    if (genOut?.value) copyText(genOut.value, 'Copied generated value.');
  });
  if (genOut) genOut.value = crypto.randomUUID();

  // --- Command Palette (⌘K / Ctrl+K) ---
  const HEALTH_ENDPOINT = '/api/health';
  const cmdkModal = document.getElementById('cmdk-modal');
  const cmdkInput = document.getElementById('cmdk-input');
  const cmdkList = document.getElementById('cmdk-list');
  const cmdkOpenBtn = document.getElementById('cmdk-open-btn');
  const cmdkCloseBtn = document.getElementById('cmdk-close-btn');
  const cmdkBackdrop = document.getElementById('cmdk-backdrop');

  function jumpToTool(id) {
    activateTab(id, true);
    document.getElementById('tools-main')?.scrollIntoView({ behavior: 'smooth' });
  }

  if (cmdkModal && cmdkInput && cmdkList) {
    const COMMANDS = [
      { label: 'Live Demo: Entra MCP Pipeline', hint: '#mcp', run: () => jumpToTool('mcp') },
      { label: 'Live Demo: Azure Alerting Matrix', hint: '#alerts', run: () => jumpToTool('alerts') },
      { label: 'Tool: Entra ID / JWT Inspector', hint: '#jwt · Go CLI', run: () => jumpToTool('jwt') },
      { label: 'Tool: Azure CAF Resource Namer', hint: '#caf · .NET 10', run: () => jumpToTool('caf') },
      { label: 'Tool: Cron & NCRONTAB Explainer', hint: '#cron · Python', run: () => jumpToTool('cron') },
      { label: 'Tool: LLM Token & Cost Estimator', hint: '#tokens · TS', run: () => jumpToTool('tokens') },
      { label: 'Tool: DevOps Pocket Knife', hint: '#knife · JSON/B64', run: () => jumpToTool('knife') },
      { label: 'Back to Portfolio Home', hint: '/', run: () => { window.location.href = '/'; } },
      { label: 'Go to Services & Sprints', hint: '/#services', run: () => { window.location.href = '/#services'; } },
      { label: 'Go to Selected Work & Tooling', hint: '/#work', run: () => { window.location.href = '/#work'; } },
      { label: 'Go to Open-Source Repositories', hint: '/#opensource', run: () => { window.location.href = '/#opensource'; } },
      { label: 'Go to Experience & CV', hint: '/#cv', run: () => { window.location.href = '/#cv'; } },
      { label: 'Go to Contact Form', hint: '/#contact', run: () => { window.location.href = '/#contact'; } },
      { label: 'Open entra-jwt-inspect (Go)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/entra-jwt-inspect`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-caf-namer (.NET 10)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-caf-namer`, '_blank', 'noopener,noreferrer') },
      { label: 'Open ncrontab-explain (Python)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/ncrontab-explain`, '_blank', 'noopener,noreferrer') },
      { label: 'Open llm-token-cost (TypeScript)', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/llm-token-cost`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-alerts-bicep-kit', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-alerts-bicep-kit`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-entra-fastmcp-starter', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-entra-fastmcp-starter`, '_blank', 'noopener,noreferrer') },
      { label: 'Open azure-entra-mcp-dotnet-starter', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/azure-entra-mcp-dotnet-starter`, '_blank', 'noopener,noreferrer') },
      { label: 'Open portfolio source', hint: 'GitHub ↗', run: () => window.open(`${GH_ORG_URL}/portfolio`, '_blank', 'noopener,noreferrer') },
      { label: 'Download CV (PDF)', hint: '1-page A4', run: () => { const a = document.createElement('a'); a.href = '/Rock-Automaton-Ethan-C-CV.pdf'; a.download = 'Rock-Automaton-Ethan-C-CV.pdf'; a.click(); } },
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

  // --- Live /api/health status pill in footer ---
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
});
