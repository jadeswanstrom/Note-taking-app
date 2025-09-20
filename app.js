(() => {
  "use strict";

  // -------- singleton guard (avoid double init if <script> is included twice) --------
  if (window.__NOTE_APP_SINGLETON__) {
    console.warn("[noteapp] app.js already loaded — skipping second init");
    return;
  }
  window.__NOTE_APP_SINGLETON__ = true;

  /* ============================================================
     API + Utilities
  ============================================================ */
  const DEBUG_AUTH = /[?&]debugAuth=1\b/.test(location.search);
  const dbg = (...a) => { if (DEBUG_AUTH) console.log(...a); };

  const TOKEN_KEY = "noteapp_token";
  const getToken  = () => localStorage.getItem(TOKEN_KEY);
  const setToken  = (t) => t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

  const API_BASE =
    window.__API_BASE__ ||
    ((location.hostname === "localhost" || location.hostname === "127.0.0.1")
      ? "http://localhost:5500/api"
      : "/api");

  dbg("API_BASE =", API_BASE);

  async function api(path, opts = {}) {
    const token = getToken();

    const req = {
      method: opts.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body, // caller stringifies
    };

    dbg("→", req.method, API_BASE + path, req);
    const res  = await fetch(API_BASE + path, req);
    const text = await res.text();
    let data   = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    dbg("←", res.status, API_BASE + path, data);

    if (!res.ok) {
      // On 401, clear token and (redirect to login 
      if (res.status === 401) {
        setToken(null);
        setTimeout(() => {
          if (!/login\.html$/i.test(location.pathname)) location.href = "login.html";
        }, 0);
      }
      const msg = (data && (data.message || data.error)) || res.statusText || "Request failed";
      const err = new Error(msg);
      err.status = res.status;
      err.url    = API_BASE + path;
      err.body   = data;
      throw err;
    }
    return data;
  }

  const byId = (id) => document.getElementById(id);
  const qs   = (sel, root = document) => root.querySelector(sel);
  const qsa  = (sel, root = document) => [...root.querySelectorAll(sel)];
  const escapeHTML = (s = "") =>
    s.replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

  // Cover classes available
  const BUILTIN_COVERS = [
    "cover-composition","cover-composition-pink", "cover-lab","cover-bows","cover-hearts",
    "cover-strawberries","cover-mushrooms","cover-knit","cover-gingham",
  ];

  // NEW: simple auth enforcer used by notebook/trash pages
  function enforceAuth() {
    if (getToken()) return true;
    location.replace("login.html");
    return false;
  }

  /* ============================================================
     HOME (index.html)
  ============================================================ */
  function initHome(){
    // Only run on home page
    const grid = byId("grid");
    if (!grid) return;

    // Redirect unauthenticated users away from home
    if (!getToken()) { location.replace("login.html"); return; }

    // Guard
    if (window.__HOME_WIRED__) return;
    window.__HOME_WIRED__ = true;

    // Existing elements in your layout
    const recentGrid      = byId("recentGrid") || null;
    const searchInput     = byId("searchInput") || null;
    const clearRecentBtn  = byId("clearRecentBtn") || null;

    // Create button (“+ New Notebook” card)
    const createBtn = qs("#addCard, [data-create], .js-create-notebook, .create-button, button.create");

    // Modal + form (support <dialog> or div-based)
    const modal = qs("#createModal, .create-modal, [data-modal='create']");
    const form  = (modal && qs("#createForm, form, .create-form, [data-form='create']", modal))
               || qs("#createForm, .create-form, [data-form='create']");

    // Inputs/containers inside the modal
    const titleInput      = byId("nbTitle");
    const coversContainer = byId("coversContainer");
    const paperContainer  = byId("paperContainer");
    const closeButtons    = modal ? qsa(".modal-close, [data-close]", modal) : [];
    const modalCreateBtn  = modal ? qs("#createForm #createBtn", modal) : null;

    // ---------- modal helpers ----------
    function openCreateModal() {
      if (!modal) return;

      // (Re)populate pickers
      renderCoverChooser(coversContainer, "cover-knit");
      renderPaperChooser(paperContainer, "lined");
      if (titleInput) titleInput.value = "";

      if (typeof modal.showModal === "function") {
        try { modal.showModal(); } catch { modal.setAttribute("open",""); }
      } else {
        modal.classList.add("open");
        modal.removeAttribute("hidden");
      }
    }
    function closeCreateModal() {
      if (!modal) return;
      if (typeof modal.close === "function") {
        try { modal.close(); } catch { modal.removeAttribute("open"); }
      } else {
        modal.classList.remove("open");
        modal.setAttribute("hidden","");
      }
    }

    // Backdrop click + close button
    if (modal) {
      modal.addEventListener("click", (e) => { if (e.target === modal) closeCreateModal(); });
      closeButtons.forEach(btn => btn.addEventListener("click", closeCreateModal));
    }

    // ---------- pickers ----------
    function renderCoverChooser(container, selectedId = "cover-knit") {
      if (!container) return;
      container.innerHTML = "";
      const unique = [...new Set(BUILTIN_COVERS)];
      unique.forEach((id, idx) => {
        const inputId = `cov_${id}_${idx}`;
        const label = document.createElement("label");
        label.className = "cover-option";
        label.innerHTML = `
          <input type="radio" name="cover" id="${inputId}" value="${id}" ${id===selectedId?"checked":""} />
          <div class="cover ${id}"></div>
        `;
        container.appendChild(label);
      });
    }
    function renderPaperChooser(container, selected="lined"){
      if (!container) return;
      container.innerHTML = "";
      [
        { id:"lined", label:"Lined" },
        { id:"graph", label:"Graph" },
        { id:"dot",   label:"Bullet" },
      ].forEach((p, idx) => {
        const inputId = `paper_${p.id}_${idx}`;
        const wrap = document.createElement("label");
        wrap.className = "paper-option";
        wrap.innerHTML = `
          <input type="radio" name="paper" id="${inputId}" value="${p.id}" ${p.id===selected?"checked":""} />
          <div class="paper-thumb paper-${p.id}" title="${p.label}"></div>
        `;
        container.appendChild(wrap);
      });
    }

    // ---------- card rendering ----------
    function renderCard(nb) {
      const el = document.createElement("div");
      el.className = "card notebook";
      el.setAttribute("role","button");
      el.setAttribute("tabindex","0");

      el.innerHTML = `
        <div class="nb-cover ${nb.cover || "cover-knit"}"></div>
        <div class="nb-label">${escapeHTML(nb.title || "Untitled")}</div>

        <button type="button" class="kebab-btn" aria-haspopup="menu" aria-expanded="false" title="Options">⋯</button>
        <div class="card-menu" role="menu">
          <button type="button" class="menu-open" role="menuitem">Open</button>
          <button type="button" class="menu-delete danger" role="menuitem">Move to Trash</button>
        </div>
      `;

      const open   = () => { location.href = `notebook.html?id=${encodeURIComponent(nb._id)}`; };
      const kebab  = el.querySelector(".kebab-btn");
      const menu   = el.querySelector(".card-menu");
      const openBtn= el.querySelector(".menu-open");
      const delBtn = el.querySelector(".menu-delete");

      el.addEventListener("click", (e) => { if (!e.target.closest(".kebab-btn,.card-menu")) open(); });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
      });
      kebab?.addEventListener("click", (e) => {
        e.stopPropagation();
        document.querySelectorAll(".card-menu.open").forEach(m => m.classList.remove("open"));
        menu?.classList.toggle("open");
        kebab.setAttribute("aria-expanded", String(menu?.classList.contains("open")));
      });
      openBtn?.addEventListener("click", (e) => { e.stopPropagation(); open(); });
      delBtn?.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm(`Move "${nb.title}" to Trash? You can restore it later.`)) return;
        try {
          await api(`/notes/${nb._id}`, { method: "DELETE" }); // soft-delete
          await renderAll();
        } catch (err) {
          alert("Delete failed: " + err.message);
        }
      });

      return el;
    }

    // --------   Close menus when clicking elsewhere -----------
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".kebab-btn, .card-menu")) {
        document.querySelectorAll(".card-menu.open").forEach(m => m.classList.remove("open"));
        document.querySelectorAll(".kebab-btn[aria-expanded='true']")
          .forEach(b => b.setAttribute("aria-expanded","false"));
      }
    });

    // ---------- fetch + render ----------
    async function renderAll(){
      grid.querySelectorAll(".card.notebook").forEach(n => n.remove());
      const term = (searchInput?.value || "").trim();
      try {
        const query = term ? `?search=${encodeURIComponent(term)}` : "";
        const list = await api(`/notes${query}`);

        // main grid: alpha by title
        list
          .slice()
          .sort((a,b) => (a.title||"").localeCompare(b.title||""))
          .forEach(nb => grid.appendChild(renderCard(nb)));

        // recent grid (if present)
        if (recentGrid) {
          recentGrid.innerHTML = "";
          const recent = list
            .slice()
            .sort((a,b) => new Date(b.updatedAt) - new Date(a.updatedAt))
            .slice(0, 12);
          if (!recent.length) {
            recentGrid.innerHTML = `<p class="nb-sub">No recent notebooks yet.</p>`;
          } else {
            recent.forEach(nb => recentGrid.appendChild(renderCard(nb)));
          }
        }
      } catch (err) {
        console.error("renderAll failed:", err);
        const msg = err?.status ? `${err.status} — ${err.message}` : err?.message || "Unknown error";
        alert("Failed to load notebooks: " + msg);
      }
    }

    // ---------- create & search ----------
    createBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openCreateModal();
    });

    let creating = false; // prevent duplicate POSTs
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (creating) return;
      creating = true;
      modalCreateBtn?.setAttribute("disabled","");

      const title = (titleInput?.value || "").trim();
      if (!title) {
        alert("Please enter a title.");
        creating = false;
        modalCreateBtn?.removeAttribute("disabled");
        return;
      }
      const cover = form.querySelector('input[name="cover"]:checked')?.value || "cover-knit";
      const paper = form.querySelector('input[name="paper"]:checked')?.value || "lined";
      try {
        const created = await api(`/notes`, {
          method: "POST",
          body: JSON.stringify({ title, cover, paper }),
        });
        closeCreateModal();
        location.href = `notebook.html?id=${encodeURIComponent(created._id)}`;
      } catch (err) {
        alert("Create failed: " + err.message);
      } finally {
        creating = false;
        modalCreateBtn?.removeAttribute("disabled");
      }
    });

    searchInput?.addEventListener("input", renderAll);
    if (clearRecentBtn) {
      clearRecentBtn.disabled = true;
      clearRecentBtn.title = "Recent is based on server timestamps";
    }

    // initial load
    renderAll();
  }

  /* ============================================================
     NOTEBOOK (notebook.html)
  ============================================================ */
  function initNotebook(){
    const editor = byId("editor");
    if (!editor) return;              
    if (!enforceAuth()) return;

    // Prevent double wiring
    if (window.__NOTEBOOK_WIRED__) return;
    window.__NOTEBOOK_WIRED__ = true;

    const titleInput = byId("titleInput");
    const params     = new URLSearchParams(location.search);
    const id         = params.get("id");
    if (!id) { location.href = "index.html"; return; }

    // Helpers to prevent reloading
    document.addEventListener(
      "submit",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.warn("[noteapp] prevented an unintended form submit on notebook page");
      },
      true
    );

    // -------- state --------
    let initialLoaded   = false;      
    let saveTimer       = null;
    let savingInFlight  = false;
    let pendingSave     = false;
    let lastSnapshotKey = null;       

    // Lock editor until initial load is done to avoid race/clobbering
    const lockEditor   = () => editor.setAttribute("contenteditable", "false");
    const unlockEditor = () => editor.setAttribute("contenteditable", "true");
    lockEditor();

    const snapshotKey = () =>
      ((titleInput?.value || "Untitled").trim() + "\n" + (editor.innerHTML || ""));

    function queueSave(){
      if (!initialLoaded) return;              
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(saveNow, 800);    // debounce
    }

    async function saveNow(){
      if (!initialLoaded) return;

      // No-op if nothing changed since the last good apply/save
      const key = snapshotKey();
      if (lastSnapshotKey !== null && key === lastSnapshotKey) return;

      if (savingInFlight) { pendingSave = true; return; }
      savingInFlight = true;

      try {
        const payload = {
          title:   (titleInput?.value || "").trim() || "Untitled",
          content: editor?.innerHTML || "",
        };
        await api(`/notes/${encodeURIComponent(id)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        lastSnapshotKey = snapshotKey();      // update snapshot only on success
      } catch (err) {
        console.error("Save failed:", err);
        
      } finally {
        savingInFlight = false;
        if (pendingSave) { pendingSave = false; queueSave(); }
      }
    }

    // Mark changes
    const markDirty = () => queueSave();
    editor.addEventListener("input", markDirty);
    titleInput?.addEventListener("input", markDirty);

    // Basic toolbar 
    const boldBtn        = byId("ToolBold");
    const italicBtn      = byId("ToolItalic");
    const undoBtn        = byId("ToolUndo");
    const redoBtn        = byId("ToolRedo");
    const fontSizeSel    = byId("ToolFontSize");
    const fontFamilySel  = byId("ToolFontFamily");
    const colorInput     = byId("ToolColor");
    const highlightInput = byId("ToolHighlight");
    const colorClearBtn  = byId("ToolColorClear");

    function applyExecColor(cmd, value){
      try { document.execCommand("styleWithCSS", false, true); } catch {}
      if (cmd === "foreColor") {
        document.execCommand("foreColor", false, value);
      } else {
        const ok = document.execCommand("hiliteColor", false, value);
        if (!ok) document.execCommand("backColor", false, value);
      }
    }

    boldBtn?.addEventListener("click", () => { editor.focus(); document.execCommand("bold");      markDirty(); });
    italicBtn?.addEventListener("click", () => { editor.focus(); document.execCommand("italic");  markDirty(); });
    undoBtn?.addEventListener("click", () => { editor.focus(); document.execCommand("undo");      markDirty(); });
    redoBtn?.addEventListener("click", () => { editor.focus(); document.execCommand("redo");      markDirty(); });

    colorInput?.addEventListener("input", () => { editor.focus(); applyExecColor("foreColor", colorInput.value); markDirty(); });
    highlightInput?.addEventListener("input", () => { editor.focus(); applyExecColor("hiliteColor", highlightInput.value); markDirty(); });
    colorClearBtn?.addEventListener("click", () => { editor.focus(); document.execCommand("removeFormat"); markDirty(); });

    fontSizeSel?.addEventListener("change", () => {
      editor.focus();
      const px = fontSizeSel.value;
      document.execCommand("fontSize", false, "7");
      editor.querySelectorAll('font[size="7"]').forEach(f => {
        const span = document.createElement("span");
        span.style.fontSize   = px + "px";
        span.style.lineHeight = "var(--rule)";
        span.innerHTML = f.innerHTML;
        f.replaceWith(span);
      });
      markDirty();
    });

    const FONT_MAP = {
      inter: { primary: "Inter", family: "'Inter', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
      georgia: { primary: "Georgia", family: "Georgia, 'Times New Roman', serif" },
      merriweather: { primary: "Merriweather", family: "'Merriweather', Georgia, 'Times New Roman', serif" },
      nunito: { primary: "Nunito", family: "'Nunito', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
      kalam: { primary: "Kalam", family: "'Kalam', 'Comic Sans MS', cursive, sans-serif" },
      spaceMono: { primary: "Space Mono", family: "'Space Mono', 'Courier New', Courier, monospace" },
      courier: { primary: "Courier New", family: "'Courier New', Courier, monospace" },
    };
    fontFamilySel?.addEventListener("change", () => {
      editor.focus();
      const key = fontFamilySel.value;
      const cfg = FONT_MAP[key] || FONT_MAP.inter;
      document.execCommand("fontName", false, cfg.primary);
      editor.querySelectorAll('font[face]').forEach(f => {
        const span = document.createElement("span");
        span.style.fontFamily = cfg.family;
        span.style.lineHeight = "var(--rule)";
        span.innerHTML = f.innerHTML;
        f.replaceWith(span);
      });
      markDirty();
    });

    // -------------- initial load --------------
    (async function loadOnce(){
      try {
        const nb = await api(`/notes/${id}`);

        // Apply server state ONCE before enabling typing
        const title = nb?.title || "";
        if (titleInput) titleInput.value = title;
        editor.innerHTML = nb?.content || "";
        const paper = nb?.paper || "lined";
        editor.classList.remove("ruled","paper-lined","paper-graph","paper-dot");
        editor.classList.add(`paper-${paper}`);

        // Set the baseline snapshot 
        lastSnapshotKey = snapshotKey();
      } catch (err) {
        alert("Notebook not found (or deleted).");
        location.href = "index.html";
        return;
      } finally {
        initialLoaded = true;
        unlockEditor();               
      }
    })();

    // Save on tab close/background if something changed
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveNow();
    });
    window.addEventListener("beforeunload", () => { saveNow(); });
  }

  /* ============================================================
     TRASH PAGE (trash.html)
  ============================================================ */
  function initTrashPage(){
    const trashGrid = byId("trashGrid");
    if (!trashGrid) return;                 // not on trash page
    if (!enforceAuth()) return;

    if (window.__TRASH_WIRED__) return;
    window.__TRASH_WIRED__ = true;

    const emptyBtn  = byId("emptyTrashBtn");
    const emptyMsg  = byId("emptyMsg");

    async function renderTrashPage(){
      trashGrid.innerHTML = "";
      try {
        const all = await api(`/notes?includeDeleted=true`);
        const trashed = all.filter(n => n.deletedAt);
        if (!trashed.length) {
          if (emptyMsg) emptyMsg.style.display = "block";
          if (emptyBtn) emptyBtn.disabled = true;
          return;
        }
        if (emptyMsg) emptyMsg.style.display = "none";
        if (emptyBtn) emptyBtn.disabled = false;

        trashed.forEach(nb => {
          const card = document.createElement("div");
          card.className = "card notebook trash";
          card.innerHTML = `
            <div class="nb-cover ${nb.cover || "cover-knit"}"></div>
            <div class="nb-label">${escapeHTML(nb.title || "Untitled")}</div>
            <div class="trash-actions">
              <button type="button" class="btn">Restore</button>
              <button type="button" class="btn danger">Delete forever</button>
            </div>
          `;
          const [restoreBtn, delForeverBtn] = card.querySelectorAll(".trash-actions .btn");
          restoreBtn.addEventListener("click", async () => {
            try {
              await api(`/notes/${nb._id}`, { method: "PUT", body: JSON.stringify({ deletedAt: null }) });
              await renderTrashPage();
            } catch (err) { alert("Restore failed: " + err.message); }
          });
          delForeverBtn.addEventListener("click", async () => {
            if (!confirm(`Permanently delete "${nb.title}"? This cannot be undone.`)) return;
            try {
              await api(`/notes/${nb._id}?hard=true`, { method: "DELETE" });
              await renderTrashPage();
            } catch (err) { alert("Delete failed: " + err.message); }
          });
          trashGrid.appendChild(card);
        });
      } catch (err) {
        console.error(err);
        alert("Failed to load Trash: " + err.message);
      }
    }

    emptyBtn?.addEventListener("click", async () => {
      try {
        const all = await api(`/notes?includeDeleted=true`);
        const trashed = all.filter(n => n.deletedAt);
        if (!trashed.length) return;
        if (!confirm("Empty Trash? This cannot be undone.")) return;
        await Promise.all(trashed.map(n => api(`/notes/${n._id}?hard=true`, { method: "DELETE" })));
        await renderTrashPage();
      } catch (err) { alert("Empty Trash failed: " + err.message); }
    });

    renderTrashPage();
  }

  /* ============================================================
     Boot
  ============================================================ */
  // Breadcrumb logs to spot unexpected navigations
  window.addEventListener("beforeunload", () => console.log("[noteapp] beforeunload (leaving page)"));
  window.addEventListener("pageshow", (e) => console.log("[noteapp] pageshow (persisted:", e.persisted, ")"));

  document.addEventListener("DOMContentLoaded", () => {
    // Don’t enforce auth globally here—each page section handles it
    initHome();
    initNotebook();
    initTrashPage();
  });
})();
