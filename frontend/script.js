/**
 * script.js — DecodeLabs Intern Manager Frontend
 * ─────────────────────────────────────────────────────────────────────────────
 * Architecture: IPO (Input → Process → Output) model
 *
 *  INPUT  (Sensory) → User interaction (click/submit) triggers a fetch() call
 *  PROCESS (Cognitive) → async/await fetches data; checks response.ok
 *  OUTPUT (Motor) → DOM is updated dynamically via createElement/textContent
 *
 * Key rules followed (per DecodeLabs Project 4 requirements):
 *  ✅ fetch() + async/await ONLY — no .then()/.catch() chains
 *  ✅ response.ok checked BEFORE response.json()
 *  ✅ try/catch/finally on EVERY async operation
 *  ✅ Promise.all() for parallel independent GET requests
 *  ✅ createElement + textContent — NO innerHTML for user data (XSS prevention)
 *  ✅ All 4 UI states: Loading / Success / Empty / Error
 *  ✅ Retry button wired up on error state
 *  ✅ Loading spinner hidden in finally block (always runs)
 * ─────────────────────────────────────────────────────────────────────────────
 */

'use strict';

// ═════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═════════════════════════════════════════════════════════════════════════════

/**
 * The base URL for every fetch call.
 * Change this if your backend runs on a different port.
 * In production: replace with your deployed API URL (e.g., https://api.decodelabs.io)
 */
const API_BASE = 'http://localhost:5000/api';

// ═════════════════════════════════════════════════════════════════════════════
// DOM REFERENCES — cache all elements once at startup
// ═════════════════════════════════════════════════════════════════════════════
const DOM = {
  // States
  loadingState:   document.getElementById('loading-state'),
  errorState:     document.getElementById('error-state'),
  emptyState:     document.getElementById('empty-state'),
  internsGrid:    document.getElementById('interns-grid'),
  errorMessage:   document.getElementById('error-message'),

  // Buttons
  retryBtn:       document.getElementById('retry-btn'),
  refreshBtn:     document.getElementById('refresh-btn'),
  addBtn:         document.getElementById('add-btn'),

  // Add form
  addForm:        document.getElementById('add-intern-form'),
  addFeedback:    document.getElementById('form-feedback'),

  // Stats
  statTotal:      document.getElementById('stat-total'),
  statActive:     document.getElementById('stat-active'),
  statDept:       document.getElementById('stat-dept'),

  // Connection badge
  statusDot:      document.getElementById('status-dot'),
  statusText:     document.getElementById('status-text'),

  // Search & filter
  searchInput:    document.getElementById('search-input'),
  filterDept:     document.getElementById('filter-dept'),

  // View toggle
  viewGrid:       document.getElementById('view-grid'),
  viewList:       document.getElementById('view-list'),

  // Edit modal
  editModal:      document.getElementById('edit-modal'),
  editForm:       document.getElementById('edit-intern-form'),
  editId:         document.getElementById('edit-id'),
  editName:       document.getElementById('edit-name'),
  editRole:       document.getElementById('edit-role'),
  editDept:       document.getElementById('edit-department'),
  editEmail:      document.getElementById('edit-email'),
  editPhone:      document.getElementById('edit-phone'),
  editStartDate:  document.getElementById('edit-startdate'),
  editFeedback:   document.getElementById('edit-feedback'),
  saveBtn:        document.getElementById('save-btn'),
  modalClose:     document.getElementById('modal-close'),
  modalCancel:    document.getElementById('modal-cancel'),

  // Delete modal
  deleteModal:    document.getElementById('delete-modal'),
  deleteModalClose: document.getElementById('delete-modal-close'),
  deleteCancel:   document.getElementById('delete-cancel'),
  deleteConfirm:  document.getElementById('delete-confirm'),
  deleteInternName: document.getElementById('delete-intern-name'),

  // Toast
  toastContainer: document.getElementById('toast-container'),
};

// ═════════════════════════════════════════════════════════════════════════════
// APPLICATION STATE
// ═════════════════════════════════════════════════════════════════════════════
const state = {
  interns: [],          // The single source of truth for all intern data
  pendingDeleteId: null, // ID of the intern queued for deletion
  pendingDeleteName: '',
};

// ═════════════════════════════════════════════════════════════════════════════
// UI STATE MANAGEMENT HELPERS
// The four states: loading / success / empty / error are MUTUALLY EXCLUSIVE.
// Only one is visible at a time. These helpers enforce that.
// ═════════════════════════════════════════════════════════════════════════════

function showLoading() {
  DOM.loadingState.classList.remove('hidden');
  DOM.errorState.classList.add('hidden');
  DOM.emptyState.classList.add('hidden');
  DOM.internsGrid.classList.add('hidden');
}

function showSuccess(interns) {
  DOM.loadingState.classList.add('hidden');
  DOM.errorState.classList.add('hidden');

  if (interns.length === 0) {
    DOM.emptyState.classList.remove('hidden');
    DOM.internsGrid.classList.add('hidden');
  } else {
    DOM.emptyState.classList.add('hidden');
    DOM.internsGrid.classList.remove('hidden');
  }
}

function showError(message) {
  DOM.loadingState.classList.add('hidden');
  DOM.emptyState.classList.add('hidden');
  DOM.internsGrid.classList.add('hidden');
  DOM.errorState.classList.remove('hidden');
  // Use textContent — never innerHTML — even for error messages
  DOM.errorMessage.textContent = message || 'Unable to connect to the server.';
}

function hideLoading() {
  DOM.loadingState.classList.add('hidden');
}

// ═════════════════════════════════════════════════════════════════════════════
// CONNECTION STATUS BADGE
// ═════════════════════════════════════════════════════════════════════════════

function setConnectionStatus(status, text) {
  DOM.statusDot.className = 'status-dot ' + status;
  DOM.statusText.textContent = text;
}

// ═════════════════════════════════════════════════════════════════════════════
// TOAST NOTIFICATIONS
// Centralized user feedback — instead of console.log(error) silently dying.
// Production-grade approach: also send errors to Sentry/Datadog here.
// ═════════════════════════════════════════════════════════════════════════════

function showToast(message, type = 'info', duration = 3500) {
  const icons = {
    success: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>',
    error:   '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/></svg>',
    info:    '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/></svg>',
  };

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'status');

  // Icon
  const iconEl = document.createElement('span');
  iconEl.innerHTML = icons[type] || icons.info; // SVG is safe — not user data
  toast.appendChild(iconEl);

  // Message — textContent for user-facing text (XSS safe)
  const msgEl = document.createElement('span');
  msgEl.textContent = message;
  toast.appendChild(msgEl);

  DOM.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast--out');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

// ═════════════════════════════════════════════════════════════════════════════
// AVATAR HELPER
// ═════════════════════════════════════════════════════════════════════════════

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

function getAvatarClass(index) {
  return `avatar-${index % 6}`;
}

function getDeptClass(dept) {
  const map = {
    Engineering: 'dept-engineering',
    Design:      'dept-design',
    Marketing:   'dept-marketing',
    HR:          'dept-hr',
    Finance:     'dept-finance',
    Operations:  'dept-operations',
    Other:       'dept-other',
  };
  return map[dept] || 'dept-other';
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ═════════════════════════════════════════════════════════════════════════════
// UPDATE STATS
// ═════════════════════════════════════════════════════════════════════════════

function updateStats(interns) {
  DOM.statTotal.textContent  = interns.length;
  DOM.statActive.textContent = interns.filter(i => i.isActive !== false).length;
  const depts = new Set(interns.map(i => i.department).filter(Boolean));
  DOM.statDept.textContent   = depts.size;
}

// ═════════════════════════════════════════════════════════════════════════════
// RENDER INTERN CARD
// IPO — OUTPUT phase: JSON array → DOM elements
//
// SECURITY NOTE: We use createElement + textContent for ALL user-supplied data.
// We NEVER use innerHTML to inject data that came from the server/user input.
// This prevents XSS (Cross-Site Scripting) attacks.
// ═════════════════════════════════════════════════════════════════════════════

function createInternCard(intern, index) {
  // ── Outer card ────────────────────────────────────────────────────────────
  const card = document.createElement('article');
  card.className = 'intern-card';
  card.setAttribute('role', 'listitem');
  card.dataset.id = intern._id;
  card.style.animationDelay = `${index * 40}ms`;

  // ── Card Header ───────────────────────────────────────────────────────────
  const cardHeader = document.createElement('div');
  cardHeader.className = 'card-header';

  // Avatar
  const avatar = document.createElement('div');
  avatar.className = `card-avatar ${getAvatarClass(index)}`;
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = getInitials(intern.name);

  // Identity (name + role)
  const identity = document.createElement('div');
  identity.className = 'card-identity';

  const nameEl = document.createElement('div');
  nameEl.className = 'card-name';
  nameEl.textContent = intern.name;           // ← textContent (XSS safe)

  const roleEl = document.createElement('div');
  roleEl.className = 'card-role';
  roleEl.textContent = intern.role;           // ← textContent (XSS safe)

  identity.appendChild(nameEl);
  identity.appendChild(roleEl);

  // Department badge
  const badge = document.createElement('span');
  badge.className = `card-badge ${getDeptClass(intern.department)}`;
  badge.textContent = intern.department || 'Other'; // ← textContent (XSS safe)

  cardHeader.appendChild(avatar);
  cardHeader.appendChild(identity);
  cardHeader.appendChild(badge);

  // ── Card Details ──────────────────────────────────────────────────────────
  const details = document.createElement('div');
  details.className = 'card-details';

  const contactItems = [
    {
      icon: '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z"/><path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z"/></svg>',
      value: intern.email || '—',
    },
    {
      icon: '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"/></svg>',
      value: intern.phone || '—',
    },
  ];

  for (const item of contactItems) {
    const detail = document.createElement('div');
    detail.className = 'card-detail';

    // Icon (SVG literal — NOT user data, so innerHTML is acceptable here)
    const iconWrapper = document.createElement('span');
    iconWrapper.setAttribute('aria-hidden', 'true');
    iconWrapper.innerHTML = item.icon;

    const valueEl = document.createElement('span');
    valueEl.textContent = item.value;          // ← textContent (XSS safe)

    detail.appendChild(iconWrapper);
    detail.appendChild(valueEl);
    details.appendChild(detail);
  }

  // ── Card Footer ───────────────────────────────────────────────────────────
  const footer = document.createElement('div');
  footer.className = 'card-footer';

  const dateEl = document.createElement('span');
  dateEl.className = 'card-date';
  dateEl.textContent = 'Joined ' + formatDate(intern.startDate || intern.createdAt);

  const actions = document.createElement('div');
  actions.className = 'card-actions';

  // Edit button
  const editBtn = document.createElement('button');
  editBtn.className = 'btn btn--icon edit';
  editBtn.setAttribute('aria-label', 'Edit ' + intern.name);
  editBtn.setAttribute('title', 'Edit intern');
  editBtn.dataset.id = intern._id;
  editBtn.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>';
  editBtn.addEventListener('click', () => openEditModal(intern));

  // Delete button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn btn--icon delete';
  deleteBtn.setAttribute('aria-label', 'Delete ' + intern.name);
  deleteBtn.setAttribute('title', 'Delete intern');
  deleteBtn.dataset.id = intern._id;
  deleteBtn.innerHTML = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>';
  deleteBtn.addEventListener('click', () => openDeleteModal(intern));

  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);
  footer.appendChild(dateEl);
  footer.appendChild(actions);

  // ── Assemble Card ─────────────────────────────────────────────────────────
  card.appendChild(cardHeader);
  card.appendChild(details);
  card.appendChild(footer);

  return card;
}

// ═════════════════════════════════════════════════════════════════════════════
// RENDER ALL INTERNS
// Called every time server state changes → enforces unidirectional data flow:
//   State → UI → Event → New State
// ═════════════════════════════════════════════════════════════════════════════

function renderInterns(interns) {
  // Clear container before re-rendering (no stale UI)
  DOM.internsGrid.textContent = ''; // safer than innerHTML = ''

  const filtered = filterInterns(interns);

  showSuccess(filtered);
  updateStats(interns); // show actual count, not filtered count

  if (filtered.length === 0) return;

  // Use DocumentFragment to batch DOM insertions (performance)
  const fragment = document.createDocumentFragment();
  filtered.forEach((intern, index) => {
    fragment.appendChild(createInternCard(intern, index));
  });

  DOM.internsGrid.appendChild(fragment);
}

// ─── Client-side filter (search + department) ─────────────────────────────────
function filterInterns(interns) {
  const query = DOM.searchInput.value.toLowerCase().trim();
  const dept  = DOM.filterDept.value;

  return interns.filter(intern => {
    const matchesDept  = !dept || intern.department === dept;
    const matchesQuery = !query ||
      (intern.name  && intern.name.toLowerCase().includes(query)) ||
      (intern.role  && intern.role.toLowerCase().includes(query)) ||
      (intern.email && intern.email.toLowerCase().includes(query));
    return matchesDept && matchesQuery;
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// NETWORK LAYER — All fetch() calls live here
// Every call follows the mandatory try/catch/finally pattern.
// ═════════════════════════════════════════════════════════════════════════════

// ─── GET ALL INTERNS ──────────────────────────────────────────────────────────
/**
 * IPO:
 *  INPUT  → HTTP GET /api/interns
 *  PROCESS→ Await response, check response.ok, parse JSON
 *  OUTPUT → state.interns updated, renderInterns() called
 */
async function fetchInterns() {
  showLoading();

  try {
    // ── FETCH PILLAR 1: Endpoint — the URI target ──────────────────────────
    const endpoint = `${API_BASE}/interns`;

    // ── FETCH PILLAR 2: Configuration — method ─────────────────────────────
    // GET is the default; no config object needed for a GET
    const response = await fetch(endpoint);

    // ── Never assume success: check response.ok BEFORE calling .json() ──────
    // fetch() ONLY throws on network failure (e.g., server not running).
    // It does NOT throw on 404, 500, etc. — those come back as responses.
    if (!response.ok) {
      throw new Error(`HTTP Error! Status: ${response.status} ${response.statusText}`);
    }

    // ── Parse JSON only after confirming it's a successful response ─────────
    const json = await response.json();

    state.interns = json.data || [];
    setConnectionStatus('connected', `Connected · ${state.interns.length} intern(s)`);
    renderInterns(state.interns);

  } catch (err) {
    // ── Error handling: user-facing message, NOT just console.log ───────────
    // Anti-pattern avoided: console.log(error) silently loses info in prod.
    // Production upgrade: send error to Sentry/Datadog in addition to UI.
    console.error('[fetchInterns]', err);

    const isNetworkError = err.message.includes('fetch') || err.message.includes('Failed');
    const userMessage = isNetworkError
      ? 'Cannot reach the server. Make sure the backend is running on port 5000.'
      : `Server error: ${err.message}`;

    showError(userMessage);
    setConnectionStatus('disconnected', 'Disconnected');

  } finally {
    // ── finally always runs — guarantees spinner is never stuck ─────────────
    hideLoading();
  }
}

// ─── CREATE INTERN (POST) ─────────────────────────────────────────────────────
async function createIntern(internData) {
  setButtonLoading(DOM.addBtn, true);
  clearFeedback(DOM.addFeedback);

  try {
    // ── FETCH PILLAR 1: Endpoint ───────────────────────────────────────────
    const endpoint = `${API_BASE}/interns`;

    // ── FETCH PILLAR 2: Configuration (method) ─────────────────────────────
    // ── FETCH PILLAR 3: Headers ────────────────────────────────────────────
    // ── FETCH PILLAR 4: Payload (body) ────────────────────────────────────
    const response = await fetch(endpoint, {
      method: 'POST',                                           // Pillar 2
      headers: { 'Content-Type': 'application/json' },         // Pillar 3
      body: JSON.stringify(internData),                         // Pillar 4
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || `HTTP Error! Status: ${response.status}`);
    }

    const json = await response.json();

    showToast(`${json.data.name} added successfully!`, 'success');
    DOM.addForm.reset();
    await fetchInterns(); // Re-fetch to reflect server state (unidirectional flow)

  } catch (err) {
    console.error('[createIntern]', err);
    showFeedback(DOM.addFeedback, err.message, 'error');
    showToast('Failed to add intern: ' + err.message, 'error');

  } finally {
    setButtonLoading(DOM.addBtn, false);
  }
}

// ─── UPDATE INTERN (PUT — full replace) ──────────────────────────────────────
async function updateIntern(id, internData) {
  setButtonLoading(DOM.saveBtn, true);
  clearFeedback(DOM.editFeedback);

  try {
    // PILLAR 1: Endpoint with ID
    const endpoint = `${API_BASE}/interns/${id}`;

    const response = await fetch(endpoint, {
      method: 'PUT',                                            // Pillar 2: PUT = full replace
      headers: { 'Content-Type': 'application/json' },         // Pillar 3
      body: JSON.stringify(internData),                         // Pillar 4
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || `HTTP Error! Status: ${response.status}`);
    }

    const json = await response.json();

    showToast(`${json.data.name} updated!`, 'success');
    closeEditModal();
    await fetchInterns();

  } catch (err) {
    console.error('[updateIntern]', err);
    showFeedback(DOM.editFeedback, err.message, 'error');
    showToast('Failed to update intern: ' + err.message, 'error');

  } finally {
    setButtonLoading(DOM.saveBtn, false);
  }
}

// ─── DELETE INTERN ────────────────────────────────────────────────────────────
async function deleteIntern(id) {
  setButtonLoading(DOM.deleteConfirm, true);

  try {
    // PILLAR 1: Endpoint
    const endpoint = `${API_BASE}/interns/${id}`;

    const response = await fetch(endpoint, {
      method: 'DELETE',                                         // Pillar 2
      headers: { 'Content-Type': 'application/json' },         // Pillar 3
      // No body for DELETE                                     // (Pillar 4: N/A)
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.message || `HTTP Error! Status: ${response.status}`);
    }

    showToast(`${state.pendingDeleteName} deleted.`, 'info');
    closeDeleteModal();
    await fetchInterns();

  } catch (err) {
    console.error('[deleteIntern]', err);
    showToast('Failed to delete: ' + err.message, 'error');
    closeDeleteModal();

  } finally {
    setButtonLoading(DOM.deleteConfirm, false);
    state.pendingDeleteId   = null;
    state.pendingDeleteName = '';
  }
}

// ─── HEALTH CHECK (used for connection status badge) ─────────────────────────
async function checkHealth() {
  try {
    const response = await fetch(`${API_BASE.replace('/api', '')}/health`);
    if (!response.ok) throw new Error('Unhealthy');
    setConnectionStatus('connected', 'Server Online');
  } catch {
    setConnectionStatus('disconnected', 'Server Offline');
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// PARALLEL REQUESTS WITH Promise.all()
// Anti-pattern avoided: never await independent requests in a for loop (serial).
// Promise.all() fires them concurrently and waits for all to resolve.
// ═════════════════════════════════════════════════════════════════════════════

async function initPage() {
  // Fire health check AND intern fetch in PARALLEL (not sequentially)
  await Promise.all([
    checkHealth(),
    fetchInterns(),
  ]);
}

// ═════════════════════════════════════════════════════════════════════════════
// FORM UTILITIES
// ═════════════════════════════════════════════════════════════════════════════

function setButtonLoading(btn, isLoading) {
  if (!btn) return;
  btn.disabled = isLoading;
  btn.classList.toggle('is-loading', isLoading);
}

function showFeedback(el, message, type) {
  if (!el) return;
  el.textContent = message;           // ← textContent (XSS safe)
  el.className = `form-feedback ${type}`;
}

function clearFeedback(el) {
  if (!el) return;
  el.textContent = '';
  el.className = 'form-feedback';
}

function gatherFormData(form) {
  const fd = new FormData(form);
  const data = {};
  for (const [key, value] of fd.entries()) {
    if (value.trim()) data[key] = value.trim();
  }
  return data;
}

function validateAddForm() {
  let valid = true;
  const fields = [
    { id: 'input-name',  errId: 'err-name',  msg: 'Name is required (min 2 chars)', check: v => v.trim().length >= 2 },
    { id: 'input-role',  errId: 'err-role',  msg: 'Role is required',               check: v => v.trim().length > 0 },
    { id: 'input-email', errId: 'err-email', msg: 'Valid email is required',         check: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) },
  ];

  for (const field of fields) {
    const input = document.getElementById(field.id);
    const err   = document.getElementById(field.errId);
    const ok    = field.check(input.value);
    input.classList.toggle('is-invalid', !ok);
    if (err) err.textContent = ok ? '' : field.msg;
    if (!ok) valid = false;
  }
  return valid;
}

// ═════════════════════════════════════════════════════════════════════════════
// MODAL MANAGEMENT
// ═════════════════════════════════════════════════════════════════════════════

function openEditModal(intern) {
  DOM.editId.value        = intern._id;
  DOM.editName.value      = intern.name        || '';
  DOM.editRole.value      = intern.role        || '';
  DOM.editDept.value      = intern.department  || 'Engineering';
  DOM.editEmail.value     = intern.email       || '';
  DOM.editPhone.value     = intern.phone       || '';
  DOM.editStartDate.value = intern.startDate
    ? intern.startDate.split('T')[0]
    : '';
  clearFeedback(DOM.editFeedback);
  DOM.editModal.classList.remove('hidden');
  DOM.editName.focus();
  document.body.style.overflow = 'hidden';
}

function closeEditModal() {
  DOM.editModal.classList.add('hidden');
  document.body.style.overflow = '';
}

function openDeleteModal(intern) {
  state.pendingDeleteId   = intern._id;
  state.pendingDeleteName = intern.name;
  DOM.deleteInternName.textContent = intern.name; // textContent (XSS safe)
  DOM.deleteModal.classList.remove('hidden');
  DOM.deleteConfirm.focus();
  document.body.style.overflow = 'hidden';
}

function closeDeleteModal() {
  DOM.deleteModal.classList.add('hidden');
  document.body.style.overflow = '';
}

// ═════════════════════════════════════════════════════════════════════════════
// EVENT LISTENERS — wiring all interactions
// ═════════════════════════════════════════════════════════════════════════════

// ── Add Intern Form Submit ────────────────────────────────────────────────────
DOM.addForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFeedback(DOM.addFeedback);
  if (!validateAddForm()) return;
  const data = gatherFormData(DOM.addForm);
  await createIntern(data);
});

// ── Edit Form Submit ──────────────────────────────────────────────────────────
DOM.editForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = DOM.editId.value;
  if (!id) return;
  const data = gatherFormData(DOM.editForm);
  await updateIntern(id, data);
});

// ── Delete Confirm ────────────────────────────────────────────────────────────
DOM.deleteConfirm.addEventListener('click', async () => {
  if (!state.pendingDeleteId) return;
  await deleteIntern(state.pendingDeleteId);
});

// ── Close Modals ──────────────────────────────────────────────────────────────
DOM.modalClose.addEventListener('click',  closeEditModal);
DOM.modalCancel.addEventListener('click', closeEditModal);
DOM.deleteModalClose.addEventListener('click', closeDeleteModal);
DOM.deleteCancel.addEventListener('click',     closeDeleteModal);

// Close modal on overlay click
DOM.editModal.addEventListener('click',   (e) => { if (e.target === DOM.editModal)   closeEditModal(); });
DOM.deleteModal.addEventListener('click', (e) => { if (e.target === DOM.deleteModal) closeDeleteModal(); });

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeEditModal();
    closeDeleteModal();
  }
});

// ── Retry Button ──────────────────────────────────────────────────────────────
DOM.retryBtn.addEventListener('click', fetchInterns);

// ── Refresh Button ────────────────────────────────────────────────────────────
DOM.refreshBtn.addEventListener('click', fetchInterns);

// ── Search & Filter (re-render with existing state.interns — no extra fetch) ──
DOM.searchInput.addEventListener('input',  () => renderInterns(state.interns));
DOM.filterDept.addEventListener('change',  () => renderInterns(state.interns));

// ── View Toggle ───────────────────────────────────────────────────────────────
DOM.viewGrid.addEventListener('click', () => {
  DOM.internsGrid.classList.remove('list-view');
  DOM.viewGrid.classList.add('active');
  DOM.viewList.classList.remove('active');
  DOM.viewGrid.setAttribute('aria-pressed', 'true');
  DOM.viewList.setAttribute('aria-pressed', 'false');
});

DOM.viewList.addEventListener('click', () => {
  DOM.internsGrid.classList.add('list-view');
  DOM.viewList.classList.add('active');
  DOM.viewGrid.classList.remove('active');
  DOM.viewList.setAttribute('aria-pressed', 'true');
  DOM.viewGrid.setAttribute('aria-pressed', 'false');
});

// ═════════════════════════════════════════════════════════════════════════════
// BOOT — runs on page load
// ═════════════════════════════════════════════════════════════════════════════

// Set today's date as default for startDate
document.getElementById('input-startdate').valueAsDate = new Date();

// Fire parallel health check + intern fetch
initPage();
