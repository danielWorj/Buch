/* ============================================================================
   sidebar.js — Barre latérale partagée (injectée dans #sidebar-root)
   - Logo StudyRAG
   - Navigation : Accueil / Mes groupes
   - Groupes récents (chargés depuis l'API)
   - Pied : indicateur d'état de l'API
   - PAS de carte étudiant (retirée à la demande)
   - Gère aussi la barre mobile + le tiroir coulissant
   ========================================================================== */
(function () {
  const root = document.getElementById('sidebar-root');
  if (!root) return;

  // Page courante : <body data-page="home|groups|search">
  const page = document.body.dataset.page || '';

  const isActive = (p) => (p === page ? ' active' : '');

  root.innerHTML = `
    <aside class="sidebar" id="app-sidebar">
      <div class="sidebar-logo">
        <div class="sidebar-logo-icon"><i class="fa-solid fa-layer-group"></i></div>
        <span>Buch</span>
      </div>

      <div class="sb-section">
        <div class="sb-label">Navigation</div>
        <a class="sb-item${isActive('home')}" href="accueil.html">
          <i class="fa-solid fa-house"></i> Accueil
        </a>
        <a class="sb-item${isActive('groups')}" href="groupes.html">
          <i class="fa-solid fa-folder-open"></i> Mes groupes
        </a>
      </div>

      <div class="sb-section" style="flex:1">
        <div class="sb-label sb-label-row">
          Groupes récents
          <a class="sb-label-action" href="groupes.html">+ Nouveau</a>
        </div>
        <div id="sb-groups">
          <div class="sb-empty">Chargement…</div>
        </div>
      </div>

      <div class="sb-footer">
        <div class="api-status" id="api-status">
          <span class="dot"></span><span id="api-status-text">Vérification…</span>
        </div>
      </div>
    </aside>
  `;

  // ── Barre mobile + tiroir ────────────────────────────────────────────────
  const topbar = document.createElement('div');
  topbar.className = 'mobile-topbar';
  const titles = { home: 'Accueil', groups: 'Mes groupes', search: 'Assistant' };
  topbar.innerHTML = `
    <button class="hamburger" id="sb-hamburger" aria-label="Ouvrir le menu">
      <i class="fa-solid fa-bars"></i>
    </button>
    <div class="mt-title">${titles[page] || 'StudyRAG'}</div>
  `;
  document.body.insertBefore(topbar, document.body.firstChild);

  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.id = 'sb-scrim';
  document.body.appendChild(scrim);

  const sidebarEl = document.getElementById('app-sidebar');
  const openDrawer = () => { sidebarEl.classList.add('open'); scrim.classList.add('open'); };
  const closeDrawer = () => { sidebarEl.classList.remove('open'); scrim.classList.remove('open'); };
  document.getElementById('sb-hamburger').addEventListener('click', openDrawer);
  scrim.addEventListener('click', closeDrawer);

  // ── Groupes récents ──────────────────────────────────────────────────────
  async function loadRecentGroups() {
    const box = document.getElementById('sb-groups');
    try {
      const groupes = await StudyAPI.groupes.list();
      if (!groupes.length) {
        box.innerHTML = `<div class="sb-empty">Aucun groupe pour l'instant</div>`;
        return;
      }
      const active = getActiveGroup();
      box.innerHTML = groupes.slice(0, 6).map((g) => {
        const on = active && active.id === g.id ? ' active' : '';
        const color = colorForId(g.id);
        return `
          <a class="sb-item${on}" href="recherche.html?groupe=${encodeURIComponent(g.id)}"
             title="${escapeHtml(g.nom)}">
            <i class="fa-solid fa-book" style="color:${on ? '#fff' : color}"></i>
            <span class="sb-item-label">${escapeHtml(g.nom)}</span>
          </a>`;
      }).join('');
    } catch (e) {
      box.innerHTML = `<div class="sb-empty">Indisponible</div>`;
    }
  }

  // ── État de l'API ────────────────────────────────────────────────────────
  async function checkHealth() {
    const wrap = document.getElementById('api-status');
    const txt = document.getElementById('api-status-text');
    try {
      await StudyAPI.health();
      wrap.classList.add('online'); wrap.classList.remove('offline');
      txt.textContent = 'API connectée';
    } catch (e) {
      wrap.classList.add('offline'); wrap.classList.remove('online');
      txt.textContent = 'API hors ligne';
    }
  }

  loadRecentGroups();
  checkHealth();

  // Permet aux pages de rafraîchir la liste après création/suppression d'un groupe.
  window.refreshSidebarGroups = loadRecentGroups;
})();
