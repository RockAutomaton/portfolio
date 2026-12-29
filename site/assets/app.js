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

  // 10. Prefill contact form from /tools.html#alerts deep link (?offer=alerting&services=...)
  (() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('offer') === 'alerting') {
      const services = params.get('services') || 'Azure Monitor baseline';
      prefillContact(
        'Azure Alerting, IaC & Health Check',
        `Hi Ethan,\n\nWe'd like help auditing and deploying Azure Monitor alerting in Bicep covering: ${services}.\n\nCould you share availability for a fixed-fee sprint?`
      );
    }
  })();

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
      { label: 'Live Demo: Entra MCP Pipeline', hint: '/tools.html#mcp', run: () => { window.location.href = '/tools.html#mcp'; } },
      { label: 'Live Demo: Azure Alerting Matrix', hint: '/tools.html#alerts', run: () => { window.location.href = '/tools.html#alerts'; } },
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
