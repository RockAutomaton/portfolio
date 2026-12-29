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

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      html.classList.toggle('dark');
      try {
        localStorage.setItem('theme', html.classList.contains('dark') ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
      updateThemeLabel();
    });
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
    const re = /('(?:\\.|[^'\\])*')|\b(var|param|module)\b/g;
    let last = 0;
    let m;
    while ((m = re.exec(code)) !== null) {
      if (m.index > last) appendTok(el, code.slice(last, m.index), null);
      if (m[1]) appendTok(el, m[1], 'tok-str');
      else if (m[2]) appendTok(el, m[2], 'tok-kw');
      last = re.lastIndex;
    }
    if (last < code.length) appendTok(el, code.slice(last), null);
  }

  // Tab switching synced with URL hash (#jwt, #caf, #cron, #tokens, #knife)
  const TAB_IDS = ['jwt', 'caf', 'cron', 'tokens', 'knife'];
  const tabBtns = document.querySelectorAll('.tool-tab-btn');
  const activeTabCls = ['bg-ink', 'text-paper', 'dark:bg-[#E8E6DF]', 'dark:text-charcoal'];
  const inactiveTabCls = ['text-neutral-600', 'dark:text-neutral-400', 'hover:text-ink', 'dark:hover:text-white'];

  function activateTab(id, pushHash = false) {
    const key = TAB_IDS.includes(id) ? id : 'jwt';
    tabBtns.forEach((btn) => {
      const active = btn.getAttribute('data-tool-tab') === key;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.remove(...(active ? inactiveTabCls : activeTabCls));
      btn.classList.add(...(active ? activeTabCls : inactiveTabCls));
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
      activateTab(btn.getAttribute('data-tool-tab') || 'jwt', true);
    });
  });

  window.addEventListener('hashchange', () => {
    activateTab(window.location.hash.replace('#', ''), false);
  });
  activateTab(window.location.hash.replace('#', ''), false);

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
      tdRes.className = 'px-3 py-2 text-neutral-600 dark:text-neutral-400';
      tdRes.textContent = r.label;
      const tdName = document.createElement('td');
      tdName.className = 'px-3 py-2 text-ink dark:text-[#E8E6DF]';
      tdName.textContent = finalName;
      const tdLen = document.createElement('td');
      tdLen.className = `px-3 py-2 whitespace-nowrap ${truncated ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500'}`;
      tdLen.textContent = `${finalName.length}/${r.max}${truncated ? '*' : ''}`;
      const tdCopy = document.createElement('td');
      tdCopy.className = 'px-3 py-2 text-right';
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
        td.className = `px-3 py-2 whitespace-nowrap ${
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
});
