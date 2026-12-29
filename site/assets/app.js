document.addEventListener('DOMContentLoaded', () => {
  const FORM_ENDPOINT = '/api/contact';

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

  // 6. Service row "Enquire" buttons -> pre-select topic & scroll to form
  document.querySelectorAll('.offer-select-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const offerName = btn.getAttribute('data-offer') || '';
      const offerSelect = document.getElementById('offer');
      if (offerSelect && offerName) {
        const match = Array.from(offerSelect.options).find(
          (opt) => opt.value === offerName || opt.textContent.trim() === offerName
        );
        if (match) offerSelect.value = match.value;
      }
      const contactSection = document.getElementById('contact');
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth' });
      }
      const nameInput = document.getElementById('name');
      if (nameInput) nameInput.focus({ preventScroll: true });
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

  // 8. Spam-safe form submission (/api/contact)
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
