// login.js 
(() => {
  if (window.__LOGIN_WIRED__) return;
  window.__LOGIN_WIRED__ = true;

  document.addEventListener('DOMContentLoaded', () => {
    const API = window.__API_BASE__ || 'http://localhost:5500/api';
    const TOKEN_KEY = 'noteapp_token';

    const form      = document.getElementById('authForm');
    const nameRow   = document.getElementById('nameRow');
    const titleEl   = document.getElementById('authTitle');
    const emailEl   = document.getElementById('authEmail');
    const passEl    = document.getElementById('authPassword');
    const submitEl  = document.getElementById('authSubmit'); // <button type="button"> in HTML
    const toggleEl  = document.getElementById('authToggle');
    const altText   = document.getElementById('altText');
    const errEl     = document.getElementById('authError');
    const nameInput = document.getElementById('authName');

    
form.addEventListener('submit', (e) => {
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
});

// Catches accidental submits on the page
document.addEventListener('submit', (e) => {
  if (e.target !== form) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true); 


form.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
    e.preventDefault();
  }
});

    // ---- helps guard against native submit/navigation ----
    if (form) {
      form.setAttribute('action', 'javascript:void(0)');
      form.setAttribute('novalidate', 'novalidate');
      // Swallow any submit that could slip through
      form.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); }, { capture: true });
      // Prevent Enter from triggering native submit; optionally trigger our button instead
      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); /* submitEl?.click(); */ }
      });
    }
    // Block stray submits from extensions/PMs on the page
    document.addEventListener('submit', (e) => {
      if (e.target !== form) { e.preventDefault(); e.stopPropagation(); }
    }, { capture: true });

  

    // ---- mode handling (#register / #login) with persistence ----
    const getHashMode = () => (location.hash === '#register' ? 'register' : 'login');
    const getSavedMode = () => sessionStorage.getItem('AUTH_MODE') || '';
    const setHash = (m) => {
      const h = m === 'register' ? '#register' : '#login';
      if (location.hash !== h) history.replaceState(null, '', h);
      sessionStorage.setItem('AUTH_MODE', m); // persist across reloads
    };
    let mode = getHashMode() || getSavedMode() || 'login';

    function setMode(m) {
      mode = m;
      setHash(m);
      const reg = m === 'register';
      nameRow?.classList.toggle('hidden', !reg);
      if (titleEl)  titleEl.textContent  = reg ? 'Create an account' : 'Log in';
      if (submitEl) submitEl.textContent = reg ? 'Create account'   : 'Log in';
      if (altText)  altText.textContent  = reg ? 'Already have an account?' : 'New here?';
      if (toggleEl) toggleEl.textContent = reg ? 'Log in' : 'Create an account';
      if (passEl)   passEl.autocomplete  = reg ? 'new-password' : 'current-password';
      errEl.textContent = '';
    }

    window.addEventListener('hashchange', () => setMode(getHashMode()));
    toggleEl?.addEventListener('click', () => {
      setMode(mode === 'login' ? 'register' : 'login');
      // Clear values to discourage premature autofill “save” prompts
      // this was added as google was prematurely trying to auto fill in-complete log in fields
      if (emailEl) emailEl.value = '';
      if (passEl)  passEl.value  = '';
      if (nameInput) nameInput.value = '';
    });

    // ---- DO auth on button click (never native submit) ----
    async function handleAuth() {
      errEl.textContent = '';

      const email = (emailEl?.value || '').trim();
      const password = passEl?.value || '';
      const name = (nameInput?.value || '').trim();

      if (!email || !password || (mode === 'register' && !name)) {
        errEl.textContent = 'Please fill in all required fields.';
        return;
      }

      const payload  = mode === 'login' ? { email, password } : { name, email, password };
      const endpoint = `${API}/auth/${mode === 'login' ? 'login' : 'register'}`;

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          redirect: 'manual',
        });

        // Try to parse JSON; if it fails we still handle status below
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.token) {
          throw new Error(data.message || `Authentication failed (${res.status})`);
        }

        localStorage.setItem(TOKEN_KEY, data.token);
        // Clear mode memory so we default to login next time we visit
        sessionStorage.removeItem('AUTH_MODE');
        location.href = 'index.html';
      } catch (err) {
        errEl.textContent = err.message || 'Something went wrong';
      }
    }

    submitEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAuth();
    });

    // Initialize UI
    setMode(mode);
  });
})();
