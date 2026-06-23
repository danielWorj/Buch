/* ============================================================================
   api.js — Couche d'accès au backend Flask + utilitaires partagés
   Utilisé par accueil.html, groupes.html et recherche.html.
   ========================================================================== */

/* Base de l'API.
   - Servi par Flask (http://localhost:5000/static/...) -> même origine, préfixe vide.
   - Ouvert en fichier local (file://) -> on retombe sur le serveur de dev. */
const API_BASE =
  (location.protocol === 'http:' || location.protocol === 'https:')
    ? ''
    : 'http://localhost:5000';

/* ---------------------------------------------------------------------------
   Requête JSON générique. Lève une Error portant le message d'erreur du backend.
   --------------------------------------------------------------------------- */
async function apiRequest(path, { method = 'GET', body, isForm = false } = {}) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    if (isForm) {
      opts.body = body; // FormData : le navigateur pose le bon Content-Type
    } else {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }

  let res;
  try {
    res = await fetch(API_BASE + path, opts);
  } catch (e) {
    throw new Error("Impossible de joindre le serveur. L'API est-elle démarrée ?");
  }

  const ct = res.headers.get('content-type') || '';
  let data = null;
  if (ct.includes('application/json')) {
    data = await res.json().catch(() => null);
  }

  if (!res.ok) {
    const msg = (data && (data.erreur || data.error)) || `Erreur ${res.status}.`;
    throw new Error(msg);
  }
  return data;
}

/* ---------------------------------------------------------------------------
   API métier — un objet par ressource du backend.
   --------------------------------------------------------------------------- */
const StudyAPI = {
  health: () => apiRequest('/api/health'),

  groupes: {
    list:   () => apiRequest('/api/groupes'),
    create: (nom, description) =>
      apiRequest('/api/groupes', { method: 'POST', body: { nom, description } }),
    rename: (id, nom, description) =>
      apiRequest('/api/groupes/' + encodeURIComponent(id),
        { method: 'PATCH', body: { nom, description } }),
    remove: (id) =>
      apiRequest('/api/groupes/' + encodeURIComponent(id), { method: 'DELETE' }),
  },

  documents: {
    list: (groupeId) =>
      apiRequest('/api/documents?groupe_id=' + encodeURIComponent(groupeId)),
    get: (id) => apiRequest('/api/documents/' + encodeURIComponent(id)),
    remove: (id) =>
      apiRequest('/api/documents/' + encodeURIComponent(id), { method: 'DELETE' }),
    /* fichiers : FileList ou tableau de File */
    upload: (groupeId, fichiers) => {
      const fd = new FormData();
      fd.append('groupe_id', groupeId);
      Array.from(fichiers).forEach((f) => fd.append('fichiers', f));
      return apiRequest('/api/documents/upload', { method: 'POST', body: fd, isForm: true });
    },
  },

  chat: {
    ask: (message, groupeId) =>
      apiRequest('/api/chat', { method: 'POST', body: { message, groupe_id: groupeId } }),
  },

  resume: {
    generate: (documentId) =>
      apiRequest('/api/resume', { method: 'POST', body: { document_id: documentId } }),
    /* Récupère le PDF en blob pour déclencher un téléchargement. */
    downloadPdf: async (documentId, nomFichier) => {
      const res = await fetch(API_BASE + '/api/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: documentId, format: 'pdf' }),
      });
      if (!res.ok) {
        let msg = 'Échec de la génération du PDF.';
        try { const j = await res.json(); msg = j.erreur || msg; } catch (_) {}
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const base = (nomFichier || 'document').replace(/\.[^.]+$/, '');
      a.download = `resume_${base}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    },
  },

  quiz: {
    generate: (groupeId, { difficulte = 'moyen', nbQcm = 5, nbOuvertes = 2 } = {}) =>
      apiRequest('/api/quiz', {
        method: 'POST',
        body: { groupe_id: groupeId, difficulte, nb_qcm: nbQcm, nb_ouvertes: nbOuvertes },
      }),
  },

  historique: {
    get: (groupeId) => {
      const q = groupeId ? '?groupe_id=' + encodeURIComponent(groupeId) : '';
      return apiRequest('/api/historique' + q);
    },
  },
};

/* ===========================================================================
   GROUPE ACTIF — partagé entre les pages via localStorage + paramètre d'URL.
   =========================================================================== */
const ACTIVE_KEY = 'studyrag.activeGroup';

function setActiveGroup(id, nom) {
  try { localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id, nom })); } catch (_) {}
}
function getActiveGroup() {
  try { return JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null'); } catch (_) { return null; }
}
function clearActiveGroupIf(id) {
  const a = getActiveGroup();
  if (a && a.id === id) { try { localStorage.removeItem(ACTIVE_KEY); } catch (_) {} }
}
/* Ouvre l'espace de travail d'un groupe (page recherche). */
function openGroupWorkspace(id, nom) {
  setActiveGroup(id, nom);
  location.href = 'recherche.html?groupe=' + encodeURIComponent(id);
}

/* ===========================================================================
   UTILITAIRES D'AFFICHAGE
   =========================================================================== */
function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* Couleur stable dérivée d'un identifiant (les groupes n'ont pas de couleur en base). */
const GROUP_PALETTE = [
  '#3B82F6', '#34D399', '#A78BFA', '#F87171', '#FB923C',
  '#FBBF24', '#2563EB', '#14B8A6', '#EC4899', '#8B5CF6',
];
function colorForId(id) {
  const s = String(id || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return GROUP_PALETTE[h % GROUP_PALETTE.length];
}
/* Teinte claire (fond d'icône) à partir d'une couleur hex. */
function tint(hex) { return hex + '22'; }

/* Icône + classe selon le format de fichier. */
function iconForFormat(fmt) {
  const f = String(fmt || '').toLowerCase();
  const map = {
    pdf:  { cls: 'pdf',  fa: 'fa-regular fa-file-pdf' },
    docx: { cls: 'docx', fa: 'fa-regular fa-file-word' },
    pptx: { cls: 'pptx', fa: 'fa-regular fa-file-powerpoint' },
    txt:  { cls: 'txt',  fa: 'fa-regular fa-file-lines' },
  };
  return map[f] || { cls: 'txt', fa: 'fa-regular fa-file-lines' };
}

/* Libellé + classe du statut d'ingestion. */
function statusInfo(statut) {
  const map = {
    termine:    { label: 'Indexé',     cls: 'termine' },
    en_cours:   { label: 'En cours',   cls: 'en_cours' },
    en_attente: { label: 'En attente', cls: 'en_attente' },
    erreur:     { label: 'Erreur',     cls: 'erreur' },
  };
  return map[statut] || { label: statut || '—', cls: 'en_attente' };
}

/* Date SQLite ('YYYY-MM-DD HH:MM:SS' en UTC) -> texte relatif lisible. */
function formatDate(sqlDate) {
  if (!sqlDate) return '';
  const iso = String(sqlDate).replace(' ', 'T') + 'Z';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(sqlDate);

  const now = new Date();
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const sameDay = d.toDateString() === now.toDateString();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  const isYest = d.toDateString() === yest.toDateString();

  if (sameDay) return `Aujourd'hui à ${heure}`;
  if (isYest)  return `Hier à ${heure}`;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ` à ${heure}`;
}

/* Rendu léger : **gras**, `code`, sauts de ligne -> paragraphes. (entrée déjà échappée) */
function renderMarkdownLite(text) {
  let s = escapeHtml(text);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  const blocks = s.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => '<p>' + b.replace(/\n/g, '<br>') + '</p>').join('');
}

/* Puce source -> chip. Accepte soit un objet {nom_fichier,page}, soit une chaîne "fichier, p.X". */
function sourceChip(src) {
  let nom, page, fmt;
  if (typeof src === 'string') {
    const m = src.match(/^(.*?)(?:,\s*p\.?\s*(\d+|\?))?$/i);
    nom = (m && m[1] ? m[1] : src).trim();
    page = m && m[2] ? m[2] : null;
  } else if (src && typeof src === 'object') {
    nom = src.nom_fichier || 'document';
    page = src.page;
  } else {
    return '';
  }
  fmt = (nom.split('.').pop() || '').toLowerCase();
  const fa = iconForFormat(fmt).fa;
  const pageTxt = (page !== null && page !== undefined && page !== '?' && page !== '') ? ` · p.${escapeHtml(page)}` : '';
  return `<span class="source-chip"><i class="${fa}"></i> ${escapeHtml(nom)}${pageTxt}</span>`;
}

/* ===========================================================================
   TOASTS (notifications)
   =========================================================================== */
function toast(message, type = 'info', timeout = 4000) {
  let stack = document.getElementById('toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toast-stack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  const icon = type === 'success' ? 'fa-circle-check'
            : type === 'error'   ? 'fa-circle-exclamation'
            : 'fa-circle-info';
  el.innerHTML = `<i class="fa-solid ${icon}"></i><div>${escapeHtml(message)}</div>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity 0.25s, transform 0.25s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 260);
  }, timeout);
}
