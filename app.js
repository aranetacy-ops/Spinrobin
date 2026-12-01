/* =========================================================================
   SpinRobin - Table 1 Table Tennis Endless Court System
   Infinite "Longest-Wait-First" Queue & All-Time Live Leaderboard
   Supports Singles, Doubles (Shuffle Partners by Winner/Loser & Fair Wait),
   and Doubles (Fixed Teams)
   ========================================================================= */

const STORAGE_KEY = "spinrobin_fair_v6";

let state = {
  category: "singles", // 'singles' or 'doubles'
  doublesMode: "mix",  // 'mix' (shuffle partners by W/L & fair wait) | 'fixed' (fixed pairs)
  activeView: "matchups", // 'matchups' | 'standings' | 'crosstable' | 'fairness'
  filterStatus: "all", // 'all' | 'pending' | 'completed'
  filterPlayerId: "",
  searchQuery: "",
  editingEntryId: null,
  tradingMatchId: null,
  tradingSlot: 1, // 1..2 for Singles/Fixed, 1..4 for Doubles Mix (1:A1, 2:A2, 3:B1, 4:B2)
  theme: "dark",
  density: "compact", // 'compact' | 'comfy'
  avoidImmediateRematch: true,

  singles: {
    entries: [], // [{ id, name, waitSeq, addedAt, lastFinishedAt, isResting }]
    matches: [], // [{ id, p1Id, p2Id, score1, score2, winnerId, isCompleted, matchNum, queueOrder, isPreview, completedAt }]
    waitCounter: 0,
    matchCounter: 0,
    targetMatches: "full"
  },
  doubles: {
    entries: [], // Fixed teams: [{ id, name, playerA, playerB, waitSeq, addedAt, lastFinishedAt, isResting }]
    matches: [], // [{ id, p1Id, p2Id, score1, score2, winnerId, isCompleted, matchNum, queueOrder, isPreview, completedAt }]
    waitCounter: 0,
    matchCounter: 0,
    targetMatches: "full"
  },
  doublesMix: {
    entries: [], // Individual players: [{ id, name, waitSeq, addedAt, lastFinishedAt, isResting, lastResult, lastPartnerId }]
    matches: [], // 2v2 matches: [{ id, teamA: [id1, id2], teamB: [id3, id4], score1, score2, winnerSide, isCompleted, matchNum, queueOrder, isPreview, completedAt }]
    waitCounter: 0,
    matchCounter: 0,
    partnerShuffleSeed: 0,
    targetMatches: "full"
  }
};

// Track previous live match ID for gentle cross-fade on promotion
let lastRenderedLiveMatchId = null;
let liveMatchObserver = null;
let lastModalTrigger = null;
let userToggledAddBar = false;
let isAddBarExpandedMobile = false;

// --- DOM CACHE ---
const dom = {
  appHeader: document.getElementById("appHeader"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeIcon: document.getElementById("themeIcon"),
  themeStatusLabel: document.getElementById("themeStatusLabel"),
  densityToggleBtn: document.getElementById("densityToggleBtn"),
  densityIcon: document.getElementById("densityIcon"),
  densityStatusLabel: document.getElementById("densityStatusLabel"),
  printBtn: document.getElementById("printBtn"),
  resetTournamentBtn: document.getElementById("resetTournamentBtn"),
  resetSessionBtn: document.getElementById("resetSessionBtn"),
  btnResetSessionManager: document.getElementById("btnResetSessionManager"),
  btnMoreMenu: document.getElementById("btnMoreMenu"),
  btnCloseMoreMenu: document.getElementById("btnCloseMoreMenu"),
  moreMenuPopover: document.getElementById("moreMenuPopover"),
  moreMenuBackdrop: document.getElementById("moreMenuBackdrop"),
  btnToggleAddBar: document.getElementById("btnToggleAddBar"),
  btnFabAddPlayer: document.getElementById("btnFabAddPlayer"),
  managerBarSection: document.getElementById("managerBarSection"),
  btnJumpToLive: document.getElementById("btnJumpToLive"),
  categoryToggleWrap: document.getElementById("categoryToggleWrap"),
  btnCatSingles: document.getElementById("btnCatSingles"),
  btnCatDoubles: document.getElementById("btnCatDoubles"),
  doublesModeWrap: document.getElementById("doublesModeWrap"),
  btnDoublesMix: document.getElementById("btnDoublesMix"),
  btnDoublesFixed: document.getElementById("btnDoublesFixed"),
  viewTabsNav: document.getElementById("viewTabsNav"),
  tabIndicator: document.getElementById("tabIndicator"),
  tabMatchups: document.getElementById("tabMatchups"),
  tabStandings: document.getElementById("tabStandings"),
  tabCrosstable: document.getElementById("tabCrosstable"),
  tabFairness: document.getElementById("tabFairness"),
  viewMatchups: document.getElementById("viewMatchups"),
  viewStandings: document.getElementById("viewStandings"),
  viewCrosstable: document.getElementById("viewCrosstable"),
  viewFairness: document.getElementById("viewFairness"),
  fairnessSummaryText: document.getElementById("fairnessSummaryText"),
  fairnessSubText: document.getElementById("fairnessSubText"),
  formAddSingles: document.getElementById("formAddSingles"),
  formAddDoubles: document.getElementById("formAddDoubles"),
  newPlayerInput: document.getElementById("newPlayerInput"),
  newPartnerAInput: document.getElementById("newPartnerAInput"),
  newPartnerBInput: document.getElementById("newPartnerBInput"),
  quotaSelectLabel: document.getElementById("quotaSelectLabel"),
  targetMatchesSelect: document.getElementById("targetMatchesSelect"),
  statRosterTypeLabel: document.getElementById("statRosterTypeLabel"),
  statPlayerCount: document.getElementById("statPlayerCount"),
  statCompletedMatches: document.getElementById("statCompletedMatches"),
  statTotalMatches: document.getElementById("statTotalMatches"),
  progressBarFill: document.getElementById("progressBarFill"),
  statProgressPercent: document.getElementById("statProgressPercent"),
  statRosterPill: document.getElementById("statRosterPill"),
  btnOpenRosterReceipt: document.getElementById("btnOpenRosterReceipt"),
  rosterBoxTitle: document.getElementById("rosterBoxTitle"),
  rosterBoxBadge: document.getElementById("rosterBoxBadge"),
  rosterBoxPreview: document.getElementById("rosterBoxPreview"),
  rosterReceiptModal: document.getElementById("rosterReceiptModal"),
  receiptModalTitle: document.getElementById("receiptModalTitle"),
  closeReceiptModalBtn: document.getElementById("closeReceiptModalBtn"),
  btnCloseReceiptModal: document.getElementById("btnCloseReceiptModal"),
  receiptItemsList: document.getElementById("receiptItemsList"),
  receiptCountTotal: document.getElementById("receiptCountTotal"),
  receiptCountActive: document.getElementById("receiptCountActive"),
  receiptCountResting: document.getElementById("receiptCountResting"),
  receiptCategoryLabel: document.getElementById("receiptCategoryLabel"),
  receiptTimestamp: document.getElementById("receiptTimestamp"),
  receiptSerial: document.getElementById("receiptSerial"),
  rosterTitle: document.getElementById("rosterTitle"),
  rosterChipsContainer: document.getElementById("rosterChipsContainer"),
  playerFilterSelect: document.getElementById("playerFilterSelect"),
  searchMatchInput: document.getElementById("searchMatchInput"),
  toggleAvoidRematch: document.getElementById("toggleAvoidRematch"),
  matchesContainer: document.getElementById("matchesContainer"),
  standingsCategoryTitle: document.getElementById("standingsCategoryTitle"),
  thParticipantHeader: document.getElementById("thParticipantHeader"),
  standingsTableBody: document.getElementById("standingsTableBody"),
  crosstableCategoryTitle: document.getElementById("crosstableCategoryTitle"),
  crosstableMatrix: document.getElementById("crosstableMatrix"),
  fairnessMonitorSubtitle: document.getElementById("fairnessMonitorSubtitle"),
  fairnessGrid: document.getElementById("fairnessGrid"),
  editModal: document.getElementById("editModal"),
  modalTitle: document.getElementById("modalTitle"),
  modalSinglesFields: document.getElementById("modalSinglesFields"),
  modalDoublesFields: document.getElementById("modalDoublesFields"),
  editPlayerNameInput: document.getElementById("editPlayerNameInput"),
  editPartnerAInput: document.getElementById("editPartnerAInput"),
  editPartnerBInput: document.getElementById("editPartnerBInput"),
  btnModalSwapPartners: document.getElementById("btnModalSwapPartners"),
  modalSwapPlayerPick: document.getElementById("modalSwapPlayerPick"),
  modalSwapTargetTeam: document.getElementById("modalSwapTargetTeam"),
  modalSwapTargetPartner: document.getElementById("modalSwapTargetPartner"),
  btnExecuteTeamSwap: document.getElementById("btnExecuteTeamSwap"),
  closeEditModalBtn: document.getElementById("closeEditModalBtn"),
  cancelEditModalBtn: document.getElementById("cancelEditModalBtn"),
  saveEditModalBtn: document.getElementById("saveEditModalBtn"),
  tradeModal: document.getElementById("tradeModal"),
  tradeModalTitle: document.getElementById("tradeModalTitle"),
  tradeTargetSelectorGroup: document.getElementById("tradeTargetSelectorGroup"),
  tradeCandidatesContainer: document.getElementById("tradeCandidatesContainer"),
  tradeManualSelect: document.getElementById("tradeManualSelect"),
  btnExecuteManualTrade: document.getElementById("btnExecuteManualTrade"),
  closeTradeModalBtn: document.getElementById("closeTradeModalBtn"),
  cancelTradeModalBtn: document.getElementById("cancelTradeModalBtn"),
  toastContainer: document.getElementById("toastContainer"),
  confirmModal: document.getElementById("confirmModal"),
  confirmModalTitle: document.getElementById("confirmModalTitle"),
  confirmModalBody: document.getElementById("confirmModalBody"),
  cancelConfirmModalBtn: document.getElementById("cancelConfirmModalBtn"),
  acceptConfirmModalBtn: document.getElementById("acceptConfirmModalBtn"),
  closeConfirmModalBtn: document.getElementById("closeConfirmModalBtn"),
  a11yLiveRegion: document.getElementById("a11yLiveRegion")
};

// --- SVG ICON HELPER ---
function icon(name, label = "", size = "sm") {
  const sizeClass = size === "lg" ? "icon-lg" : size === "md" ? "icon-md" : "icon-sm";
  const a11yAttrs = label
    ? `role="img" aria-label="${escapeHtml(label)}"`
    : `aria-hidden="true"`;
  return `<svg class="icon ${sizeClass}" ${a11yAttrs}><use href="#i-${name}"></use></svg>`;
}

// --- UI HELPER: STATUS BADGE ---
function badgeHTML(text, type = "pending") {
  const cls = type === "completed" ? "status-completed" : "status-pending";
  return `<span class="status-badge ${cls}">${text}</span>`;
}

// --- STATE HELPERS ---
function isDoubles() {
  return state.category === "doubles";
}

function isDoublesMix() {
  return state.category === "doubles" && state.doublesMode === "mix";
}

function isDoublesFixed() {
  return state.category === "doubles" && state.doublesMode === "fixed";
}

function getActiveData() {
  if (isDoublesMix()) return state.doublesMix;
  return state[state.category];
}

function getEntries() {
  return getActiveData().entries;
}

function getMatches() {
  return getActiveData().matches;
}

function getEntry(id) {
  return getEntries().find(e => e.id === id);
}

function getQuotaNumber() {
  return 0; // Legacy stub
}

function getMinActiveNeeded() {
  return isDoublesMix() ? 4 : 2;
}

function isMixMatch(match) {
  return Boolean(match && Array.isArray(match.teamA) && Array.isArray(match.teamB));
}

function getMatchParticipantIds(match) {
  if (!match) return [];
  if (isMixMatch(match)) return [...match.teamA, ...match.teamB];
  return [match.p1Id, match.p2Id].filter(Boolean);
}

function getMatchSideName(match, side) {
  if (!match) return "TBD";
  if (isMixMatch(match)) {
    const ids = side === "A" ? match.teamA : match.teamB;
    const names = ids.map(id => getEntry(id)?.name || "TBD");
    return names.join(" / ");
  }
  const id = side === "A" ? match.p1Id : match.p2Id;
  return getEntry(id)?.name || "TBD";
}

function getMatchSideShortName(match, side) {
  if (!match) return "Side " + side;
  if (isMixMatch(match)) {
    const ids = side === "A" ? match.teamA : match.teamB;
    return ids.map(id => (getEntry(id)?.name || "TBD").split(" ")[0]).join("/");
  }
  const id = side === "A" ? match.p1Id : match.p2Id;
  return (getEntry(id)?.name || "TBD").split(" ")[0];
}

function pairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function mixMatchSignature(teamAIds, teamBIds) {
  const kA = pairKey(teamAIds[0], teamAIds[1]);
  const kB = pairKey(teamBIds[0], teamBIds[1]);
  return kA < kB ? `${kA}::${kB}` : `${kB}::${kA}`;
}

// --- TIME DISPLAY HELPER ---
function formatWaitDuration(timestamp) {
  if (!timestamp) return "Just now";
  const diffMs = Date.now() - timestamp;
  if (diffMs < 60000) return "< 1 min";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

// --- SCREEN WAKE LOCK API ---
let wakeLock = null;

async function requestWakeLock() {
  if ('wakeLock' in navigator && state.activeView === 'matchups' && !document.hidden) {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) {}
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    try { wakeLock.release().catch(() => {}); } catch (e) {}
    wakeLock = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseWakeLock();
  } else if (state.activeView === 'matchups') {
    requestWakeLock();
  }
});

// --- ACCESSIBILITY ANNOUNCER ---
function announceA11y(msg) {
  const el = dom.a11yLiveRegion || document.getElementById("a11yLiveRegion");
  if (el) {
    el.textContent = "";
    setTimeout(() => { el.textContent = msg; }, 50);
  }
}

function restoreTriggerFocus(fallbackEl) {
  const target = lastModalTrigger || fallbackEl;
  lastModalTrigger = null;
  if (target && typeof target.focus === "function" && document.contains(target)) {
    target.focus();
  }
}

// --- LAYOUT HELPERS: STICKY OFFSET, TAB INDICATOR, MORE MENU, MOBILE ADD BAR ---
function updateStickyOffsets() {
  if (dom.appHeader) {
    const h = Math.round(dom.appHeader.getBoundingClientRect().height);
    document.documentElement.style.setProperty("--header-sticky-offset", `${h}px`);
  }
}

function updateTabIndicator() {
  if (!dom.viewTabsNav || !dom.tabIndicator) return;
  const activeTab = dom.viewTabsNav.querySelector(".tab-btn.active");
  if (!activeTab) return;
  const navRect = dom.viewTabsNav.getBoundingClientRect();
  const tabRect = activeTab.getBoundingClientRect();
  const offsetX = tabRect.left - navRect.left;
  dom.tabIndicator.style.width = `${tabRect.width}px`;
  dom.tabIndicator.style.transform = `translateX(${offsetX}px)`;
}

function openMoreMenu() {
  if (!dom.moreMenuPopover || !dom.moreMenuBackdrop) return;
  lastModalTrigger = document.activeElement;
  dom.moreMenuPopover.classList.add("is-open");
  dom.moreMenuBackdrop.classList.add("is-open");
  dom.moreMenuPopover.setAttribute("aria-hidden", "false");
  if (dom.btnMoreMenu) dom.btnMoreMenu.setAttribute("aria-expanded", "true");
  const firstItem = dom.moreMenuPopover.querySelector(".more-menu-item");
  if (firstItem) firstItem.focus();
}

function closeMoreMenu(restoreFocus = true) {
  if (!dom.moreMenuPopover || !dom.moreMenuBackdrop) return;
  const wasOpen = dom.moreMenuPopover.classList.contains("is-open");
  dom.moreMenuPopover.classList.remove("is-open");
  dom.moreMenuBackdrop.classList.remove("is-open");
  dom.moreMenuPopover.setAttribute("aria-hidden", "true");
  if (dom.btnMoreMenu) dom.btnMoreMenu.setAttribute("aria-expanded", "false");
  if (wasOpen && restoreFocus) {
    restoreTriggerFocus(dom.btnMoreMenu);
  }
}

function setAddBarExpanded(expanded, shouldFocus = false) {
  isAddBarExpandedMobile = expanded;
  if (!dom.managerBarSection) return;
  const isMobile = window.innerWidth < 768;
  if (isMobile) {
    dom.managerBarSection.classList.toggle("is-collapsed", !expanded);
  } else {
    dom.managerBarSection.classList.remove("is-collapsed");
  }
  if (dom.btnToggleAddBar) {
    dom.btnToggleAddBar.setAttribute("aria-expanded", String(expanded));
  }
  if (expanded && shouldFocus) {
    const input = isDoublesFixed() ? dom.newPartnerAInput : dom.newPlayerInput;
    if (input) {
      dom.managerBarSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
      setTimeout(() => input.focus(), 140);
    }
  }
  updateStickyOffsets();
}

function syncMobileAddBarDefault() {
  if (userToggledAddBar) {
    setAddBarExpanded(isAddBarExpandedMobile, false);
    return;
  }
  const activeCount = getEntries().filter(e => !e.isResting).length;
  setAddBarExpanded(activeCount < getMinActiveNeeded(), false);
}

function setupLiveBannerObserver() {
  if (liveMatchObserver) {
    liveMatchObserver.disconnect();
    liveMatchObserver = null;
  }
  if (!dom.btnJumpToLive) return;

  const data = getActiveData();
  const hasLive = data.matches.some(m => !m.isCompleted);
  if (!hasLive) {
    dom.btnJumpToLive.hidden = true;
    return;
  }

  if (state.activeView !== "matchups") {
    dom.btnJumpToLive.hidden = false;
    return;
  }

  const liveEl = document.querySelector(".court-banner-live");
  if (!liveEl) {
    dom.btnJumpToLive.hidden = true;
    return;
  }

  if ("IntersectionObserver" in window) {
    liveMatchObserver = new IntersectionObserver((entries) => {
      const entry = entries[0];
      dom.btnJumpToLive.hidden = Boolean(entry && entry.isIntersecting);
    }, { threshold: 0.15 });
    liveMatchObserver.observe(liveEl);
  } else {
    dom.btnJumpToLive.hidden = true;
  }
}

function jumpToLiveMatch() {
  if (state.activeView !== "matchups") {
    switchView("matchups");
  }
  requestAnimationFrame(() => {
    const liveEl = document.querySelector(".court-banner-live");
    if (liveEl) {
      liveEl.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
}

// --- CONFIRM DESTRUCTIVE MODAL HELPER ---
let confirmModalCallback = null;

function showConfirmDialog({ title, message, confirmText = "Confirm", isDanger = false, onConfirm }) {
  const modal = dom.confirmModal || document.getElementById("confirmModal");
  const titleEl = dom.confirmModalTitle || document.getElementById("confirmModalTitle");
  const bodyEl = dom.confirmModalBody || document.getElementById("confirmModalBody");
  const acceptBtn = dom.acceptConfirmModalBtn || document.getElementById("acceptConfirmModalBtn");
  if (!modal || !titleEl || !bodyEl || !acceptBtn) {
    if (confirm(message)) onConfirm();
    return;
  }
  lastModalTrigger = document.activeElement;
  titleEl.textContent = title;
  bodyEl.textContent = message;
  acceptBtn.textContent = confirmText;
  acceptBtn.className = isDanger ? "btn btn-danger" : "btn btn-primary";
  confirmModalCallback = onConfirm;
  modal.style.display = "flex";
  acceptBtn.focus();
}

function closeConfirmDialog() {
  const modal = dom.confirmModal || document.getElementById("confirmModal");
  if (modal && modal.style.display !== "none") {
    modal.style.display = "none";
    restoreTriggerFocus();
  }
  confirmModalCallback = null;
}

// --- TOAST NOTIFICATIONS (WITH 6-SEC UNDO CAPABILITY) ---
function showToast(message, iconName = "paddle", options = {}) {
  const duration = options.duration || (options.undoAction ? 6000 : 2600);
  const toast = document.createElement("div");
  toast.className = "toast";

  const contentWrap = document.createElement("div");
  contentWrap.className = "toast-content";
  contentWrap.innerHTML = `<span class="toast-icon" aria-hidden="true">${icon(iconName || "paddle", "", "sm")}</span><span>${escapeHtml(message)}</span>`;
  toast.appendChild(contentWrap);

  if (options.undoAction) {
    const undoBtn = document.createElement("button");
    undoBtn.type = "button";
    undoBtn.className = "toast-undo-btn";
    undoBtn.textContent = "Undo";
    undoBtn.setAttribute("aria-label", "Undo this action");
    undoBtn.addEventListener("click", () => {
      toast.remove();
      options.undoAction();
    });
    toast.appendChild(undoBtn);
  }

  dom.toastContainer.appendChild(toast);
  announceA11y(message);

  setTimeout(() => {
    toast.style.transition = "opacity 200ms var(--ease), transform 200ms var(--ease)";
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// --- THEME ---
function initTheme() {
  const saved = localStorage.getItem("spinrobin_theme");
  if (saved) {
    setTheme(saved);
  } else {
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(prefersDark ? "dark" : "light");
  }
  dom.themeToggleBtn.addEventListener("click", () => {
    const next = state.theme === "dark" ? "light" : "dark";
    setTheme(next);
    closeMoreMenu(false);
  });
}

function setTheme(theme) {
  state.theme = theme;
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem("spinrobin_theme", theme);
  if (dom.themeIcon) {
    dom.themeIcon.innerHTML = icon(theme === "dark" ? "sun" : "moon", "", "md");
  }
  if (dom.themeStatusLabel) {
    dom.themeStatusLabel.textContent = theme === "dark" ? "Dark (switch to Light)" : "Light (switch to Dark)";
  }
}

// --- DENSITY (COMPACT VS COMFY) ---
function initDensity() {
  const saved = localStorage.getItem("spinrobin_density") || "compact";
  setDensity(saved);
  const btn = dom.densityToggleBtn || document.getElementById("densityToggleBtn");
  if (btn) {
    btn.addEventListener("click", () => {
      const next = state.density === "compact" ? "comfy" : "compact";
      setDensity(next);
      closeMoreMenu(false);
      showToast(`Switched to ${next} view`, "pin");
    });
  }
}

function setDensity(density) {
  state.density = density;
  document.body.setAttribute("data-density", density);
  localStorage.setItem("spinrobin_density", density);
  if (dom.densityStatusLabel) {
    dom.densityStatusLabel.textContent = density === "compact" ? "Compact" : "Comfy";
  }
  const btn = dom.densityToggleBtn || document.getElementById("densityToggleBtn");
  if (btn) {
    btn.title = density === "compact" ? "Density: Compact (click for Comfy)" : "Density: Comfy (click for Compact)";
  }
  updateStickyOffsets();
  updateTabIndicator();
}

// --- INITIALIZATION ---
function init() {
  try { initTheme(); } catch (e) { console.warn("Theme init error:", e); }
  try { initDensity(); } catch (e) { console.warn("Density init error:", e); }
  try { bindEvents(); } catch (e) { console.error("Event binding error:", e); }

  try {
    localStorage.removeItem("spinrobin_fair_v5");
    localStorage.removeItem("spinrobin_fair_v4");
    localStorage.removeItem("spinrobin_fair_v3");
  } catch (e) {}

  try { loadState(); } catch (e) { console.error("Load state error:", e); }

  try { syncQueue(); } catch (e) { console.error("Sync queue error:", e); }
  try { updateCategoryUI(); } catch (e) { console.error("Update UI error:", e); }
  try { syncMobileAddBarDefault(); } catch (e) { console.error("Add bar sync error:", e); }
  try { renderAll(); } catch (e) { console.error("Render all error:", e); }
  try {
    updateStickyOffsets();
    requestAnimationFrame(updateTabIndicator);
  } catch (e) {}
}

function bindEvents() {
  // Category Switching (Singles vs Doubles)
  dom.btnCatSingles.addEventListener("click", () => setCategory("singles"));
  dom.btnCatDoubles.addEventListener("click", () => setCategory("doubles"));

  // Doubles Mode Switching (Shuffle Partners vs Fixed Teams)
  if (dom.btnDoublesMix) {
    dom.btnDoublesMix.addEventListener("click", () => setDoublesMode("mix"));
  }
  if (dom.btnDoublesFixed) {
    dom.btnDoublesFixed.addEventListener("click", () => setDoublesMode("fixed"));
  }

  // Views Tab Switching
  dom.tabMatchups.addEventListener("click", () => switchView("matchups"));
  dom.tabStandings.addEventListener("click", () => switchView("standings"));
  dom.tabCrosstable.addEventListener("click", () => switchView("crosstable"));
  dom.tabFairness.addEventListener("click", () => switchView("fairness"));

  // More menu
  if (dom.btnMoreMenu) {
    dom.btnMoreMenu.addEventListener("click", () => {
      if (dom.moreMenuPopover && dom.moreMenuPopover.classList.contains("is-open")) {
        closeMoreMenu(true);
      } else {
        openMoreMenu();
      }
    });
  }
  if (dom.btnCloseMoreMenu) {
    dom.btnCloseMoreMenu.addEventListener("click", () => closeMoreMenu(true));
  }
  if (dom.moreMenuBackdrop) {
    dom.moreMenuBackdrop.addEventListener("click", () => closeMoreMenu(true));
  }

  // Collapsible add bar & FAB on phones
  if (dom.btnToggleAddBar) {
    dom.btnToggleAddBar.addEventListener("click", () => {
      userToggledAddBar = true;
      setAddBarExpanded(!isAddBarExpandedMobile, !isAddBarExpandedMobile);
    });
  }
  if (dom.btnFabAddPlayer) {
    dom.btnFabAddPlayer.addEventListener("click", () => {
      userToggledAddBar = true;
      setAddBarExpanded(true, true);
    });
  }

  // Jump to live match
  if (dom.btnJumpToLive) {
    dom.btnJumpToLive.addEventListener("click", jumpToLiveMatch);
  }

  window.addEventListener("resize", () => {
    updateStickyOffsets();
    updateTabIndicator();
    syncMobileAddBarDefault();
  }, { passive: true });

  // Reset Session Buttons
  if (dom.resetSessionBtn) {
    dom.resetSessionBtn.addEventListener("click", () => {
      closeMoreMenu(false);
      handleResetSession();
    });
  }
  if (dom.btnResetSessionManager) {
    dom.btnResetSessionManager.addEventListener("click", handleResetSession);
  }

  // Confirm Modal Listeners
  if (dom.closeConfirmModalBtn) dom.closeConfirmModalBtn.addEventListener("click", closeConfirmDialog);
  if (dom.cancelConfirmModalBtn) dom.cancelConfirmModalBtn.addEventListener("click", closeConfirmDialog);
  if (dom.acceptConfirmModalBtn) {
    dom.acceptConfirmModalBtn.addEventListener("click", () => {
      const cb = confirmModalCallback;
      closeConfirmDialog();
      if (cb) cb();
    });
  }
  if (dom.confirmModal) {
    dom.confirmModal.addEventListener("click", (e) => {
      if (e.target === dom.confirmModal) closeConfirmDialog();
    });
  }

  // Reset Full Tournament
  dom.resetTournamentBtn.addEventListener("click", () => {
    closeMoreMenu(false);
    const catName = isDoublesMix() ? "Doubles (Shuffle Partners)" : isDoublesFixed() ? "Doubles (Fixed Teams)" : "Singles";
    showConfirmDialog({
      title: "Reset Tournament",
      message: `Reset entire ${catName} tournament and clear all participants & match records?`,
      confirmText: "Reset All",
      isDanger: true,
      onConfirm: () => {
        const snapshot = JSON.stringify(state);
        const data = getActiveData();
        data.entries = [];
        data.matches = [];
        data.waitCounter = 0;
        data.matchCounter = 0;
        if (isDoublesMix()) data.partnerShuffleSeed = 0;
        userToggledAddBar = false;
        syncMobileAddBarDefault();
        saveState();
        renderAll();
        showToast(`Cleared ${catName} tournament. Ready for new participants.`, "refresh", {
          undoAction: () => {
            state = JSON.parse(snapshot);
            saveState();
            renderAll();
            showToast("Tournament reset undone", "undo");
          },
          duration: 6000
        });
      }
    });
  });

  // Print
  dom.printBtn.addEventListener("click", () => {
    closeMoreMenu(false);
    window.print();
  });

  // Filter by Status
  document.querySelectorAll(".filter-btn[data-filter]").forEach(btn => {
    btn.addEventListener("click", (e) => {
      document.querySelectorAll(".filter-btn[data-filter]").forEach(b => b.classList.remove("active"));
      e.currentTarget.classList.add("active");
      state.filterStatus = e.currentTarget.dataset.filter;
      renderMatchups();
    });
  });

  // Filter Dropdown & Search
  dom.playerFilterSelect.addEventListener("change", (e) => {
    state.filterPlayerId = e.target.value;
    renderMatchups();
  });

  dom.searchMatchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderMatchups();
  });

  // Rematch Guard Toggle
  if (dom.toggleAvoidRematch) {
    dom.toggleAvoidRematch.checked = state.avoidImmediateRematch;
    dom.toggleAvoidRematch.addEventListener("change", (e) => {
      state.avoidImmediateRematch = e.target.checked;
      syncQueue();
      saveState();
      renderMatchups();
      renderStats();
      showToast(state.avoidImmediateRematch ? "Rematch guard: ON" : "Rematch guard: OFF", "ban");
    });
  }

  // Edit Modal Events
  dom.closeEditModalBtn.addEventListener("click", closeEditModal);
  dom.cancelEditModalBtn.addEventListener("click", closeEditModal);
  dom.saveEditModalBtn.addEventListener("click", handleSaveParticipantEdit);
  dom.btnModalSwapPartners.addEventListener("click", handleModalSwapPartnersInTeam);
  dom.btnExecuteTeamSwap.addEventListener("click", handleModalExecuteTeamSwap);

  dom.editPlayerNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleSaveParticipantEdit();
    if (e.key === "Escape") closeEditModal();
  });

  dom.editModal.addEventListener("click", (e) => {
    if (e.target === dom.editModal) closeEditModal();
  });

  // Add Player & Add Team Forms
  if (dom.formAddSingles) {
    dom.formAddSingles.addEventListener("submit", (e) => {
      e.preventDefault();
      handleAddSinglesPlayer();
    });
  }
  if (dom.formAddDoubles) {
    dom.formAddDoubles.addEventListener("submit", (e) => {
      e.preventDefault();
      handleAddDoublesTeam();
    });
  }

  // Trade Modal Events
  dom.closeTradeModalBtn.addEventListener("click", closeTradeModal);
  dom.cancelTradeModalBtn.addEventListener("click", closeTradeModal);
  dom.btnExecuteManualTrade.addEventListener("click", handleExecuteManualTrade);
  dom.tradeModal.addEventListener("click", (e) => {
    if (e.target === dom.tradeModal) closeTradeModal();
  });

  // Roster Receipt Modal Events
  if (dom.btnOpenRosterReceipt) {
    dom.btnOpenRosterReceipt.addEventListener("click", openRosterReceipt);
    dom.btnOpenRosterReceipt.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openRosterReceipt();
      }
    });
  }
  if (dom.statRosterPill) {
    dom.statRosterPill.addEventListener("click", openRosterReceipt);
    dom.statRosterPill.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openRosterReceipt();
      }
    });
  }
  if (dom.closeReceiptModalBtn) {
    dom.closeReceiptModalBtn.addEventListener("click", closeRosterReceipt);
  }
  if (dom.btnCloseReceiptModal) {
    dom.btnCloseReceiptModal.addEventListener("click", closeRosterReceipt);
  }
  if (dom.rosterReceiptModal) {
    dom.rosterReceiptModal.addEventListener("click", (e) => {
      if (e.target === dom.rosterReceiptModal) closeRosterReceipt();
    });
  }

  // Unified Escape handler
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dom.moreMenuPopover && dom.moreMenuPopover.classList.contains("is-open")) {
      closeMoreMenu(true);
    } else if (dom.confirmModal && dom.confirmModal.style.display === "flex") {
      closeConfirmDialog();
    } else if (dom.tradeModal && dom.tradeModal.style.display === "flex") {
      closeTradeModal();
    } else if (dom.editModal && dom.editModal.style.display === "flex") {
      closeEditModal();
    } else if (dom.rosterReceiptModal && dom.rosterReceiptModal.style.display === "flex") {
      closeRosterReceipt();
    }
  });
}

// --- CATEGORY & VIEW CONTROLS ---
function setCategory(cat) {
  if (state.category === cat) return;
  state.category = cat;
  state.filterPlayerId = "";
  state.searchQuery = "";
  dom.searchMatchInput.value = "";
  lastRenderedLiveMatchId = null;

  syncQueue();
  updateCategoryUI();
  syncMobileAddBarDefault();
  saveState();
  renderAll();
  showToast(`Switched to ${cat === "doubles" ? "Doubles" : "Singles"}`, cat === "doubles" ? "users" : "user");
}

function setDoublesMode(mode) {
  if (state.doublesMode === mode) return;
  state.doublesMode = mode;
  state.filterPlayerId = "";
  state.searchQuery = "";
  dom.searchMatchInput.value = "";
  lastRenderedLiveMatchId = null;

  syncQueue();
  updateCategoryUI();
  syncMobileAddBarDefault();
  saveState();
  renderAll();
  showToast(
    mode === "mix"
      ? "Doubles: Shuffle Partners (winner/loser fair mix)"
      : "Doubles: Fixed Teams",
    mode === "mix" ? "shuffle" : "users"
  );
}

function updateCategoryUI() {
  const doublesMode = isDoubles();
  const mixMode = isDoublesMix();
  const fixedMode = isDoublesFixed();

  dom.btnCatSingles.classList.toggle("active", !doublesMode);
  dom.btnCatDoubles.classList.toggle("active", doublesMode);
  dom.btnCatSingles.setAttribute("aria-selected", String(!doublesMode));
  dom.btnCatDoubles.setAttribute("aria-selected", String(doublesMode));
  if (dom.categoryToggleWrap) {
    dom.categoryToggleWrap.setAttribute("data-active", doublesMode ? "doubles" : "singles");
  }

  // Show Doubles Mix / Fixed toggle only in Doubles
  if (dom.doublesModeWrap) {
    dom.doublesModeWrap.style.display = doublesMode ? "grid" : "none";
    dom.doublesModeWrap.setAttribute("data-mode", state.doublesMode);
  }
  if (dom.btnDoublesMix && dom.btnDoublesFixed) {
    dom.btnDoublesMix.classList.toggle("active", mixMode);
    dom.btnDoublesFixed.classList.toggle("active", fixedMode);
    dom.btnDoublesMix.setAttribute("aria-selected", String(mixMode));
    dom.btnDoublesFixed.setAttribute("aria-selected", String(fixedMode));
  }

  // In Singles and Doubles Mix, use the clean single-player (or A / B) input bar
  dom.formAddSingles.style.display = fixedMode ? "none" : "flex";
  dom.formAddDoubles.style.display = fixedMode ? "flex" : "none";

  if (dom.newPlayerInput) {
    dom.newPlayerInput.placeholder = mixMode
      ? "Enter player name (or A / B)..."
      : "Enter player name...";
  }

  dom.statRosterTypeLabel.textContent = fixedMode ? "Teams" : "Players";
  dom.rosterTitle.textContent = fixedMode ? "Active Roster (Teams):" : "Active Roster (Players):";
  dom.searchMatchInput.placeholder = "Search...";
  dom.standingsCategoryTitle.textContent = mixMode
    ? "Doubles (Mixed Partners) Leaderboard"
    : fixedMode
      ? "Doubles Teams Leaderboard"
      : "Singles Leaderboard";
  dom.thParticipantHeader.textContent = fixedMode ? "Team" : "Player";
  dom.crosstableCategoryTitle.textContent = mixMode
    ? "Doubles Head-to-Head Matrix"
    : fixedMode
      ? "Doubles Teams Cross Table"
      : "Singles Head-to-Head Cross Table";
}

function switchView(viewName) {
  state.activeView = viewName;
  if (viewName === "matchups") {
    requestWakeLock();
  } else {
    releaseWakeLock();
  }

  const tabs = [
    { el: dom.tabMatchups, name: "matchups" },
    { el: dom.tabStandings, name: "standings" },
    { el: dom.tabCrosstable, name: "crosstable" },
    { el: dom.tabFairness, name: "fairness" }
  ];

  tabs.forEach(({ el, name }) => {
    const isActive = viewName === name;
    el.classList.toggle("active", isActive);
    el.setAttribute("aria-selected", String(isActive));
    if (isActive) {
      el.setAttribute("aria-current", "page");
    } else {
      el.removeAttribute("aria-current");
    }
  });

  updateTabIndicator();

  const views = [dom.viewMatchups, dom.viewStandings, dom.viewCrosstable, dom.viewFairness];
  views.forEach(v => {
    v.style.display = "none";
    v.classList.remove("view-fade-in");
  });

  let targetEl = null;
  if (viewName === "matchups") {
    targetEl = dom.viewMatchups;
    renderMatchups();
  } else if (viewName === "standings") {
    targetEl = dom.viewStandings;
    renderStandings();
  } else if (viewName === "crosstable") {
    targetEl = dom.viewCrosstable;
    renderCrosstable();
  } else if (viewName === "fairness") {
    targetEl = dom.viewFairness;
    renderFairness();
  }

  if (targetEl) {
    targetEl.style.display = "block";
    void targetEl.offsetWidth;
    targetEl.classList.add("view-fade-in");
  }

  setupLiveBannerObserver();
}

/**
 * =========================================================================
 * PURE SCHEDULER (SINGLES & FIXED TEAMS): pickNextMatch
 * (Mechanics untouched)
 * =========================================================================
 */
function pickNextMatch(entries, matches = [], options = { avoidImmediateRematch: true }) {
  if (!entries || !Array.isArray(entries)) return null;

  const activeEntries = entries.filter(e => !e.isResting);
  if (activeEntries.length < 2) return null;

  const matchCountMap = new Map();
  activeEntries.forEach(e => matchCountMap.set(e.id, 0));
  matches.forEach(m => {
    if (m.isCompleted) {
      if (matchCountMap.has(m.p1Id)) matchCountMap.set(m.p1Id, matchCountMap.get(m.p1Id) + 1);
      if (matchCountMap.has(m.p2Id)) matchCountMap.set(m.p2Id, matchCountMap.get(m.p2Id) + 1);
    }
  });

  const sorted = [...activeEntries].sort((a, b) => {
    const seqA = Number.isFinite(a.waitSeq) ? a.waitSeq : 0;
    const seqB = Number.isFinite(b.waitSeq) ? b.waitSeq : 0;
    if (seqA !== seqB) return seqA - seqB;

    const countA = matchCountMap.get(a.id) || 0;
    const countB = matchCountMap.get(b.id) || 0;
    if (countA !== countB) return countA - countB;

    const timeA = a.addedAt || 0;
    const timeB = b.addedAt || 0;
    if (timeA !== timeB) return timeA - timeB;

    return (a.id || "").localeCompare(b.id || "");
  });

  const entryA = sorted[0];

  let lastOpponentIdOfA = null;
  if (options.avoidImmediateRematch && matches.length > 0) {
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      if (m.isCompleted && (m.p1Id === entryA.id || m.p2Id === entryA.id)) {
        lastOpponentIdOfA = (m.p1Id === entryA.id) ? m.p2Id : m.p1Id;
        break;
      }
    }
  }

  let entryB = sorted[1];
  if (options.avoidImmediateRematch && lastOpponentIdOfA && sorted.length > 2) {
    if (entryB.id === lastOpponentIdOfA) {
      const alternative = sorted.slice(2).find(cand => cand.id !== lastOpponentIdOfA);
      if (alternative) {
        entryB = alternative;
      }
    }
  }

  return [entryA, entryB];
}

/**
 * =========================================================================
 * PURE SCHEDULER (DOUBLES SHUFFLE PARTNERS): pickNextDoublesMixMatch
 * =========================================================================
 * 1. Fairness Lock: Selects 4 active players with fewest games played first
 *    (keeping every active player within +-1 game of everyone else), then
 *    broken by Longest-Wait-First waitSeq (where winners from the last match
 *    receive earlier tickets than losers from the same match).
 * 2. Winner/Loser Partner Shuffling: Evaluates all 3 ways to split the 4
 *    selected players into 2v2:
 *    - Splits previous partners so winning and losing pairs never repeat back-to-back.
 *    - Maximizes long-term partner variety across the entire roster.
 *    - Balances Winner + Loser (pairs W with L and minimizes team win-rate gap).
 *    - Respects Rematch Guard to avoid identical 2v2 back-to-back matchups.
 */
function pickNextDoublesMixMatch(entries, matches = [], options = { avoidImmediateRematch: true, shuffleOffset: 0 }) {
  if (!entries || !Array.isArray(entries)) return null;

  const activeEntries = entries.filter(e => !e.isResting);
  if (activeEntries.length < 4) return null;

  const playedMap = new Map();
  const winsMap = new Map();
  const lastResultMap = new Map();
  const lastPartnerMap = new Map();
  const partnerCountMap = new Map();

  activeEntries.forEach(e => {
    playedMap.set(e.id, 0);
    winsMap.set(e.id, 0);
    lastResultMap.set(e.id, e.lastResult || null);
    lastPartnerMap.set(e.id, e.lastPartnerId || null);
  });

  let prevMatchSig = null;

  matches.forEach(m => {
    if (!m.isCompleted || !isMixMatch(m)) return;
    const [a1, a2] = m.teamA;
    const [b1, b2] = m.teamB;

    const kA = pairKey(a1, a2);
    const kB = pairKey(b1, b2);
    partnerCountMap.set(kA, (partnerCountMap.get(kA) || 0) + 1);
    partnerCountMap.set(kB, (partnerCountMap.get(kB) || 0) + 1);

    [a1, a2].forEach((id, idx) => {
      if (playedMap.has(id)) {
        playedMap.set(id, playedMap.get(id) + 1);
        if (m.winnerSide === "A") winsMap.set(id, winsMap.get(id) + 1);
        lastResultMap.set(id, m.winnerSide === "A" ? "W" : "L");
        lastPartnerMap.set(id, idx === 0 ? a2 : a1);
      }
    });

    [b1, b2].forEach((id, idx) => {
      if (playedMap.has(id)) {
        playedMap.set(id, playedMap.get(id) + 1);
        if (m.winnerSide === "B") winsMap.set(id, winsMap.get(id) + 1);
        lastResultMap.set(id, m.winnerSide === "B" ? "W" : "L");
        lastPartnerMap.set(id, idx === 0 ? b2 : b1);
      }
    });

    prevMatchSig = mixMatchSignature(m.teamA, m.teamB);
  });

  // Step 1: Select the 4 fairest players (fewest games played, then longest wait / winner priority)
  const minPlayed = Math.min(...activeEntries.map(e => playedMap.get(e.id) || 0));

  const sorted = [...activeEntries].sort((a, b) => {
    const gapA = (playedMap.get(a.id) || 0) - minPlayed;
    const gapB = (playedMap.get(b.id) || 0) - minPlayed;
    if (gapA !== gapB) return gapA - gapB;

    const seqA = Number.isFinite(a.waitSeq) ? a.waitSeq : 0;
    const seqB = Number.isFinite(b.waitSeq) ? b.waitSeq : 0;
    if (seqA !== seqB) return seqA - seqB;

    const timeA = a.addedAt || 0;
    const timeB = b.addedAt || 0;
    if (timeA !== timeB) return timeA - timeB;

    return (a.id || "").localeCompare(b.id || "");
  });

  const four = sorted.slice(0, 4);

  // Step 2: Score the 3 possible partner splits
  const splits = [
    { teamA: [four[0], four[1]], teamB: [four[2], four[3]] },
    { teamA: [four[0], four[2]], teamB: [four[1], four[3]] },
    { teamA: [four[0], four[3]], teamB: [four[1], four[2]] }
  ];

  const getWinRate = (id) => {
    const p = playedMap.get(id) || 0;
    return p > 0 ? (winsMap.get(id) || 0) / p : 0.5;
  };

  const shuffleOffset = options.shuffleOffset || 0;
  let bestSplit = splits[0];
  let bestScore = Infinity;

  splits.forEach((split, idx) => {
    const [a1, a2] = split.teamA;
    const [b1, b2] = split.teamB;
    let penalty = 0;

    // 1. Strongly avoid repeating immediate partners (splits winning & losing pairs)
    if (lastPartnerMap.get(a1.id) === a2.id || lastPartnerMap.get(a2.id) === a1.id) {
      penalty += 1000;
    }
    if (lastPartnerMap.get(b1.id) === b2.id || lastPartnerMap.get(b2.id) === b1.id) {
      penalty += 1000;
    }

    // 2. Long-term partner variety
    penalty += (partnerCountMap.get(pairKey(a1.id, a2.id)) || 0) * 120;
    penalty += (partnerCountMap.get(pairKey(b1.id, b2.id)) || 0) * 120;

    // 3. Winner / Loser balance: reward pairing W + L, penalize stacking W+W vs L+L
    const rA1 = lastResultMap.get(a1.id);
    const rA2 = lastResultMap.get(a2.id);
    const rB1 = lastResultMap.get(b1.id);
    const rB2 = lastResultMap.get(b2.id);

    const teamAMixedWL = (rA1 === "W" && rA2 === "L") || (rA1 === "L" && rA2 === "W");
    const teamBMixedWL = (rB1 === "W" && rB2 === "L") || (rB1 === "L" && rB2 === "W");
    if (teamAMixedWL) penalty -= 80;
    if (teamBMixedWL) penalty -= 80;

    const teamABothW = (rA1 === "W" && rA2 === "W");
    const teamBBothW = (rB1 === "W" && rB2 === "W");
    const teamABothL = (rA1 === "L" && rA2 === "L");
    const teamBBothL = (rB1 === "L" && rB2 === "L");
    if ((teamABothW && teamBBothL) || (teamBBothW && teamABothL)) {
      penalty += 160;
    }

    // Balance overall win rates between Team A and Team B
    const wrA = getWinRate(a1.id) + getWinRate(a2.id);
    const wrB = getWinRate(b1.id) + getWinRate(b2.id);
    penalty += Math.abs(wrA - wrB) * 40;

    // 4. Rematch guard: avoid exact same 2v2 matchup back-to-back
    if (options.avoidImmediateRematch && prevMatchSig) {
      const sig = mixMatchSignature([a1.id, a2.id], [b1.id, b2.id]);
      if (sig === prevMatchSig) {
        penalty += 250;
      }
    }

    // Deterministic rotation tie-breaker (shifts on Shuffle button)
    penalty += ((idx + shuffleOffset) % 3) * 0.5;

    if (penalty < bestScore) {
      bestScore = penalty;
      bestSplit = split;
    }
  });

  return bestSplit;
}

/**
 * =========================================================================
 * QUEUE SYNCHRONIZER: syncQueue()
 * =========================================================================
 */
function syncQueue() {
  if (isDoublesMix()) {
    syncDoublesMixQueue();
    return;
  }

  const data = getActiveData();
  const entries = data.entries;
  const activeEntries = entries.filter(e => !e.isResting);

  const completed = data.matches.filter(m => m.isCompleted);

  if (activeEntries.length < 2) {
    data.matches = completed;
    return;
  }

  let liveMatch = data.matches.find(m => !m.isCompleted);
  if (liveMatch) {
    const p1 = entries.find(e => e.id === liveMatch.p1Id && !e.isResting);
    const p2 = entries.find(e => e.id === liveMatch.p2Id && !e.isResting);
    if (!p1 || !p2 || p1.id === p2.id) {
      liveMatch = null;
    }
  }

  if (!liveMatch) {
    const pair = pickNextMatch(entries, completed, { avoidImmediateRematch: state.avoidImmediateRematch });
    if (!pair) {
      data.matches = completed;
      return;
    }
    data.matchCounter = (data.matchCounter || completed.length) + 1;
    liveMatch = {
      id: `m_${pair[0].id}_${pair[1].id}_${Date.now()}`,
      matchNum: data.matchCounter,
      p1Id: pair[0].id,
      p2Id: pair[1].id,
      score1: 0,
      score2: 0,
      winnerId: null,
      isCompleted: false,
      queueOrder: 1
    };
  } else {
    liveMatch.queueOrder = 1;
  }

  const simEntries = entries.map(e => ({
    id: e.id,
    name: e.name,
    waitSeq: e.waitSeq,
    addedAt: e.addedAt,
    isResting: e.isResting
  }));
  const simMatches = [...completed];

  let simWaitCounter = Math.max(...entries.map(e => e.waitSeq || 0), entries.length);

  const p1Sim = simEntries.find(e => e.id === liveMatch.p1Id);
  const p2Sim = simEntries.find(e => e.id === liveMatch.p2Id);
  if (p1Sim) p1Sim.waitSeq = ++simWaitCounter;
  if (p2Sim) p2Sim.waitSeq = ++simWaitCounter;
  simMatches.push(liveMatch);

  const previewMatches = [];
  const PREVIEW_COUNT = 8;
  let nextMatchNum = liveMatch.matchNum + 1;

  for (let i = 0; i < PREVIEW_COUNT; i++) {
    const nextPair = pickNextMatch(simEntries, simMatches, { avoidImmediateRematch: state.avoidImmediateRematch });
    if (!nextPair) break;

    const pm = {
      id: `prev_${nextPair[0].id}_${nextPair[1].id}_${i}`,
      matchNum: nextMatchNum++,
      p1Id: nextPair[0].id,
      p2Id: nextPair[1].id,
      score1: 0,
      score2: 0,
      winnerId: null,
      isCompleted: false,
      queueOrder: i + 2,
      isPreview: true
    };
    previewMatches.push(pm);

    const sA = simEntries.find(e => e.id === nextPair[0].id);
    const sB = simEntries.find(e => e.id === nextPair[1].id);
    if (sA) sA.waitSeq = ++simWaitCounter;
    if (sB) sB.waitSeq = ++simWaitCounter;
    simMatches.push(pm);
  }

  data.matches = [...completed, liveMatch, ...previewMatches];
}

function syncDoublesMixQueue() {
  const data = state.doublesMix;
  const entries = data.entries;
  const activeEntries = entries.filter(e => !e.isResting);
  const completed = data.matches.filter(m => m.isCompleted);

  if (activeEntries.length < 4) {
    data.matches = completed;
    return;
  }

  let liveMatch = data.matches.find(m => !m.isCompleted);
  if (liveMatch) {
    if (!isMixMatch(liveMatch)) {
      liveMatch = null;
    } else {
      const ids = getMatchParticipantIds(liveMatch);
      const uniqueIds = new Set(ids);
      const allValid = uniqueIds.size === 4 && ids.every(id => entries.some(e => e.id === id && !e.isResting));
      if (!allValid) {
        liveMatch = null;
      }
    }
  }

  if (!liveMatch) {
    const split = pickNextDoublesMixMatch(entries, completed, {
      avoidImmediateRematch: state.avoidImmediateRematch,
      shuffleOffset: data.partnerShuffleSeed || 0
    });
    if (!split) {
      data.matches = completed;
      return;
    }
    data.matchCounter = (data.matchCounter || completed.length) + 1;
    liveMatch = {
      id: `dm_${split.teamA[0].id}_${split.teamA[1].id}_${split.teamB[0].id}_${split.teamB[1].id}_${Date.now()}`,
      matchNum: data.matchCounter,
      teamA: [split.teamA[0].id, split.teamA[1].id],
      teamB: [split.teamB[0].id, split.teamB[1].id],
      score1: 0,
      score2: 0,
      winnerSide: null,
      isCompleted: false,
      queueOrder: 1
    };
  } else {
    liveMatch.queueOrder = 1;
  }

  // Simulate upcoming 8 mixed-doubles preview matches
  const simEntries = entries.map(e => ({
    id: e.id,
    name: e.name,
    waitSeq: e.waitSeq,
    addedAt: e.addedAt,
    isResting: e.isResting,
    lastResult: e.lastResult || null,
    lastPartnerId: e.lastPartnerId || null
  }));
  const simMatches = [...completed];
  let simWaitCounter = Math.max(...entries.map(e => e.waitSeq || 0), entries.length);

  // Simulate live match finishing (Team A wins in preview projection -> winners get earlier tickets)
  const simLiveDone = { ...liveMatch, isCompleted: true, winnerSide: "A" };
  const applySimOutcome = (mDone) => {
    const winners = mDone.winnerSide === "A" ? mDone.teamA : mDone.teamB;
    const losers = mDone.winnerSide === "A" ? mDone.teamB : mDone.teamA;
    winners.forEach((id, idx) => {
      const se = simEntries.find(e => e.id === id);
      if (se) {
        se.waitSeq = ++simWaitCounter;
        se.lastResult = "W";
        se.lastPartnerId = winners[idx === 0 ? 1 : 0];
      }
    });
    losers.forEach((id, idx) => {
      const se = simEntries.find(e => e.id === id);
      if (se) {
        se.waitSeq = ++simWaitCounter;
        se.lastResult = "L";
        se.lastPartnerId = losers[idx === 0 ? 1 : 0];
      }
    });
    simMatches.push(mDone);
  };

  applySimOutcome(simLiveDone);

  const previewMatches = [];
  const PREVIEW_COUNT = 8;
  let nextMatchNum = liveMatch.matchNum + 1;

  for (let i = 0; i < PREVIEW_COUNT; i++) {
    const split = pickNextDoublesMixMatch(simEntries, simMatches, {
      avoidImmediateRematch: state.avoidImmediateRematch,
      shuffleOffset: (data.partnerShuffleSeed || 0) + i + 1
    });
    if (!split) break;

    const pm = {
      id: `prev_dm_${split.teamA[0].id}_${split.teamA[1].id}_${split.teamB[0].id}_${split.teamB[1].id}_${i}`,
      matchNum: nextMatchNum++,
      teamA: [split.teamA[0].id, split.teamA[1].id],
      teamB: [split.teamB[0].id, split.teamB[1].id],
      score1: 0,
      score2: 0,
      winnerSide: null,
      isCompleted: false,
      queueOrder: i + 2,
      isPreview: true
    };
    previewMatches.push(pm);

    applySimOutcome({ ...pm, isCompleted: true, winnerSide: i % 2 === 0 ? "A" : "B" });
  }

  data.matches = [...completed, liveMatch, ...previewMatches];
}

// --- ADD ENTRIES (SINGLES, DOUBLES MIX, DOUBLES FIXED) ---
function handleAddSinglesPlayer() {
  const raw = dom.newPlayerInput.value.trim();
  if (!raw) return;

  const targetData = isDoublesMix() ? state.doublesMix : state.singles;
  const entries = targetData.entries;

  // In Doubles Mix mode, allow typing "Ana / Ben" or "Ana, Ben" to add multiple players quickly
  const namesToAdd = isDoublesMix() && /[/,&+]/.test(raw)
    ? raw.split(/[/,&+]/).map(s => s.trim()).filter(Boolean)
    : [raw];

  const added = [];
  const skipped = [];

  namesToAdd.forEach(name => {
    const exists = entries.some(p => p.name.toLowerCase() === name.toLowerCase());
    if (exists) {
      skipped.push(name);
      return;
    }
    const maxWait = entries.length > 0 ? Math.max(...entries.map(e => e.waitSeq || 0)) : 0;
    const now = Date.now();
    const newPlayer = {
      id: (isDoublesMix() ? "dm_" : "p_") + now + "_" + Math.random().toString(36).substr(2, 4),
      name: name,
      waitSeq: maxWait + 1,
      addedAt: now,
      lastFinishedAt: now,
      isResting: false,
      lastResult: null,
      lastPartnerId: null
    };
    entries.push(newPlayer);
    targetData.waitCounter = newPlayer.waitSeq;
    added.push(newPlayer);
  });

  if (added.length === 0) {
    showToast(`Player "${skipped[0]}" is already registered.`, "alert-triangle");
    return;
  }

  dom.newPlayerInput.value = "";
  dom.newPlayerInput.focus();

  syncQueue();
  saveState();
  renderAll();

  if (added.length === 1) {
    showToast(`Added "${added[0].name}" at back of line (#${added[0].waitSeq}).`, "check");
  } else {
    showToast(`Added ${added.length} players to Doubles queue.`, "check");
  }
}

function handleAddDoublesTeam() {
  let partnerA = dom.newPartnerAInput.value.trim();
  let partnerB = dom.newPartnerBInput.value.trim();

  if (partnerA && !partnerB && (partnerA.includes("/") || partnerA.includes("&") || partnerA.includes("+"))) {
    const parts = partnerA.split(/[/&+]/);
    partnerA = parts[0].trim();
    partnerB = parts.slice(1).join("/").trim();
  }

  if (!partnerA || !partnerB) {
    showToast("Please enter both Partner A and Partner B names.", "alert-triangle");
    return;
  }

  const teamName = `${partnerA} / ${partnerB}`;
  const entries = state.doubles.entries;
  const exists = entries.some(t => t.name.toLowerCase() === teamName.toLowerCase());
  if (exists) {
    showToast(`Team "${teamName}" is already registered.`, "alert-triangle");
    return;
  }

  const maxWait = entries.length > 0 ? Math.max(...entries.map(e => e.waitSeq || 0)) : 0;
  const now = Date.now();
  const newTeam = {
    id: "t_" + now + "_" + Math.random().toString(36).substr(2, 4),
    name: teamName,
    playerA: partnerA,
    playerB: partnerB,
    waitSeq: maxWait + 1,
    addedAt: now,
    lastFinishedAt: now,
    isResting: false
  };

  entries.push(newTeam);
  state.doubles.waitCounter = newTeam.waitSeq;

  dom.newPartnerAInput.value = "";
  dom.newPartnerBInput.value = "";
  dom.newPartnerAInput.focus();

  syncQueue();
  saveState();
  renderAll();

  showToast(`Added team "${teamName}" at back of line (#${newTeam.waitSeq}).`, "check");
}

function removeEntry(entryId) {
  const data = getActiveData();
  const entry = data.entries.find(e => e.id === entryId);
  if (!entry) return;

  const completedCount = data.matches.filter(m => m.isCompleted && getMatchParticipantIds(m).includes(entryId)).length;
  let msg = `Remove "${entry.name}"?`;
  if (completedCount > 0) {
    msg = `"${entry.name}" has completed ${completedCount} match(es). Removing will delete those match scores. Continue?`;
  }

  showConfirmDialog({
    title: isDoublesFixed() ? "Remove Team" : "Remove Player",
    message: msg,
    confirmText: "Remove",
    isDanger: true,
    onConfirm: () => {
      const snapshot = JSON.stringify(state);
      const entryName = entry.name;
      data.entries = data.entries.filter(e => e.id !== entryId);
      data.matches = data.matches.filter(m => !getMatchParticipantIds(m).includes(entryId));
      syncQueue();
      saveState();
      renderAll();
      showToast(`Removed "${entryName}"`, "trash", {
        undoAction: () => {
          state = JSON.parse(snapshot);
          saveState();
          renderAll();
          showToast(`Restored "${entryName}"`, "undo");
        },
        duration: 6000
      });
    }
  });
}

function togglePlayerRest(entryId) {
  const data = getActiveData();
  const entry = data.entries.find(e => e.id === entryId);
  if (!entry) return;

  entry.isResting = !entry.isResting;
  if (!entry.isResting) {
    const maxWait = Math.max(...data.entries.map(e => e.waitSeq || 0), 0);
    entry.waitSeq = maxWait + 1;
    entry.lastFinishedAt = Date.now();
    data.waitCounter = entry.waitSeq;
    showToast(`"${entry.name}" is back from rest at back of queue.`, "play");
  } else {
    showToast(`"${entry.name}" is now resting. Skipped in queue.`, "pause");
  }

  syncQueue();
  saveState();
  renderAll();
}

function handleResetSession() {
  const catName = isDoublesMix() ? "Doubles (Shuffle Partners)" : isDoublesFixed() ? "Doubles (Fixed Teams)" : "Singles";
  showConfirmDialog({
    title: "Reset Session",
    message: `Reset ${catName} session? This will clear all match records and restart the queue, keeping your roster intact.`,
    confirmText: "Reset Session",
    isDanger: true,
    onConfirm: () => {
      const snapshot = JSON.stringify(state);
      const data = getActiveData();
      data.matches = [];
      data.matchCounter = 0;
      data.waitCounter = data.entries.length;
      if (isDoublesMix()) data.partnerShuffleSeed = 0;
      const now = Date.now();
      data.entries.forEach((e, idx) => {
        e.waitSeq = idx + 1;
        e.lastFinishedAt = now;
        if ("lastResult" in e) e.lastResult = null;
        if ("lastPartnerId" in e) e.lastPartnerId = null;
      });

      syncQueue();
      saveState();
      renderAll();
      showToast("Session reset. Match history cleared, roster kept.", "broom", {
        undoAction: () => {
          state = JSON.parse(snapshot);
          saveState();
          renderAll();
          showToast("Session reset undone", "undo");
        },
        duration: 6000
      });
    }
  });
}

// --- MANUAL QUEUE, BUMP & PARTNER SHUFFLE CONTROLS ---
function handleBumpPlayer(entryId, direction) {
  const data = getActiveData();
  const active = data.entries.filter(e => !e.isResting).sort((a, b) => (a.waitSeq || 0) - (b.waitSeq || 0));
  const idx = active.findIndex(e => e.id === entryId);
  if (idx === -1) return;

  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= active.length) return;

  const current = active[idx];
  const target = active[targetIdx];

  const temp = current.waitSeq;
  current.waitSeq = target.waitSeq;
  target.waitSeq = temp;

  syncQueue();
  saveState();
  renderAll();
  showToast(`Bumped "${current.name}" ${direction < 0 ? 'forward' : 'back'} in line.`, "list");
}

function handlePlayFirstEntry(entryId) {
  const data = getActiveData();
  const entry = data.entries.find(e => e.id === entryId);
  if (!entry || entry.isResting) return;

  const minSeq = Math.min(...data.entries.filter(e => !e.isResting).map(e => e.waitSeq || 0), 1);
  entry.waitSeq = minSeq - 1;

  syncQueue();
  saveState();
  renderAll();
  showToast(`"${entry.name}" is now at the front of the queue.`, "play");
}

function handlePlayFirst(matchId) {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === matchId);
  if (!match) return;

  if (isMixMatch(match)) {
    const ids = getMatchParticipantIds(match);
    const players = ids.map(id => getEntry(id)).filter(Boolean);
    if (players.length < 4) return;

    const minSeq = Math.min(...data.entries.filter(e => !e.isResting).map(e => e.waitSeq || 0), 1);
    players.forEach((p, idx) => {
      p.waitSeq = minSeq - (4 - idx);
    });

    const live = data.matches.find(m => !m.isCompleted);
    if (live && live.id !== match.id && live.score1 === 0 && live.score2 === 0) {
      live.teamA = [...match.teamA];
      live.teamB = [...match.teamB];
      live.id = `dm_${live.teamA[0]}_${live.teamA[1]}_${live.teamB[0]}_${live.teamB[1]}_${Date.now()}`;
    }

    syncQueue();
    saveState();
    renderAll();
    showToast(`${getMatchSideName(match, "A")} vs ${getMatchSideName(match, "B")} is now playing on Table 1.`, "play");
    return;
  }

  const p1 = getEntry(match.p1Id);
  const p2 = getEntry(match.p2Id);
  if (!p1 || !p2) return;

  const minSeq = Math.min(...data.entries.filter(e => !e.isResting).map(e => e.waitSeq || 0), 1);
  p1.waitSeq = minSeq - 2;
  p2.waitSeq = minSeq - 1;

  const live = data.matches.find(m => !m.isCompleted);
  if (live && live.score1 === 0 && live.score2 === 0) {
    data.matches = data.matches.filter(m => m.id !== live.id);
  }

  syncQueue();
  saveState();
  renderAll();
  showToast(`${p1.name} vs ${p2.name} is now playing on Table 1.`, "play");
}

function handleShuffleMatchPartners(matchId) {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === matchId);
  if (!match || !isMixMatch(match) || match.isCompleted) return;

  // Cycle the 4 players through the 3 unique 2v2 partner pairings:
  // (a1, a2) vs (b1, b2) -> (a1, b1) vs (a2, b2) -> (a1, b2) vs (b1, a2) -> back to start
  const [a1, a2] = match.teamA;
  const [b1, b2] = match.teamB;
  match.teamA = [a1, b1];
  match.teamB = [b2, a2];
  match.score1 = 0;
  match.score2 = 0;

  if (!match.isPreview) {
    syncQueue();
  }
  saveState();
  renderAll();
  showToast(`Shuffled partners: ${getMatchSideName(match, "A")} vs ${getMatchSideName(match, "B")}`, "shuffle");
}

function handleMoveQueue(matchId, direction) {
  const data = getActiveData();
  const pending = data.matches.filter(m => !m.isCompleted);
  const idx = pending.findIndex(m => m.id === matchId);
  if (idx <= 0 && direction < 0) return;
  if (idx === -1) return;

  const targetIdx = idx + direction;
  if (targetIdx < 1 || targetIdx >= pending.length) return;

  const matchA = pending[idx];
  const matchB = pending[targetIdx];

  const pA1 = getEntry(matchA.p1Id);
  const pA2 = getEntry(matchA.p2Id);
  const pB1 = getEntry(matchB.p1Id);
  const pB2 = getEntry(matchB.p2Id);

  if (pA1 && pA2 && pB1 && pB2) {
    const minA = Math.min(pA1.waitSeq, pA2.waitSeq);
    const maxA = Math.max(pA1.waitSeq, pA2.waitSeq);
    const minB = Math.min(pB1.waitSeq, pB2.waitSeq);
    const maxB = Math.max(pB1.waitSeq, pB2.waitSeq);

    pA1.waitSeq = minB;
    pA2.waitSeq = maxB;
    pB1.waitSeq = minA;
    pB2.waitSeq = maxA;

    syncQueue();
    saveState();
    renderMatchups();
    showToast("Reordered Table 1 Queue.", "list");
  }
}

// =========================================================================
// DRAG-TO-REORDER ENGINE (POINTER EVENTS & ACCESSIBILITY)
// =========================================================================
let activeDragSession = null;

function handleReorderQueue(matchId, newIndex) {
  const snapshot = JSON.stringify(state);
  const data = getActiveData();
  const pending = data.matches.filter(m => !m.isCompleted);
  let curIdx = pending.findIndex(m => String(m.id) === String(matchId));
  if (curIdx === -1) return;

  const targetIdx = Math.max(2, Math.min(newIndex, pending.length - 1));
  if (curIdx === targetIdx) return;

  const curMatch = pending[curIdx];
  const matchNum = curMatch ? curMatch.matchNum : "";

  const step = targetIdx > curIdx ? 1 : -1;
  while (curIdx !== targetIdx) {
    const nextIdx = curIdx + step;
    const matchA = pending[curIdx];
    const matchB = pending[nextIdx];

    if (isMixMatch(matchA) && isMixMatch(matchB)) {
      const idsA = getMatchParticipantIds(matchA);
      const idsB = getMatchParticipantIds(matchB);
      const uniqueA = idsA.filter(id => !idsB.includes(id)).map(id => getEntry(id)).filter(Boolean);
      const uniqueB = idsB.filter(id => !idsA.includes(id)).map(id => getEntry(id)).filter(Boolean);
      const count = Math.min(uniqueA.length, uniqueB.length);
      for (let k = 0; k < count; k++) {
        const tmp = uniqueA[k].waitSeq;
        uniqueA[k].waitSeq = uniqueB[k].waitSeq;
        uniqueB[k].waitSeq = tmp;
      }
    } else {
      const pA1 = getEntry(matchA.p1Id);
      const pA2 = getEntry(matchA.p2Id);
      const pB1 = getEntry(matchB.p1Id);
      const pB2 = getEntry(matchB.p2Id);
      if (pA1 && pA2 && pB1 && pB2) {
        const minA = Math.min(pA1.waitSeq, pA2.waitSeq);
        const maxA = Math.max(pA1.waitSeq, pA2.waitSeq);
        const minB = Math.min(pB1.waitSeq, pB2.waitSeq);
        const maxB = Math.max(pB1.waitSeq, pB2.waitSeq);

        if (pA1.waitSeq <= pA2.waitSeq) {
          pA1.waitSeq = minB;
          pA2.waitSeq = maxB;
        } else {
          pA1.waitSeq = maxB;
          pA2.waitSeq = minB;
        }
        if (pB1.waitSeq <= pB2.waitSeq) {
          pB1.waitSeq = minA;
          pB2.waitSeq = maxA;
        } else {
          pB1.waitSeq = maxA;
          pB2.waitSeq = minA;
        }
      }
    }

    const temp = pending[curIdx];
    pending[curIdx] = pending[nextIdx];
    pending[nextIdx] = temp;
    curIdx = nextIdx;
  }

  syncQueue();
  saveState();
  renderAll();

  showToast(`Moved Match #${matchNum} to position ${targetIdx + 1}`, "list", {
    undoAction: () => {
      state = JSON.parse(snapshot);
      saveState();
      renderAll();
      showToast("Reorder undone", "undo");
    },
    duration: 6000
  });
}

function handleReorderPlayer(entryId, newIndex) {
  const snapshot = JSON.stringify(state);
  const data = getActiveData();
  const active = data.entries.filter(e => !e.isResting).sort((a, b) => (a.waitSeq || 0) - (b.waitSeq || 0));
  let curIdx = active.findIndex(e => String(e.id) === String(entryId));
  if (curIdx === -1) return;

  const targetIdx = Math.max(0, Math.min(newIndex, active.length - 1));
  if (curIdx === targetIdx) return;

  const movedEntry = active[curIdx];
  const entryName = movedEntry ? movedEntry.name : "";

  const step = targetIdx > curIdx ? 1 : -1;
  while (curIdx !== targetIdx) {
    const nextIdx = curIdx + step;
    const current = active[curIdx];
    const target = active[nextIdx];

    const temp = current.waitSeq;
    current.waitSeq = target.waitSeq;
    target.waitSeq = temp;

    active[curIdx] = target;
    active[nextIdx] = current;
    curIdx = nextIdx;
  }

  syncQueue();
  saveState();
  renderAll();

  showToast(`Moved "${entryName}" to #${targetIdx + 1} in wait line`, "list", {
    undoAction: () => {
      state = JSON.parse(snapshot);
      saveState();
      renderAll();
      showToast("Roster reorder undone", "undo");
    },
    duration: 6000
  });
}

function makeSortable(container, itemSelector, handleSelector, onReorder) {
  if (!container) return;

  const allItems = Array.from(container.querySelectorAll(itemSelector));

  allItems.forEach(item => {
    const handle = item.querySelector(handleSelector);
    if (!handle || item.dataset.locked === "true") return;

    handle.addEventListener("pointerdown", onPointerDown);
    handle.addEventListener("keydown", onKeyDown);
  });

  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const handle = e.currentTarget;
    const item = handle.closest(itemSelector);
    if (!item || item.dataset.locked === "true") return;

    e.preventDefault();
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}

    startPointerDrag(item, handle, e);
  }

  function startPointerDrag(item, handle, startEvent) {
    if (activeDragSession) {
      activeDragSession.cancel();
    }

    try { navigator.vibrate?.(10); } catch (err) {}

    const rect = item.getBoundingClientRect();
    const itemId = item.dataset.id;
    const minTargetIndex = parseInt(container.dataset.minDropIndex || "0", 10);
    const initialItems = Array.from(container.querySelectorAll(itemSelector));
    const initialIndex = initialItems.indexOf(item);
    const nextSibling = item.nextElementSibling;

    const avatar = item.cloneNode(true);
    avatar.className = item.className + " drag-avatar";
    avatar.style.left = `${rect.left}px`;
    avatar.style.top = `${rect.top}px`;
    avatar.style.width = `${rect.width}px`;
    avatar.style.height = `${rect.height}px`;
    avatar.style.margin = "0";
    document.body.appendChild(avatar);

    item.classList.add("drag-ghost");
    document.body.style.userSelect = "none";
    document.body.style.webkitUserSelect = "none";

    const pointerOffset = {
      x: startEvent.clientX - rect.left,
      y: startEvent.clientY - rect.top
    };

    const session = {
      cancel: () => {
        cleanup();
        avatar.remove();
        item.classList.remove("drag-ghost");
        if (nextSibling && nextSibling.parentNode === container) {
          container.insertBefore(item, nextSibling);
        } else {
          container.appendChild(item);
        }
      }
    };
    activeDragSession = session;

    function cleanup() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onWindowKeyDown);
      document.body.style.userSelect = "";
      document.body.style.webkitUserSelect = "";
      try { handle.releasePointerCapture(startEvent.pointerId); } catch (err) {}
      activeDragSession = null;
    }

    function onMove(e) {
      const left = e.clientX - pointerOffset.x;
      const top = e.clientY - pointerOffset.y;
      avatar.style.left = `${left}px`;
      avatar.style.top = `${top}px`;

      const edgeThreshold = 60;
      const speed = 12;
      if (e.clientY < edgeThreshold) {
        window.scrollBy({ top: -speed, behavior: "instant" });
      } else if (e.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy({ top: speed, behavior: "instant" });
      }
      if (container.scrollWidth > container.clientWidth) {
        const cRect = container.getBoundingClientRect();
        if (e.clientX < cRect.left + 40) {
          container.scrollLeft -= speed;
        } else if (e.clientX > cRect.right - 40) {
          container.scrollLeft += speed;
        }
      }

      const allCurrent = Array.from(container.querySelectorAll(itemSelector));
      const candidateCards = allCurrent.filter((c, idx) => {
        return c !== item && !c.classList.contains("drag-ghost") && c.dataset.locked !== "true" && idx >= minTargetIndex;
      });

      if (candidateCards.length === 0) return;

      let closestCard = null;
      let minDistance = Infinity;
      const ptrX = e.clientX;
      const ptrY = e.clientY;

      candidateCards.forEach(c => {
        const cr = c.getBoundingClientRect();
        const cx = cr.left + cr.width / 2;
        const cy = cr.top + cr.height / 2;
        const dist = Math.hypot(ptrX - cx, ptrY - cy);
        if (dist < minDistance) {
          minDistance = dist;
          closestCard = c;
        }
      });

      if (closestCard) {
        const cr = closestCard.getBoundingClientRect();
        const isHorizontal = container.classList.contains("roster-chips-container") || container.scrollWidth > container.clientWidth;
        const isAfter = isHorizontal
          ? (ptrX > cr.left + cr.width / 2)
          : (ptrY > cr.top + cr.height / 2);

        if (isAfter) {
          closestCard.after(item);
        } else {
          closestCard.before(item);
        }
      }
    }

    function onUp() {
      cleanup();
      try { navigator.vibrate?.(10); } catch (err) {}
      avatar.remove();
      item.classList.remove("drag-ghost");
      item.classList.add("drag-drop-settle");
      setTimeout(() => item.classList.remove("drag-drop-settle"), 220);

      if (!localStorage.getItem("spinrobin_drag_hint_dismissed")) {
        localStorage.setItem("spinrobin_drag_hint_dismissed", "1");
        document.getElementById("dragHintBanner")?.remove();
      }

      const finalItems = Array.from(container.querySelectorAll(itemSelector));
      const finalIndex = finalItems.indexOf(item);

      if (finalIndex !== initialIndex && finalIndex >= minTargetIndex) {
        onReorder(itemId, initialIndex, finalIndex);
      }
    }

    function onCancel() {
      session.cancel();
    }

    function onWindowKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        session.cancel();
      }
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onWindowKeyDown);
  }

  function onKeyDown(e) {
    const handle = e.currentTarget;
    const item = handle.closest(itemSelector);
    if (!item || item.dataset.locked === "true") return;

    const minTargetIndex = parseInt(container.dataset.minDropIndex || "0", 10);
    const items = Array.from(container.querySelectorAll(itemSelector));
    const curIdx = items.indexOf(item);
    const label = handle.getAttribute("aria-label") || "Item";

    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!item.classList.contains("is-keyboard-grabbed")) {
        items.forEach(el => el.classList.remove("is-keyboard-grabbed"));
        item.classList.add("is-keyboard-grabbed");
        item.dataset.initialKeyboardIndex = curIdx;
        try { navigator.vibrate?.(10); } catch (err) {}
        announceA11y(`Picked up ${label}. Position ${curIdx + 1} of ${items.length}. Use arrow keys to reorder, Space to drop, Escape to cancel.`);
      } else {
        item.classList.remove("is-keyboard-grabbed");
        try { navigator.vibrate?.(10); } catch (err) {}
        announceA11y(`Dropped ${label} at position ${curIdx + 1} of ${items.length}.`);
        const fromIdx = parseInt(item.dataset.initialKeyboardIndex || `${curIdx}`, 10);
        if (fromIdx !== curIdx) {
          onReorder(item.dataset.id, fromIdx, curIdx);
        }
      }
    } else if (item.classList.contains("is-keyboard-grabbed")) {
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        const targetIdx = Math.max(minTargetIndex, curIdx - 1);
        if (targetIdx !== curIdx) {
          const targetItem = items[targetIdx];
          targetItem.before(item);
          handle.focus();
          try { navigator.vibrate?.(10); } catch (err) {}
          announceA11y(`Moved to position ${targetIdx + 1} of ${items.length}.`);
        }
      } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        const targetIdx = Math.min(items.length - 1, curIdx + 1);
        if (targetIdx !== curIdx) {
          const targetItem = items[targetIdx];
          targetItem.after(item);
          handle.focus();
          try { navigator.vibrate?.(10); } catch (err) {}
          announceA11y(`Moved to position ${targetIdx + 1} of ${items.length}.`);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        item.classList.remove("is-keyboard-grabbed");
        announceA11y("Reorder cancelled.");
        renderAll();
      }
    }
  }
}

function handleShuffleQueue() {
  const data = getActiveData();
  const live = data.matches.find(m => !m.isCompleted);
  const liveIds = new Set(getMatchParticipantIds(live));

  const waiting = data.entries.filter(e => !e.isResting && !liveIds.has(e.id));

  if (isDoublesMix()) {
    data.partnerShuffleSeed = ((data.partnerShuffleSeed || 0) + 1) % 3;

    if (waiting.length >= 2) {
      const seqs = waiting.map(e => e.waitSeq).sort((a, b) => a - b);
      for (let i = seqs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [seqs[i], seqs[j]] = [seqs[j], seqs[i]];
      }
      waiting.forEach((e, idx) => {
        e.waitSeq = seqs[idx];
      });
    } else if (live && isMixMatch(live) && live.score1 === 0 && live.score2 === 0) {
      // With 4 or 5 active players, shuffle the unstarted live partners directly
      const [a1, a2] = live.teamA;
      const [b1, b2] = live.teamB;
      live.teamA = [a1, b1];
      live.teamB = [b2, a2];
    }

    syncQueue();
    saveState();
    renderAll();
    showToast("Shuffled partners and waiting queue.", "shuffle");
    return;
  }

  if (waiting.length < 2) {
    showToast("Not enough waiting players to shuffle.", "info");
    return;
  }

  const seqs = waiting.map(e => e.waitSeq).sort((a, b) => a - b);
  for (let i = seqs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [seqs[i], seqs[j]] = [seqs[j], seqs[i]];
  }

  waiting.forEach((e, idx) => {
    e.waitSeq = seqs[idx];
  });

  syncQueue();
  saveState();
  renderAll();
  showToast("Shuffled waiting line order.", "shuffle");
}

function handleSwapSides(matchId) {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === matchId);
  if (!match) return;

  if (isMixMatch(match)) {
    const tempTeam = match.teamA;
    match.teamA = match.teamB;
    match.teamB = tempTeam;
  } else {
    const tempP1 = match.p1Id;
    match.p1Id = match.p2Id;
    match.p2Id = tempP1;
  }

  const tempScore = match.score1;
  match.score1 = match.score2;
  match.score2 = tempScore;

  saveState();
  renderMatchups();
  renderStats();
  showToast("Swapped Table Side A and B.", "swap");
}

function handleSwapPartnersInTeam(teamId) {
  const team = state.doubles.entries.find(t => t.id === teamId);
  if (!team) return;

  const temp = team.playerA;
  team.playerA = team.playerB;
  team.playerB = temp;
  team.name = `${team.playerA} / ${team.playerB}`;

  saveState();
  renderAll();
  showToast(`Swapped partners. Now: "${team.name}"`, "swap");
}

// --- MATCH REBALANCING & PLAYER SWAPPING ---
function tradePlayerInMatch(sourceMatchId, playerToReplaceId, targetPlayerId) {
  const data = getActiveData();
  const sourceMatch = data.matches.find(m => m.id === sourceMatchId);
  if (!sourceMatch) return false;

  const oldPlayer = getEntry(playerToReplaceId);
  const targetPlayer = getEntry(targetPlayerId);
  if (!oldPlayer || !targetPlayer) return false;

  if (isMixMatch(sourceMatch)) {
    const allIds = getMatchParticipantIds(sourceMatch);
    const bothInSameMatch = allIds.includes(playerToReplaceId) && allIds.includes(targetPlayerId);

    if (bothInSameMatch) {
      const swapIds = (arr) => arr.map(id =>
        id === playerToReplaceId ? targetPlayerId : id === targetPlayerId ? playerToReplaceId : id
      );
      sourceMatch.teamA = swapIds(sourceMatch.teamA);
      sourceMatch.teamB = swapIds(sourceMatch.teamB);
      sourceMatch.score1 = 0;
      sourceMatch.score2 = 0;
      sourceMatch.isCompleted = false;
      sourceMatch.winnerSide = null;

      if (!sourceMatch.isPreview) {
        syncQueue();
      }
      saveState();
      renderAll();

      showToast(`Swapped "${oldPlayer.name}" with "${targetPlayer.name}". Match is now ${getMatchSideName(sourceMatch, "A")} vs ${getMatchSideName(sourceMatch, "B")}.`, "swap");
      return true;
    }

    const replaceInMixMatch = (m, fromId, toId) => {
      const idxA = m.teamA.indexOf(fromId);
      if (idxA !== -1) { m.teamA[idxA] = toId; return true; }
      const idxB = m.teamB.indexOf(fromId);
      if (idxB !== -1) { m.teamB[idxB] = toId; return true; }
      return false;
    };

    if (targetPlayer.isResting) {
      targetPlayer.isResting = false;
    }

    const otherMatch = data.matches.find(m => !m.isCompleted && m.id !== sourceMatchId && getMatchParticipantIds(m).includes(targetPlayerId));
    replaceInMixMatch(sourceMatch, playerToReplaceId, targetPlayerId);
    sourceMatch.score1 = 0; sourceMatch.score2 = 0; sourceMatch.isCompleted = false; sourceMatch.winnerSide = null;

    if (otherMatch && isMixMatch(otherMatch)) {
      replaceInMixMatch(otherMatch, targetPlayerId, playerToReplaceId);
      otherMatch.score1 = 0; otherMatch.score2 = 0; otherMatch.isCompleted = false; otherMatch.winnerSide = null;
    }

    const tempSeq = oldPlayer.waitSeq;
    oldPlayer.waitSeq = targetPlayer.waitSeq;
    targetPlayer.waitSeq = tempSeq;

    if (!sourceMatch.isPreview) {
      syncQueue();
    }
    saveState();
    renderAll();

    showToast(`Swapped "${oldPlayer.name}" with "${targetPlayer.name}". Match is now ${getMatchSideName(sourceMatch, "A")} vs ${getMatchSideName(sourceMatch, "B")}.`, "swap");
    return true;
  }

  const otherMatch = data.matches.find(m => !m.isCompleted && m.id !== sourceMatchId && (m.p1Id === targetPlayerId || m.p2Id === targetPlayerId));

  if (otherMatch) {
    if (sourceMatch.p1Id === playerToReplaceId) {
      sourceMatch.p1Id = targetPlayerId;
    } else {
      sourceMatch.p2Id = targetPlayerId;
    }

    if (otherMatch.p1Id === targetPlayerId) {
      otherMatch.p1Id = playerToReplaceId;
    } else {
      otherMatch.p2Id = playerToReplaceId;
    }

    sourceMatch.score1 = 0; sourceMatch.score2 = 0; sourceMatch.isCompleted = false; sourceMatch.winnerId = null;
    otherMatch.score1 = 0; otherMatch.score2 = 0; otherMatch.isCompleted = false; otherMatch.winnerId = null;
  } else {
    if (sourceMatch.p1Id === playerToReplaceId) {
      sourceMatch.p1Id = targetPlayerId;
    } else {
      sourceMatch.p2Id = targetPlayerId;
    }
    sourceMatch.score1 = 0; sourceMatch.score2 = 0; sourceMatch.isCompleted = false; sourceMatch.winnerId = null;
  }

  const tempSeq = oldPlayer.waitSeq;
  oldPlayer.waitSeq = targetPlayer.waitSeq;
  targetPlayer.waitSeq = tempSeq;

  saveState();
  renderAll();

  const newP1 = getEntry(sourceMatch.p1Id);
  const newP2 = getEntry(sourceMatch.p2Id);
  showToast(`Swapped "${oldPlayer.name}" with "${targetPlayer.name}". Match is now ${newP1?.name} vs ${newP2?.name}.`, "swap");
  return true;
}

function getSlotPlayerId(match, slot) {
  if (!match) return null;
  if (isMixMatch(match)) {
    if (slot === 1) return match.teamA[0];
    if (slot === 2) return match.teamA[1];
    if (slot === 3) return match.teamB[0];
    return match.teamB[1];
  }
  return slot === 1 ? match.p1Id : match.p2Id;
}

function openTradeModal(matchId, preselectSlot = 2) {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === matchId);
  if (!match) return;

  if (match.isCompleted) {
    showToast("Cannot swap players in a completed match. Clear result first.", "alert-triangle");
    return;
  }

  lastModalTrigger = document.activeElement;
  state.tradingMatchId = matchId;
  state.tradingSlot = preselectSlot;

  dom.tradeModalTitle.innerHTML = `${icon("swap", "", "md")}<span>Rebalance Match #${match.matchNum}</span>`;

  const manualLabel = dom.tradeModal?.querySelector(".manual-trade-label");

  if (isMixMatch(match)) {
    dom.tradeTargetSelectorGroup.classList.add("is-doubles-mix");
    if (manualLabel) {
      manualLabel.textContent = "Swap with another player in this match or roster";
    }
    const sideASlots = [
      { slot: 1, id: match.teamA[0], side: "A1" },
      { slot: 2, id: match.teamA[1], side: "A2" }
    ];
    const sideBSlots = [
      { slot: 3, id: match.teamB[0], side: "B1" },
      { slot: 4, id: match.teamB[1], side: "B2" }
    ];
    const renderSlotBtn = (s) => {
      const name = getEntry(s.id)?.name || s.side;
      return `<button type="button" class="btn btn-sm ${state.tradingSlot === s.slot ? 'btn-primary' : ''}" data-slot="${s.slot}" id="btnSelectReplaceP${s.slot}">
        Replace ${escapeHtml(name)}
      </button>`;
    };

    dom.tradeTargetSelectorGroup.innerHTML = `
      <div class="trade-side-group">
        <div class="trade-side-heading">Side A</div>
        <div class="trade-side-buttons">${sideASlots.map(renderSlotBtn).join("")}</div>
      </div>
      <div class="trade-side-group">
        <div class="trade-side-heading">Side B</div>
        <div class="trade-side-buttons">${sideBSlots.map(renderSlotBtn).join("")}</div>
      </div>
    `;

    dom.tradeTargetSelectorGroup.querySelectorAll("button[data-slot]").forEach(btn => {
      btn.addEventListener("click", (e) => {
        state.tradingSlot = parseInt(e.currentTarget.dataset.slot, 10);
        updateTradeSelectorHighlight();
        renderTradeModalCandidates();
      });
    });
  } else {
    dom.tradeTargetSelectorGroup.classList.remove("is-doubles-mix");
    if (manualLabel) {
      manualLabel.textContent = "Swap with anyone in roster";
    }
    const p1 = getEntry(match.p1Id);
    const p2 = getEntry(match.p2Id);

    dom.tradeTargetSelectorGroup.innerHTML = `
      <button type="button" class="btn btn-sm ${state.tradingSlot === 1 ? 'btn-primary' : ''} flex-1" data-slot="1" id="btnSelectReplaceP1">
        Replace ${escapeHtml(p1?.name || 'Player 1')}
      </button>
      <button type="button" class="btn btn-sm ${state.tradingSlot === 2 ? 'btn-primary' : ''} flex-1" data-slot="2" id="btnSelectReplaceP2">
        Replace ${escapeHtml(p2?.name || 'Player 2')}
      </button>
    `;

    dom.tradeTargetSelectorGroup.querySelector("#btnSelectReplaceP1").addEventListener("click", () => {
      state.tradingSlot = 1;
      updateTradeSelectorHighlight();
      renderTradeModalCandidates();
    });

    dom.tradeTargetSelectorGroup.querySelector("#btnSelectReplaceP2").addEventListener("click", () => {
      state.tradingSlot = 2;
      updateTradeSelectorHighlight();
      renderTradeModalCandidates();
    });
  }

  renderTradeModalCandidates();
  dom.tradeModal.style.display = "flex";
  if (dom.tradeManualSelect) dom.tradeManualSelect.focus();
}

function updateTradeSelectorHighlight() {
  dom.tradeTargetSelectorGroup.querySelectorAll("button[data-slot]").forEach(btn => {
    const s = parseInt(btn.dataset.slot, 10);
    btn.classList.toggle("btn-primary", state.tradingSlot === s);
  });
}

function renderTradeModalCandidates() {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === state.tradingMatchId);
  if (!match) return;

  const inThisMatchIds = new Set(getMatchParticipantIds(match));

  if (dom.tradeCandidatesContainer) {
    dom.tradeCandidatesContainer.innerHTML = "";
  }

  dom.tradeManualSelect.innerHTML = "";

  if (isMixMatch(match)) {
    const playerToReplaceId = getSlotPlayerId(match, state.tradingSlot);
    const onTeamA = match.teamA.includes(playerToReplaceId);
    const partnerId = onTeamA
      ? match.teamA.find(id => id !== playerToReplaceId)
      : match.teamB.find(id => id !== playerToReplaceId);
    const partnerName = getEntry(partnerId)?.name || "";
    const oppositeSideIds = onTeamA ? match.teamB : match.teamA;
    const oppositeSideLabel = onTeamA ? "Side B" : "Side A";

    const inMatchGroup = document.createElement("optgroup");
    inMatchGroup.label = "Switch partners in this match";

    oppositeSideIds.forEach(oppId => {
      const cand = getEntry(oppId);
      if (!cand) return;
      const opt = document.createElement("option");
      opt.value = cand.id;
      opt.textContent = partnerName
        ? `${cand.name} (${oppositeSideLabel} - partner with ${partnerName})`
        : `${cand.name} (${oppositeSideLabel})`;
      inMatchGroup.appendChild(opt);
    });

    if (inMatchGroup.children.length > 0) {
      dom.tradeManualSelect.appendChild(inMatchGroup);
    }

    const rosterCandidates = data.entries.filter(e => !inThisMatchIds.has(e.id));
    if (rosterCandidates.length > 0) {
      const rosterGroup = document.createElement("optgroup");
      rosterGroup.label = "Swap with roster / queue";

      rosterCandidates.forEach(cand => {
        const opt = document.createElement("option");
        opt.value = cand.id;
        const inMatch = data.matches.find(m => !m.isCompleted && m.id !== match.id && getMatchParticipantIds(m).includes(cand.id));
        let statusTag = "";
        if (cand.isResting) {
          statusTag = " (Resting)";
        } else if (inMatch) {
          statusTag = ` (In Match #${inMatch.matchNum})`;
        } else {
          statusTag = " (Waiting in queue)";
        }
        opt.textContent = `${cand.name}${statusTag}`;
        rosterGroup.appendChild(opt);
      });

      dom.tradeManualSelect.appendChild(rosterGroup);
    }

    if (dom.tradeManualSelect.options.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No participants available to swap";
      dom.tradeManualSelect.appendChild(opt);
      if (dom.btnExecuteManualTrade) dom.btnExecuteManualTrade.disabled = true;
    } else {
      if (dom.btnExecuteManualTrade) dom.btnExecuteManualTrade.disabled = false;
    }
    return;
  }

  const eligibleCandidates = data.entries.filter(e => !inThisMatchIds.has(e.id));

  if (eligibleCandidates.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No other participants in roster to trade with";
    dom.tradeManualSelect.appendChild(opt);
    if (dom.btnExecuteManualTrade) dom.btnExecuteManualTrade.disabled = true;
  } else {
    if (dom.btnExecuteManualTrade) dom.btnExecuteManualTrade.disabled = false;
    eligibleCandidates.forEach(cand => {
      const opt = document.createElement("option");
      opt.value = cand.id;
      const inMatch = data.matches.find(m => !m.isCompleted && m.id !== match.id && getMatchParticipantIds(m).includes(cand.id));
      let statusTag = "";
      if (cand.isResting) {
        statusTag = " (Resting)";
      } else if (inMatch) {
        statusTag = ` (In Match #${inMatch.matchNum})`;
      } else {
        statusTag = " (Waiting in queue)";
      }
      opt.textContent = `${cand.name}${statusTag}`;
      dom.tradeManualSelect.appendChild(opt);
    });
  }
}

function handleExecuteManualTrade() {
  if (!state.tradingMatchId) return;
  const data = getActiveData();
  const match = data.matches.find(m => m.id === state.tradingMatchId);
  if (!match) return;

  const playerToReplaceId = getSlotPlayerId(match, state.tradingSlot);
  const targetId = dom.tradeManualSelect.value;
  if (!targetId || !playerToReplaceId) return;

  tradePlayerInMatch(match.id, playerToReplaceId, targetId);
  closeTradeModal();
}

function closeTradeModal() {
  if (dom.tradeModal && dom.tradeModal.style.display !== "none") {
    dom.tradeModal.style.display = "none";
    restoreTriggerFocus();
  }
  state.tradingMatchId = null;
}

// --- EDIT PARTICIPANT MODAL ---
function openEditModal(entryId) {
  const data = getActiveData();
  const entry = data.entries.find(e => e.id === entryId);
  if (!entry) return;

  lastModalTrigger = document.activeElement;
  state.editingEntryId = entryId;
  const fixedDoubles = isDoublesFixed();

  dom.modalTitle.innerHTML = `${icon("edit", "", "md")}<span>${fixedDoubles ? "Edit / Switch Doubles Team" : "Edit Player Name"}</span>`;
  dom.modalSinglesFields.style.display = fixedDoubles ? "none" : "block";
  dom.modalDoublesFields.style.display = fixedDoubles ? "flex" : "none";

  if (!fixedDoubles) {
    dom.editPlayerNameInput.value = entry.name;
    dom.editModal.style.display = "flex";
    dom.editPlayerNameInput.focus();
    dom.editPlayerNameInput.select();
  } else {
    dom.editPartnerAInput.value = entry.playerA || "";
    dom.editPartnerBInput.value = entry.playerB || "";

    dom.modalSwapTargetTeam.innerHTML = "";
    const otherTeams = data.entries.filter(t => t.id !== entryId);
    if (otherTeams.length === 0) {
      dom.modalSwapTargetTeam.innerHTML = '<option value="">No other teams</option>';
      dom.btnExecuteTeamSwap.disabled = true;
    } else {
      dom.btnExecuteTeamSwap.disabled = false;
      otherTeams.forEach(t => {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.name;
        dom.modalSwapTargetTeam.appendChild(opt);
      });
    }

    dom.editModal.style.display = "flex";
    dom.editPartnerAInput.focus();
  }
}

function closeEditModal() {
  if (dom.editModal && dom.editModal.style.display !== "none") {
    dom.editModal.style.display = "none";
    restoreTriggerFocus();
  }
  state.editingEntryId = null;
}

function handleSaveParticipantEdit() {
  if (!state.editingEntryId) return;
  const data = getActiveData();
  const entry = data.entries.find(e => e.id === state.editingEntryId);
  if (!entry) return;

  if (!isDoublesFixed()) {
    const newName = dom.editPlayerNameInput.value.trim();
    if (!newName) return;
    const exists = data.entries.some(p => p.id !== entry.id && p.name.toLowerCase() === newName.toLowerCase());
    if (exists) {
      showToast(`Another player is already named "${newName}".`, "alert-triangle");
      return;
    }
    const oldName = entry.name;
    entry.name = newName;
    closeEditModal();
    saveState();
    renderAll();
    showToast(`Renamed "${oldName}" to "${newName}"`, "edit");
  } else {
    const pA = dom.editPartnerAInput.value.trim();
    const pB = dom.editPartnerBInput.value.trim();
    if (!pA || !pB) {
      showToast("Both Partner A and B must have names.", "alert-triangle");
      return;
    }
    const newTeamName = `${pA} / ${pB}`;
    const exists = data.entries.some(t => t.id !== entry.id && t.name.toLowerCase() === newTeamName.toLowerCase());
    if (exists) {
      showToast(`Another team is already named "${newTeamName}".`, "alert-triangle");
      return;
    }
    const oldName = entry.name;
    entry.playerA = pA;
    entry.playerB = pB;
    entry.name = newTeamName;
    closeEditModal();
    saveState();
    renderAll();
    showToast(`Updated team "${oldName}" to "${newTeamName}"`, "edit");
  }
}

function handleModalSwapPartnersInTeam() {
  const a = dom.editPartnerAInput.value.trim();
  const b = dom.editPartnerBInput.value.trim();
  dom.editPartnerAInput.value = b;
  dom.editPartnerBInput.value = a;
  showToast("Flipped Partner A and Partner B.", "swap");
}

function handleModalExecuteTeamSwap() {
  if (!state.editingEntryId) return;
  const targetTeamId = dom.modalSwapTargetTeam.value;
  if (!targetTeamId) return;

  const team1 = state.doubles.entries.find(t => t.id === state.editingEntryId);
  const team2 = state.doubles.entries.find(t => t.id === targetTeamId);
  if (!team1 || !team2) return;

  const pick1 = dom.modalSwapPlayerPick.value;
  const pick2 = dom.modalSwapTargetPartner.value;

  const playerFromTeam1 = pick1 === "A" ? team1.playerA : team1.playerB;
  const playerFromTeam2 = pick2 === "A" ? team2.playerA : team2.playerB;

  if (pick1 === "A") team1.playerA = playerFromTeam2;
  else team1.playerB = playerFromTeam2;

  if (pick2 === "A") team2.playerA = playerFromTeam1;
  else team2.playerB = playerFromTeam1;

  team1.name = `${team1.playerA} / ${team1.playerB}`;
  team2.name = `${team2.playerA} / ${team2.playerB}`;

  closeEditModal();
  saveState();
  renderAll();
  showToast(`Swapped "${playerFromTeam1}" with "${playerFromTeam2}".`, "swap");
}

// --- MATCH SCORING (ENDLESS TABLE 1 QUEUE) ---
function recordScore(matchId, p1Score, p2Score, explicitWinnerId = null) {
  const data = getActiveData();
  const match = data.matches.find(m => String(m.id) === String(matchId));
  if (!match) return;

  const snapshot = JSON.stringify(state);

  if (isMixMatch(match)) {
    if (explicitWinnerId === "A" || explicitWinnerId === "B") {
      match.winnerSide = explicitWinnerId;
      match.isCompleted = true;
      match.completedAt = Date.now();
      match.isPreview = false;

      let s1 = Math.max(0, parseInt(p1Score !== undefined && p1Score !== null ? p1Score : match.score1, 10) || 0);
      let s2 = Math.max(0, parseInt(p2Score !== undefined && p2Score !== null ? p2Score : match.score2, 10) || 0);

      if (explicitWinnerId === "A") {
        if (s1 <= s2) s1 = s2 + 1;
      } else {
        if (s2 <= s1) s2 = s1 + 1;
      }

      match.score1 = s1;
      match.score2 = s2;

      // Winner-first, Loser-second ticket assignment (fairness cap in pickNextDoublesMixMatch ensures +-1 max gap)
      data.waitCounter = Math.max(...data.entries.map(e => e.waitSeq || 0), data.entries.length);
      const now = Date.now();
      const winners = explicitWinnerId === "A" ? match.teamA : match.teamB;
      const losers = explicitWinnerId === "A" ? match.teamB : match.teamA;

      winners.forEach((id, idx) => {
        const entry = getEntry(id);
        if (entry) {
          entry.waitSeq = ++data.waitCounter;
          entry.lastFinishedAt = now;
          entry.lastResult = "W";
          entry.lastPartnerId = winners[idx === 0 ? 1 : 0];
        }
      });

      losers.forEach((id, idx) => {
        const entry = getEntry(id);
        if (entry) {
          entry.waitSeq = ++data.waitCounter;
          entry.lastFinishedAt = now;
          entry.lastResult = "L";
          entry.lastPartnerId = losers[idx === 0 ? 1 : 0];
        }
      });

      syncQueue();
      saveState();
      renderAll();

      const liveCard = document.querySelector(".court-banner-live");
      if (liveCard) {
        liveCard.classList.remove("score-flash");
        void liveCard.offsetWidth;
        liveCard.classList.add("score-flash");
      }

      const winnerName = getMatchSideName(match, explicitWinnerId);
      const winningScore = explicitWinnerId === "A" ? s1 : s2;
      const losingScore = explicitWinnerId === "A" ? s2 : s1;

      const nextLive = data.matches.find(m => !m.isCompleted);
      let nextText = "";
      if (nextLive) {
        nextText = ` - Next: ${getMatchSideName(nextLive, "A")} vs ${getMatchSideName(nextLive, "B")}`;
      }

      showToast(`${winnerName} won ${winningScore}-${losingScore}${nextText}`, "trophy", {
        undoAction: () => {
          state = JSON.parse(snapshot);
          syncQueue();
          saveState();
          renderAll();
          showToast("Match result undone", "undo");
        },
        duration: 6000
      });
    } else {
      const s1 = Math.max(0, parseInt(p1Score, 10) || 0);
      const s2 = Math.max(0, parseInt(p2Score, 10) || 0);
      match.score1 = s1;
      match.score2 = s2;
      match.winnerSide = null;
      match.isCompleted = false;
      saveState();
    }
    return;
  }

  // Singles & Fixed Teams scoring (unchanged)
  if (explicitWinnerId) {
    match.winnerId = explicitWinnerId;
    match.isCompleted = true;
    match.completedAt = Date.now();

    let s1 = Math.max(0, parseInt(p1Score !== undefined && p1Score !== null ? p1Score : match.score1, 10) || 0);
    let s2 = Math.max(0, parseInt(p2Score !== undefined && p2Score !== null ? p2Score : match.score2, 10) || 0);

    if (explicitWinnerId === match.p1Id) {
      if (s1 <= s2) s1 = s2 + 1;
    } else {
      if (s2 <= s1) s2 = s1 + 1;
    }

    match.score1 = s1;
    match.score2 = s2;

    data.waitCounter = Math.max(...data.entries.map(e => e.waitSeq || 0), data.entries.length);
    const p1 = getEntry(match.p1Id);
    const p2 = getEntry(match.p2Id);
    const now = Date.now();
    if (p1) {
      p1.waitSeq = ++data.waitCounter;
      p1.lastFinishedAt = now;
    }
    if (p2) {
      p2.waitSeq = ++data.waitCounter;
      p2.lastFinishedAt = now;
    }

    syncQueue();
    saveState();
    renderAll();

    const liveCard = document.querySelector(".court-banner-live");
    if (liveCard) {
      liveCard.classList.remove("score-flash");
      void liveCard.offsetWidth;
      liveCard.classList.add("score-flash");
    }

    const winner = getEntry(explicitWinnerId);
    const winnerName = winner ? winner.name : "Winner";
    const winningScore = explicitWinnerId === match.p1Id ? s1 : s2;
    const losingScore = explicitWinnerId === match.p1Id ? s2 : s1;

    const nextLive = data.matches.find(m => !m.isCompleted);
    let nextText = "";
    if (nextLive) {
      const nP1 = getEntry(nextLive.p1Id);
      const nP2 = getEntry(nextLive.p2Id);
      if (nP1 && nP2) {
        nextText = ` - Next: ${nP1.name} vs ${nP2.name}`;
      }
    }

    showToast(`${winnerName} won ${winningScore}-${losingScore}${nextText}`, "trophy", {
      undoAction: () => {
        state = JSON.parse(snapshot);
        syncQueue();
        saveState();
        renderAll();
        showToast("Match result undone", "undo");
      },
      duration: 6000
    });

  } else {
    const s1 = Math.max(0, parseInt(p1Score, 10) || 0);
    const s2 = Math.max(0, parseInt(p2Score, 10) || 0);
    match.score1 = s1;
    match.score2 = s2;
    match.winnerId = null;
    match.isCompleted = false;

    saveState();
  }
}

function clearMatchScore(matchId) {
  const data = getActiveData();
  const match = data.matches.find(m => m.id === matchId);
  if (!match) return;

  const snapshot = JSON.stringify(state);

  match.winnerId = null;
  match.winnerSide = null;
  match.score1 = 0;
  match.score2 = 0;
  match.isCompleted = false;

  syncQueue();
  saveState();
  renderAll();
  showToast(`Cleared result for Match #${match.matchNum}`, "refresh", {
    undoAction: () => {
      state = JSON.parse(snapshot);
      saveState();
      renderAll();
      showToast("Match score restored", "undo");
    },
    duration: 6000
  });
}

// --- STREAK HELPER ---
function calculateStreak(entryId, matches) {
  const completed = matches.filter(m => m.isCompleted && getMatchParticipantIds(m).includes(entryId));
  if (completed.length === 0) return { html: "-", text: "-", cls: "streak-neutral" };

  let currentStreakType = null;
  let count = 0;

  for (let i = completed.length - 1; i >= 0; i--) {
    const m = completed[i];
    let isWin = false;
    if (isMixMatch(m)) {
      const onA = m.teamA.includes(entryId);
      isWin = (onA && m.winnerSide === "A") || (!onA && m.winnerSide === "B");
    } else {
      isWin = (m.winnerId === entryId);
    }
    const type = isWin ? "W" : "L";

    if (currentStreakType === null) {
      currentStreakType = type;
      count = 1;
    } else if (currentStreakType === type) {
      count++;
    } else {
      break;
    }
  }

  if (currentStreakType === "W") {
    return {
      html: count >= 2 ? `${icon("flame", "Win streak", "sm")}<span>${count}W</span>` : `${count}W`,
      text: `${count}W`,
      cls: count >= 2 ? "streak-fire" : "text-win"
    };
  } else {
    return {
      html: `${count}L`,
      text: `${count}L`,
      cls: "streak-cold"
    };
  }
}

// --- RENDERING ALL VIEWS ---
function renderAll() {
  if (activeDragSession) {
    activeDragSession.cancel();
  }
  renderStats();
  renderRosterChips();
  populateFilterSelect();
  renderMatchups();
  renderStandings();
  renderCrosstable();
  renderFairness();
  updateStickyOffsets();
  setupLiveBannerObserver();
}

function renderStats() {
  const data = getActiveData();
  const totalEntries = data.entries.length;
  const activeEntries = data.entries.filter(e => !e.isResting).length;
  const completedMatches = data.matches.filter(m => m.isCompleted).length;
  const pendingMatches = data.matches.filter(m => !m.isCompleted);
  const pendingCount = pendingMatches.length;
  const minNeeded = getMinActiveNeeded();

  dom.statPlayerCount.textContent = totalEntries === activeEntries ? `${totalEntries}` : `${activeEntries}/${totalEntries}`;
  dom.statCompletedMatches.textContent = completedMatches;
  dom.statTotalMatches.textContent = completedMatches + pendingCount;

  const activePercent = totalEntries > 0 ? Math.round((activeEntries / totalEntries) * 100) : 100;
  dom.progressBarFill.style.width = `${activePercent}%`;
  dom.statProgressPercent.textContent = `${activePercent}%`;

  const liveMatch = pendingMatches.length > 0 ? pendingMatches[0] : null;
  const onCourtCount = liveMatch ? (isMixMatch(liveMatch) ? 4 : 2) : 0;
  const waitingCount = Math.max(0, activeEntries - onCourtCount);

  if (activeEntries < minNeeded || !liveMatch) {
    dom.fairnessSummaryText.innerHTML = `
      <span class="status-dot dot-pending" aria-hidden="true"></span>
      <span>Ready &middot; Add at least ${minNeeded} ${isDoublesFixed() ? "teams" : "players"} to start</span>
    `;
    dom.fairnessSubText.textContent = isDoublesMix()
      ? "Fair Shuffle · Partners split & balance by winner/loser"
      : "Longest-Wait-First · Both players go to back of line";
  } else {
    const sideA = escapeHtml(getMatchSideName(liveMatch, "A"));
    const sideB = escapeHtml(getMatchSideName(liveMatch, "B"));
    const waitLabel = `${waitingCount} waiting`;
    dom.fairnessSummaryText.innerHTML = `
      <span class="status-dot dot-live" aria-hidden="true"></span>
      <span>Playing: <strong>${sideA}</strong> vs <strong>${sideB}</strong> &middot; ${waitLabel}</span>
    `;
    if (isDoublesMix()) {
      dom.fairnessSubText.textContent = state.avoidImmediateRematch
        ? `Partners shuffle by W/L · ${completedMatches} played · Rematch guard on`
        : `Partners shuffle by W/L · ${completedMatches} played`;
    } else {
      dom.fairnessSubText.textContent = state.avoidImmediateRematch
        ? `Longest-Wait-First · ${completedMatches} played · Rematch guard on`
        : `Longest-Wait-First · ${completedMatches} played`;
    }
  }
}

// --- ROSTER RECEIPT MODAL ---
function openRosterReceipt() {
  lastModalTrigger = document.activeElement;
  const data = getActiveData();
  if (dom.receiptTimestamp) {
    const now = new Date();
    dom.receiptTimestamp.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " · " + now.toLocaleDateString([], { month: "short", day: "numeric" });
  }
  if (dom.receiptSerial) {
    dom.receiptSerial.textContent = "NO. #SR-" + (data.waitCounter ? String(data.waitCounter).padStart(4, "0") : "0001");
  }
  renderRosterReceipt();
  if (dom.rosterReceiptModal) {
    dom.rosterReceiptModal.style.display = "flex";
    if (dom.closeReceiptModalBtn) dom.closeReceiptModalBtn.focus();
  }
}
window.openRosterReceipt = openRosterReceipt;

function closeRosterReceipt() {
  if (dom.rosterReceiptModal && dom.rosterReceiptModal.style.display !== "none") {
    dom.rosterReceiptModal.style.display = "none";
    restoreTriggerFocus(dom.btnOpenRosterReceipt);
  }
}
window.closeRosterReceipt = closeRosterReceipt;

function renderRosterReceipt() {
  if (!dom.receiptItemsList) return;
  dom.receiptItemsList.innerHTML = "";

  const data = getActiveData();
  const entries = [...data.entries].sort((a, b) => {
    if (a.isResting !== b.isResting) return a.isResting ? 1 : -1;
    return (a.waitSeq || 0) - (b.waitSeq || 0);
  });

  const totalCount = entries.length;
  const activeEntries = entries.filter(e => !e.isResting);
  const activeCount = activeEntries.length;
  const restingCount = totalCount - activeCount;
  const fixedDoubles = isDoublesFixed();

  if (dom.receiptCountTotal) dom.receiptCountTotal.textContent = totalCount;
  if (dom.receiptCountActive) dom.receiptCountActive.textContent = activeCount;
  if (dom.receiptCountResting) dom.receiptCountResting.textContent = restingCount;
  if (dom.receiptCategoryLabel) {
    dom.receiptCategoryLabel.textContent = isDoublesMix()
      ? "DOUBLES SHUFFLE QUEUE"
      : fixedDoubles ? "DOUBLES FIXED TEAMS" : "SINGLES QUEUE";
  }

  if (totalCount === 0) {
    const emptyDiv = document.createElement("div");
    emptyDiv.className = "receipt-empty-state";
    emptyDiv.innerHTML = `
      <div class="empty-state-icon">${icon("users", "", "lg")}</div>
      <h3>No ${fixedDoubles ? "teams" : "players"} in roster</h3>
      <p>Add ${fixedDoubles ? "team pairs" : "names"} in the top bar to start the queue.</p>
    `;
    dom.receiptItemsList.appendChild(emptyDiv);
    return;
  }

  entries.forEach((entry, idx) => {
    const card = document.createElement("div");
    card.className = "receipt-box-card " + (entry.isResting ? "is-resting" : "");
    card.dataset.id = entry.id;
    if (entry.isResting) card.dataset.locked = "true";

    const handleHtml = !entry.isResting
      ? `<span class="receipt-box-handle drag-handle" role="button" tabindex="0" aria-label="Reorder ${escapeHtml(entry.name)}" title="Hold to drag · Space to pick up">${icon("grip", "", "sm")}</span>`
      : `<span class="receipt-box-handle-disabled" title="Resting players cannot be reordered" aria-hidden="true">${icon("pause", "", "sm")}</span>`;

    const swapBtnHtml = fixedDoubles
      ? `<button type="button" class="receipt-icon-btn receipt-btn-swap" title="Swap Partner A and Partner B" aria-label="Swap partners">${icon("swap", "", "sm")}</button>`
      : "";

    const lastResBadge = isDoublesMix() && entry.lastResult
      ? `<span class="result-pill ${entry.lastResult === "W" ? "result-pill-w" : "result-pill-l"}" title="Last match result">${entry.lastResult}</span>`
      : "";

    card.innerHTML = `
      <div class="receipt-box-header">
        <div class="receipt-box-title-group">
          ${handleHtml}
          <span class="receipt-box-index">#${idx + 1}</span>
          <span class="receipt-box-name" title="${escapeHtml(entry.name)}">
            ${fixedDoubles ? icon("users", "", "sm") : ""}${escapeHtml(entry.name)}
          </span>
          ${lastResBadge}
        </div>
        <div class="receipt-box-icon-actions">
          ${swapBtnHtml}
          <button type="button" class="receipt-icon-btn receipt-btn-edit" title="Edit name" aria-label="Edit ${escapeHtml(entry.name)}">${icon("edit", "", "sm")}</button>
          <button type="button" class="receipt-icon-btn receipt-btn-remove" title="Remove" aria-label="Remove ${escapeHtml(entry.name)}">${icon("trash", "", "sm")}</button>
        </div>
      </div>
      <div class="receipt-box-footer">
        <span class="receipt-box-ticket">Ticket #${entry.waitSeq || 0}</span>
        <div class="receipt-select-wrap">
          <span class="status-dot ${entry.isResting ? "dot-resting" : "dot-active"}" aria-hidden="true"></span>
          <select class="receipt-status-select ${entry.isResting ? 'select-resting' : 'select-active'}" aria-label="Status for ${escapeHtml(entry.name)}">
            <option value="active" ${!entry.isResting ? 'selected' : ''}>Active</option>
            <option value="resting" ${entry.isResting ? 'selected' : ''}>Resting</option>
          </select>
        </div>
      </div>
    `;

    const statusSelect = card.querySelector(".receipt-status-select");
    if (statusSelect) {
      statusSelect.addEventListener("change", (e) => {
        e.stopPropagation();
        const wantResting = e.target.value === "resting";
        if (wantResting !== entry.isResting) {
          togglePlayerRest(entry.id);
        }
      });
    }

    const editBtn = card.querySelector(".receipt-btn-edit");
    if (editBtn) {
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openEditModal(entry.id);
      });
    }

    const removeBtn = card.querySelector(".receipt-btn-remove");
    if (removeBtn) {
      removeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeEntry(entry.id);
      });
    }

    if (fixedDoubles) {
      const swapBtn = card.querySelector(".receipt-btn-swap");
      if (swapBtn) {
        swapBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          handleSwapPartnersInTeam(entry.id);
          renderRosterReceipt();
        });
      }
    }

    dom.receiptItemsList.appendChild(card);
  });

  makeSortable(dom.receiptItemsList, ".receipt-box-card", ".receipt-box-handle", (entryId, fromIdx, toIdx) => {
    handleReorderPlayer(entryId, toIdx);
    renderRosterReceipt();
  });
}

function renderRosterChips() {
  const data = getActiveData();
  const entries = [...data.entries].sort((a, b) => {
    if (a.isResting !== b.isResting) return a.isResting ? 1 : -1;
    return (a.waitSeq || 0) - (b.waitSeq || 0);
  });
  const fixedDoubles = isDoublesFixed();
  const totalCount = entries.length;
  const activeEntries = entries.filter(e => !e.isResting);
  const activeCount = activeEntries.length;
  const restingCount = totalCount - activeCount;

  if (dom.rosterBoxTitle) {
    dom.rosterBoxTitle.textContent = isDoublesMix()
      ? "Doubles Players (Shuffle Pool)"
      : fixedDoubles ? "Active Teams Roster" : "Active Players Roster";
  }

  if (dom.rosterBoxBadge) {
    if (totalCount === 0) {
      dom.rosterBoxBadge.textContent = "0 Registered";
      dom.rosterBoxBadge.className = "roster-box-badge badge-empty";
    } else if (restingCount > 0) {
      dom.rosterBoxBadge.textContent = `${activeCount} Active · ${restingCount} Resting`;
      dom.rosterBoxBadge.className = "roster-box-badge badge-warning";
    } else {
      dom.rosterBoxBadge.textContent = `${activeCount} Active`;
      dom.rosterBoxBadge.className = "roster-box-badge badge-success";
    }
  }

  if (dom.rosterBoxPreview) {
    if (totalCount === 0) {
      dom.rosterBoxPreview.textContent = fixedDoubles
        ? "No teams added yet. Add team pairs above."
        : isDoublesMix()
          ? "Add at least 4 players above to start shuffling Doubles partners."
          : "No players added yet. Enter names above to start queue.";
    } else {
      const namesList = activeEntries.map((e, idx) => `#${idx + 1} ${e.name}`).join(", ");
      dom.rosterBoxPreview.textContent = namesList || `${restingCount} player(s) resting on bench`;
    }
  }

  if (dom.rosterReceiptModal && dom.rosterReceiptModal.style.display === "flex") {
    renderRosterReceipt();
  }
}

function populateFilterSelect() {
  const sel = dom.playerFilterSelect;
  const data = getActiveData();
  const current = state.filterPlayerId;
  sel.innerHTML = `<option value="">All ${isDoublesFixed() ? 'Teams' : 'Players'}</option>`;

  data.entries.forEach(e => {
    const opt = document.createElement("option");
    opt.value = e.id;
    opt.textContent = e.name;
    if (e.id === current) opt.selected = true;
    sel.appendChild(opt);
  });
}

// --- DEDICATED 1-TABLE COURT VIEW ---
function renderMatchups() {
  const container = dom.matchesContainer;
  container.innerHTML = "";
  const data = getActiveData();
  const entries = data.entries;
  const activeEntries = entries.filter(e => !e.isResting);
  const minNeeded = getMinActiveNeeded();

  if (activeEntries.length < minNeeded) {
    lastRenderedLiveMatchId = null;
    const neededMore = minNeeded - activeEntries.length;
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${icon(isDoublesMix() ? "users" : "paddle", "", "lg")}</div>
        <h3>Add at least ${minNeeded} ${isDoublesFixed() ? "teams" : "players"}</h3>
        <p>${isDoublesMix()
          ? `Add ${neededMore} more active player${neededMore === 1 ? "" : "s"} above. Partners shuffle automatically by winner/loser and fair wait.`
          : `Enter ${isDoublesFixed() ? "team pairs" : "names"} above to start the Table 1 queue.`}</p>
      </div>
    `;
    setupLiveBannerObserver();
    return;
  }

  let filtered = [...data.matches];

  if (state.filterStatus === "pending") {
    filtered = filtered.filter(m => !m.isCompleted);
  } else if (state.filterStatus === "completed") {
    filtered = filtered.filter(m => m.isCompleted);
  }

  if (state.filterPlayerId) {
    filtered = filtered.filter(m => getMatchParticipantIds(m).includes(state.filterPlayerId));
  }

  if (state.searchQuery) {
    filtered = filtered.filter(m => {
      const sideA = getMatchSideName(m, "A").toLowerCase();
      const sideB = getMatchSideName(m, "B").toLowerCase();
      return sideA.includes(state.searchQuery) || sideB.includes(state.searchQuery);
    });
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${icon("search", "", "lg")}</div>
        <h3>No matching games</h3>
        <p>Clear your search or status filter to view all Table 1 matches.</p>
      </div>
    `;
    setupLiveBannerObserver();
    return;
  }

  const pendingMatches = filtered.filter(m => !m.isCompleted);

  const gridLayout = document.createElement("div");
  gridLayout.className = "court-grid-layout";

  const leftPane = document.createElement("div");
  leftPane.className = "court-left-pane";

  const rightPane = document.createElement("div");
  rightPane.className = "court-right-pane";

  // Section 1: LIVE ON TABLE 1
  if (pendingMatches.length > 0) {
    const liveMatch = pendingMatches[0];
    const mix = isMixMatch(liveMatch);
    const sideAName = getMatchSideName(liveMatch, "A");
    const sideBName = getMatchSideName(liveMatch, "B");
    const winTargetA = mix ? "A" : liveMatch.p1Id;
    const winTargetB = mix ? "B" : liveMatch.p2Id;
    const isWinA = mix ? liveMatch.winnerSide === "A" : liveMatch.winnerId === liveMatch.p1Id;
    const isWinB = mix ? liveMatch.winnerSide === "B" : liveMatch.winnerId === liveMatch.p2Id;

    const promoted = lastRenderedLiveMatchId !== null && lastRenderedLiveMatchId !== liveMatch.id;
    lastRenderedLiveMatchId = liveMatch.id;

    const liveCard = document.createElement("div");
    liveCard.className = "court-banner-live" + (promoted ? " live-crossfade" : "");

    const mixBtnHtml = mix
      ? `<button type="button" class="btn-action-pill" id="btnLiveMixPartners" title="Shuffle partners among these 4 players" aria-label="Shuffle partners">${icon("shuffle", "", "sm")}<span>Mix</span></button>`
      : "";

    liveCard.innerHTML = `
      <div class="court-banner-header">
        <div class="flex-row gap-1">
          <span class="court-status-tag tag-live">
            <span class="status-dot dot-live" aria-hidden="true"></span>
            <span>Playing</span>
          </span>
          <span class="text-secondary font-xs font-bold">Table 1 &middot; Match #${liveMatch.matchNum}</span>
        </div>
        <div class="flex-row gap-1">
          ${mixBtnHtml}
          <button type="button" class="btn-action-pill" id="btnLiveTradeMatch" title="Trade player" aria-label="Trade player">
            ${icon("swap", "", "sm")}<span>Trade</span>
          </button>
          <button type="button" class="btn-action-pill" id="btnLiveSwapSides" title="Switch table sides" aria-label="Switch table sides">
            ${icon("refresh", "", "sm")}<span>Sides</span>
          </button>
          <button type="button" class="btn-action-pill" id="btnMidTradeMatch" style="display:none;" title="Trade opponent" aria-label="Trade opponent">${icon("swap", "", "sm")}</button>
        </div>
      </div>

      <div class="live-match-box">
        <div class="live-player-card ${isWinA ? 'is-winner' : ''}" id="liveCardP1">
          <div class="live-player-info">
            <span class="side-chip" title="Table Side A">A</span>
            <span class="live-player-name">${escapeHtml(sideAName)}</span>
          </div>
          <div class="live-controls-group">
            <div class="score-stepper">
              <button type="button" class="btn-step" id="btnMinusP1" aria-label="Decrease Side A score" title="Decrease score">${icon("minus", "", "sm")}</button>
              <input type="number" class="player-score-input" id="liveScore1" value="${liveMatch.score1 || 0}" min="0" max="99" inputmode="numeric" aria-label="Side A Score">
              <button type="button" class="btn-step" id="btnPlusP1" aria-label="Increase Side A score" title="Increase score">${icon("plus", "", "sm")}</button>
            </div>
            <button type="button" class="btn btn-emerald btn-sm btn-win-compact" id="btnLiveWin1" title="Declare ${escapeHtml(sideAName)} winner" aria-label="Declare ${escapeHtml(sideAName)} winner">
              ${icon("trophy", "", "sm")}<span>Win</span>
            </button>
          </div>
        </div>

        <div class="live-player-card ${isWinB ? 'is-winner' : ''}" id="liveCardP2">
          <div class="live-player-info">
            <span class="side-chip" title="Table Side B">B</span>
            <span class="live-player-name">${escapeHtml(sideBName)}</span>
          </div>
          <div class="live-controls-group">
            <div class="score-stepper">
              <button type="button" class="btn-step" id="btnMinusP2" aria-label="Decrease Side B score" title="Decrease score">${icon("minus", "", "sm")}</button>
              <input type="number" class="player-score-input" id="liveScore2" value="${liveMatch.score2 || 0}" min="0" max="99" inputmode="numeric" aria-label="Side B Score">
              <button type="button" class="btn-step" id="btnPlusP2" aria-label="Increase Side B score" title="Increase score">${icon("plus", "", "sm")}</button>
            </div>
            <button type="button" class="btn btn-emerald btn-sm btn-win-compact" id="btnLiveWin2" title="Declare ${escapeHtml(sideBName)} winner" aria-label="Declare ${escapeHtml(sideBName)} winner">
              ${icon("trophy", "", "sm")}<span>Win</span>
            </button>
          </div>
        </div>
      </div>

      <div class="live-hint-row">
        <span>${mix ? "Winners &amp; losers split and shuffle partners next game." : "Tap plus to score, or Win to finish the match."}</span>
      </div>
    `;

    const btnMix = liveCard.querySelector("#btnLiveMixPartners");
    if (btnMix) btnMix.addEventListener("click", () => handleShuffleMatchPartners(liveMatch.id));
    liveCard.querySelector("#btnLiveSwapSides").addEventListener("click", () => handleSwapSides(liveMatch.id));
    liveCard.querySelector("#btnLiveTradeMatch").addEventListener("click", () => openTradeModal(liveMatch.id, mix ? 1 : 2));
    liveCard.querySelector("#btnMidTradeMatch").addEventListener("click", () => openTradeModal(liveMatch.id, mix ? 1 : 2));

    const inp1 = liveCard.querySelector("#liveScore1");
    const inp2 = liveCard.querySelector("#liveScore2");
    const btnWin1 = liveCard.querySelector("#btnLiveWin1");
    const btnWin2 = liveCard.querySelector("#btnLiveWin2");

    const updateScoreHighlights = () => {
      const s1 = parseInt(inp1.value, 10) || 0;
      const s2 = parseInt(inp2.value, 10) || 0;
      if (s1 > s2) {
        inp1.classList.add("score-leading");
        inp2.classList.remove("score-leading");
      } else if (s2 > s1) {
        inp2.classList.add("score-leading");
        inp1.classList.remove("score-leading");
      } else {
        inp1.classList.remove("score-leading");
        inp2.classList.remove("score-leading");
      }
    };

    const pulseInput = (inputEl) => {
      if (!inputEl) return;
      inputEl.classList.remove("score-pulse");
      void inputEl.offsetWidth;
      inputEl.classList.add("score-pulse");
    };

    const flashLiveCard = () => {
      liveCard.classList.remove("score-flash");
      void liveCard.offsetWidth;
      liveCard.classList.add("score-flash");
    };

    updateScoreHighlights();

    let isWinProcessing = false;
    const triggerLiveWin = (btn, target) => {
      if (isWinProcessing) return;
      isWinProcessing = true;
      if (btnWin1) btnWin1.disabled = true;
      if (btnWin2) btnWin2.disabled = true;

      setTimeout(() => {
        isWinProcessing = false;
        if (btnWin1) btnWin1.disabled = false;
        if (btnWin2) btnWin2.disabled = false;
      }, 400);

      recordScore(liveMatch.id, inp1.value, inp2.value, target);
    };

    btnWin1.addEventListener("click", (e) => triggerLiveWin(e.currentTarget, winTargetA));
    btnWin2.addEventListener("click", (e) => triggerLiveWin(e.currentTarget, winTargetB));

    liveCard.querySelector("#btnMinusP1").addEventListener("click", () => {
      const val = Math.max(0, (parseInt(inp1.value, 10) || 0) - 1);
      inp1.value = val;
      recordScore(liveMatch.id, val, inp2.value);
      updateScoreHighlights();
      pulseInput(inp1);
      flashLiveCard();
    });

    liveCard.querySelector("#btnPlusP1").addEventListener("click", () => {
      const val = (parseInt(inp1.value, 10) || 0) + 1;
      inp1.value = val;
      recordScore(liveMatch.id, val, inp2.value);
      updateScoreHighlights();
      pulseInput(inp1);
      flashLiveCard();
    });

    liveCard.querySelector("#btnMinusP2").addEventListener("click", () => {
      const val = Math.max(0, (parseInt(inp2.value, 10) || 0) - 1);
      inp2.value = val;
      recordScore(liveMatch.id, inp1.value, val);
      updateScoreHighlights();
      pulseInput(inp2);
      flashLiveCard();
    });

    liveCard.querySelector("#btnPlusP2").addEventListener("click", () => {
      const val = (parseInt(inp2.value, 10) || 0) + 1;
      inp2.value = val;
      recordScore(liveMatch.id, inp1.value, val);
      updateScoreHighlights();
      pulseInput(inp2);
      flashLiveCard();
    });

    const handleScoreInput = () => {
      const s1 = Math.max(0, parseInt(inp1.value, 10) || 0);
      const s2 = Math.max(0, parseInt(inp2.value, 10) || 0);
      recordScore(liveMatch.id, s1, s2);
      updateScoreHighlights();
    };

    inp1.addEventListener("input", handleScoreInput);
    inp1.addEventListener("change", handleScoreInput);
    inp2.addEventListener("input", handleScoreInput);
    inp2.addEventListener("change", handleScoreInput);

    leftPane.appendChild(liveCard);
  }

  // Section 2: ON DECK / UP NEXT
  if (pendingMatches.length > 1) {
    const deckMatch = pendingMatches[1];
    const mix = isMixMatch(deckMatch);
    const sideAName = getMatchSideName(deckMatch, "A");
    const sideBName = getMatchSideName(deckMatch, "B");

    const deckCard = document.createElement("div");
    deckCard.className = "court-on-deck";
    deckCard.innerHTML = `
      <div class="deck-top-row">
        <span class="court-status-tag tag-deck">
          <span class="status-dot dot-next" aria-hidden="true"></span>
          <span>Up next</span>
        </span>
        <span class="font-xs text-muted">Match #${deckMatch.matchNum}</span>
      </div>
      <div class="deck-matchup-title">
        <span>${escapeHtml(sideAName)}</span>
        <span class="font-xs text-muted" style="margin: 0 3px;">vs</span>
        <span>${escapeHtml(sideBName)}</span>
      </div>
      <div class="deck-actions-row">
        <button type="button" class="btn btn-sm btn-primary" id="btnDeckPlayNow" title="Promote to Table 1 immediately" aria-label="Promote to Table 1">
          ${icon("play", "", "sm")}<span>Play</span>
        </button>
        ${mix ? `<button type="button" class="btn btn-sm" id="btnDeckMixPartners" title="Shuffle partners" aria-label="Shuffle partners">${icon("shuffle", "", "sm")}</button>` : ""}
        <button type="button" class="btn btn-sm" id="btnDeckTradeMatch" title="Trade player" aria-label="Trade player">
          ${icon("swap", "", "sm")}
        </button>
        <button type="button" class="btn btn-sm" id="btnDeckSwapSides" title="Swap sides" aria-label="Swap sides">
          ${icon("refresh", "", "sm")}
        </button>
      </div>
    `;

    deckCard.querySelector("#btnDeckPlayNow").addEventListener("click", () => handlePlayFirst(deckMatch.id));
    const btnDeckMix = deckCard.querySelector("#btnDeckMixPartners");
    if (btnDeckMix) btnDeckMix.addEventListener("click", () => handleShuffleMatchPartners(deckMatch.id));
    deckCard.querySelector("#btnDeckTradeMatch").addEventListener("click", () => openTradeModal(deckMatch.id, mix ? 1 : 2));
    deckCard.querySelector("#btnDeckSwapSides").addEventListener("click", () => handleSwapSides(deckMatch.id));

    leftPane.appendChild(deckCard);
  }

  // Section 4: TABLE 1 UPCOMING QUEUE PREVIEW
  const queueSec = document.createElement("div");
  queueSec.className = "court-queue-section";

  const queueHeader = document.createElement("div");
  queueHeader.className = "queue-header";
  queueHeader.innerHTML = `
    <div>
      <h3>
        <span>Table 1 Queue</span>
        <span class="font-xs text-muted font-normal">(${pendingMatches.length} pending)</span>
      </h3>
    </div>
    <button type="button" class="btn btn-sm" id="btnShuffleQueue" title="${isDoublesMix() ? "Shuffle waiting line & partner splits" : "Randomize waiting line order"}" aria-label="Shuffle queue">
      ${icon("shuffle", "", "sm")}<span>${isDoublesMix() ? "Shuffle Partners" : "Shuffle"}</span>
    </button>
  `;
  queueSec.appendChild(queueHeader);
  queueHeader.querySelector("#btnShuffleQueue").addEventListener("click", handleShuffleQueue);

  if (pendingMatches.length > 2 && !localStorage.getItem("spinrobin_drag_hint_dismissed")) {
    const hintBanner = document.createElement("div");
    hintBanner.className = "drag-hint-banner";
    hintBanner.id = "dragHintBanner";
    hintBanner.innerHTML = `
      <div class="drag-hint-text">
        ${icon("grip", "", "sm")}<span>Hold and drag handle to reorder queue</span>
      </div>
      <button type="button" class="btn-dismiss-hint" id="btnDismissDragHint" title="Dismiss tip" aria-label="Dismiss tip">${icon("x", "", "sm")}</button>
    `;
    hintBanner.querySelector("#btnDismissDragHint").addEventListener("click", () => {
      localStorage.setItem("spinrobin_drag_hint_dismissed", "1");
      hintBanner.remove();
    });
    queueSec.appendChild(hintBanner);
  }

  const queueList = document.createElement("div");
  queueList.className = "queue-list";
  queueList.dataset.minDropIndex = "2";

  if (pendingMatches.length === 0) {
    queueList.innerHTML = `
      <div class="empty-state-card" style="grid-column: 1 / -1;">
        <div class="empty-state-icon">${icon("check", "", "lg")}</div>
        <h3>All done</h3>
        <p>All scheduled matches for Table 1 are complete.</p>
      </div>
    `;
  } else {
    pendingMatches.forEach((m, idx) => {
      const mix = isMixMatch(m);
      const sideAName = getMatchSideName(m, "A");
      const sideBName = getMatchSideName(m, "B");
      const shortA = getMatchSideShortName(m, "A");
      const shortB = getMatchSideShortName(m, "B");
      const winTargetA = mix ? "A" : m.p1Id;
      const winTargetB = mix ? "B" : m.p2Id;

      const card = document.createElement("div");
      card.className = "queue-card";
      card.style.setProperty("--stagger-i", String(Math.min(idx, 7)));
      card.dataset.id = m.id;
      card.dataset.matchId = m.id;

      const isDraggable = (idx >= 2);
      if (!isDraggable) {
        card.dataset.locked = "true";
      }

      const statusText = idx === 0 ? "Playing" : idx === 1 ? "Up next" : `#${idx + 1} In Line`;
      const dotClass = idx === 0 ? "dot-live" : idx === 1 ? "dot-next" : "dot-pending";

      const handleHtml = isDraggable
        ? `<button type="button" class="drag-handle queue-drag-handle" role="button" tabindex="0" aria-label="Reorder Match #${m.matchNum}" title="Hold to drag · Space to pick up">${icon("grip", "", "sm")}</button>`
        : `<span class="queue-drag-spacer" aria-hidden="true"></span>`;

      card.innerHTML = `
        <div class="queue-card-header">
          <div class="queue-card-left">
            ${handleHtml}
            <div class="queue-card-meta">
              <span class="status-dot ${dotClass}" title="${statusText}" aria-hidden="true"></span>
              <span class="queue-num">Match #${m.matchNum} &middot; ${statusText}</span>
            </div>
          </div>
          <div class="queue-card-names" title="${escapeHtml(sideAName)} vs ${escapeHtml(sideBName)}">
            <span class="player-name-truncate">${escapeHtml(sideAName)}</span>
            <span class="font-xs text-muted">vs</span>
            <span class="player-name-truncate">${escapeHtml(sideBName)}</span>
          </div>
        </div>

        <div class="queue-card-actions">
          <button type="button" class="btn-play-first" title="Send this match to play first on Table 1" aria-label="Play Match #${m.matchNum} now">
            ${icon("play", "", "sm")}<span>Play</span>
          </button>
          ${mix ? `<button type="button" class="btn-action-icon btn-mix-item" title="Shuffle partners" aria-label="Shuffle partners in Match #${m.matchNum}">${icon("shuffle", "", "sm")}<span>Mix</span></button>` : ""}
          <button type="button" class="btn-action-icon btn-trade-item" title="Trade player" aria-label="Trade player in Match #${m.matchNum}">
            ${icon("swap", "", "sm")}<span>Trade</span>
          </button>
          <button type="button" class="btn-action-icon btn-swap-item" title="Swap sides" aria-label="Swap sides in Match #${m.matchNum}">
            ${icon("refresh", "", "sm")}<span>Sides</span>
          </button>
          <div class="quick-win-group">
            <button type="button" class="btn-quick-win-sm btn-quick-p1" title="Record win for ${escapeHtml(sideAName)}" aria-label="Win for ${escapeHtml(sideAName)}">${icon("check", "", "sm")}<span>${escapeHtml(shortA)}</span></button>
            <button type="button" class="btn-quick-win-sm btn-quick-p2" title="Record win for ${escapeHtml(sideBName)}" aria-label="Win for ${escapeHtml(sideBName)}">${icon("check", "", "sm")}<span>${escapeHtml(shortB)}</span></button>
          </div>
        </div>
      `;

      const triggerWin = (btn, target) => {
        if (btn) {
          const origHtml = btn.innerHTML;
          btn.innerHTML = `${icon("check", "", "sm")}<span>Saved</span>`;
          btn.classList.add("btn-saved-flash");
          setTimeout(() => {
            try {
              btn.innerHTML = origHtml;
              btn.classList.remove("btn-saved-flash");
            } catch (e) {}
          }, 1000);
        }
        recordScore(m.id, 0, 0, target);
      };

      card.querySelector(".btn-play-first").addEventListener("click", () => handlePlayFirst(m.id));
      const mixBtn = card.querySelector(".btn-mix-item");
      if (mixBtn) mixBtn.addEventListener("click", () => handleShuffleMatchPartners(m.id));
      card.querySelector(".btn-trade-item").addEventListener("click", () => openTradeModal(m.id, mix ? 1 : 2));
      card.querySelector(".btn-swap-item").addEventListener("click", () => handleSwapSides(m.id));
      card.querySelector(".btn-quick-p1").addEventListener("click", (e) => triggerWin(e.currentTarget, winTargetA));
      card.querySelector(".btn-quick-p2").addEventListener("click", (e) => triggerWin(e.currentTarget, winTargetB));

      queueList.appendChild(card);
    });
  }

  queueSec.appendChild(queueList);
  rightPane.appendChild(queueSec);

  gridLayout.appendChild(leftPane);
  gridLayout.appendChild(rightPane);
  container.appendChild(gridLayout);

  if (pendingMatches.length > 2) {
    makeSortable(queueList, ".queue-card", ".queue-drag-handle", (matchId, fromIdx, toIdx) => {
      handleReorderQueue(matchId, toIdx);
    });
  }

  setupLiveBannerObserver();
}

// --- STANDINGS (ALL-TIME LIVE LEADERBOARD) ---
function renderStandings() {
  const tbody = dom.standingsTableBody;
  tbody.innerHTML = "";
  const data = getActiveData();
  const entries = data.entries;

  if (entries.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" class="empty-table-cell">
          <div class="empty-state">
            <div class="empty-state-icon">${icon("bar-chart", "", "lg")}</div>
            <h3>No standings yet</h3>
            <p>Add ${isDoublesFixed() ? "teams" : "players"} and record a match to see live rankings.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  const statsMap = new Map();
  entries.forEach(p => {
    statsMap.set(p.id, {
      entry: p,
      played: 0,
      won: 0,
      lost: 0,
      pointsWon: 0,
      pointsLost: 0,
      diff: 0,
      winRate: 0,
      form: []
    });
  });

  data.matches.forEach(m => {
    if (!m.isCompleted) return;
    if (isMixMatch(m)) {
      m.teamA.forEach(id => {
        const s = statsMap.get(id);
        if (!s) return;
        s.played++;
        s.pointsWon += m.score1;
        s.pointsLost += m.score2;
        if (m.winnerSide === "A") { s.won++; s.form.push("W"); }
        else if (m.winnerSide === "B") { s.lost++; s.form.push("L"); }
      });
      m.teamB.forEach(id => {
        const s = statsMap.get(id);
        if (!s) return;
        s.played++;
        s.pointsWon += m.score2;
        s.pointsLost += m.score1;
        if (m.winnerSide === "B") { s.won++; s.form.push("W"); }
        else if (m.winnerSide === "A") { s.lost++; s.form.push("L"); }
      });
      return;
    }

    const p1Stats = statsMap.get(m.p1Id);
    const p2Stats = statsMap.get(m.p2Id);
    if (!p1Stats || !p2Stats) return;

    p1Stats.played++;
    p2Stats.played++;

    p1Stats.pointsWon += m.score1;
    p1Stats.pointsLost += m.score2;
    p2Stats.pointsWon += m.score2;
    p2Stats.pointsLost += m.score1;

    if (m.winnerId === m.p1Id) {
      p1Stats.won++;
      p1Stats.form.push("W");
      p2Stats.lost++;
      p2Stats.form.push("L");
    } else if (m.winnerId === m.p2Id) {
      p2Stats.won++;
      p2Stats.form.push("W");
      p1Stats.lost++;
      p1Stats.form.push("L");
    }
  });

  const statsList = Array.from(statsMap.values());
  statsList.forEach(s => {
    s.diff = s.pointsWon - s.pointsLost;
    s.winRate = s.played > 0 ? Math.round((s.won / s.played) * 100) : 0;
  });

  statsList.sort((a, b) => {
    if (b.won !== a.won) return b.won - a.won;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.pointsWon !== a.pointsWon) return b.pointsWon - a.pointsWon;
    return a.entry.name.localeCompare(b.entry.name);
  });

  statsList.forEach((stat, index) => {
    const rank = index + 1;
    const tr = document.createElement("tr");

    let rankClass = "";
    if (rank === 1) rankClass = "rank-1";
    else if (rank === 2) rankClass = "rank-2";
    else if (rank === 3) rankClass = "rank-3";

    const formBadges = stat.form.slice(-5).map(f => {
      const cls = f === "W" ? "form-w" : "form-l";
      return `<span class="${cls}">${f}</span>`;
    }).join("") || '<span class="text-muted">-</span>';

    const streak = calculateStreak(stat.entry.id, data.matches);
    const restingBadge = stat.entry.isResting
      ? `<span class="text-muted" title="Resting">${icon("pause", "Resting", "sm")}</span>`
      : "";

    tr.innerHTML = `
      <td><span class="rank-badge ${rankClass}">${rank}</span></td>
      <td class="font-bold">
        <span class="cursor-pointer inline-edit-trigger" title="Edit name">${escapeHtml(stat.entry.name)} ${restingBadge} ${icon("edit", "", "sm")}</span>
      </td>
      <td>${stat.played}</td>
      <td class="text-win">${stat.won}</td>
      <td class="text-loss">${stat.lost}</td>
      <td><strong>${stat.winRate}%</strong></td>
      <td class="${stat.diff > 0 ? 'text-win' : stat.diff < 0 ? 'text-loss' : 'text-muted'} font-bold">
        ${stat.diff > 0 ? '+' + stat.diff : stat.diff}
      </td>
      <td class="font-bold"><span class="${streak.cls}">${streak.html}</span></td>
      <td>${stat.pointsWon}-${stat.pointsLost}</td>
      <td>${formBadges}</td>
    `;

    tr.querySelector(".cursor-pointer").addEventListener("click", () => openEditModal(stat.entry.id));
    tbody.appendChild(tr);
  });
}

// --- CROSS TABLE (GAMES ACTUALLY PLAYED ONLY) ---
function renderCrosstable() {
  const table = dom.crosstableMatrix;
  table.innerHTML = "";
  const data = getActiveData();
  const entries = data.entries;

  if (entries.length === 0) {
    table.innerHTML = `
      <tr>
        <td class="empty-table-cell">
          <div class="empty-state">
            <div class="empty-state-icon">${icon("grid", "", "lg")}</div>
            <h3>No head-to-head results yet</h3>
            <p>Add ${isDoublesFixed() ? "teams" : "players"} and finish matches to populate the matrix.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  const matchLookup = new Map();
  const pushPair = (rowId, colId, rec) => {
    const key = `${rowId}_${colId}`;
    if (!matchLookup.has(key)) matchLookup.set(key, []);
    matchLookup.get(key).push(rec);
  };

  data.matches.forEach(m => {
    if (!m.isCompleted) return;
    if (isMixMatch(m)) {
      m.teamA.forEach(aId => {
        m.teamB.forEach(bId => {
          pushPair(aId, bId, { won: m.winnerSide === "A", myScore: m.score1, oppScore: m.score2 });
          pushPair(bId, aId, { won: m.winnerSide === "B", myScore: m.score2, oppScore: m.score1 });
        });
      });
    } else {
      pushPair(m.p1Id, m.p2Id, { won: m.winnerId === m.p1Id, myScore: m.score1, oppScore: m.score2 });
      pushPair(m.p2Id, m.p1Id, { won: m.winnerId === m.p2Id, myScore: m.score2, oppScore: m.score1 });
    }
  });

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");

  headRow.innerHTML = `<th style="text-align:left;">${isDoublesFixed() ? 'Team' : 'Player'}</th>`;
  entries.forEach((p, idx) => {
    const th = document.createElement("th");
    th.textContent = `#${idx + 1} ${p.name.length > 8 ? p.name.substring(0, 6) + '...' : p.name}`;
    th.title = p.name;
    headRow.appendChild(th);
  });
  headRow.innerHTML += `<th>Record</th>`;
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  entries.forEach((rowEntry, rIdx) => {
    const tr = document.createElement("tr");
    const nameTd = document.createElement("td");
    nameTd.style.textAlign = "left";
    nameTd.className = "font-bold";
    nameTd.innerHTML = `<span class="cursor-pointer inline-edit-trigger" title="Edit name">#${rIdx + 1} ${escapeHtml(rowEntry.name)} ${icon("edit", "", "sm")}</span>`;
    nameTd.querySelector("span").addEventListener("click", () => openEditModal(rowEntry.id));
    tr.appendChild(nameTd);

    let rowWins = 0;
    let rowLosses = 0;

    entries.forEach((colEntry) => {
      const td = document.createElement("td");

      if (rowEntry.id === colEntry.id) {
        td.className = "diag-cell";
        td.textContent = "-";
      } else {
        const matchesList = matchLookup.get(`${rowEntry.id}_${colEntry.id}`);
        if (!matchesList || matchesList.length === 0) {
          td.textContent = "-";
        } else {
          let wCount = 0;
          let lCount = 0;

          matchesList.forEach(rec => {
            if (rec.won) { rowWins++; wCount++; }
            else { rowLosses++; lCount++; }
          });

          if (matchesList.length === 1) {
            const rec = matchesList[0];
            const cls = rec.won ? "cross-win" : "cross-loss";
            const res = rec.won ? "W" : "L";
            td.innerHTML = `<span class="${cls}" title="${res} ${rec.myScore}-${rec.oppScore} vs ${escapeHtml(colEntry.name)}">${res} ${rec.myScore}-${rec.oppScore}</span>`;
          } else {
            const cls = wCount >= lCount ? "cross-win" : "cross-loss";
            td.innerHTML = `<span class="${cls}" title="${wCount}W - ${lCount}L in ${matchesList.length} matches">${wCount}W - ${lCount}L</span>`;
          }
        }
      }
      tr.appendChild(td);
    });

    const recordTd = document.createElement("td");
    recordTd.innerHTML = `<strong>${rowWins}</strong> - ${rowLosses}`;
    tr.appendChild(recordTd);

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
}

// --- WAIT BOARD ---
function renderFairness() {
  const container = dom.fairnessGrid;
  container.innerHTML = "";
  const data = getActiveData();
  const entries = data.entries;

  if (dom.fairnessMonitorSubtitle) {
    dom.fairnessMonitorSubtitle.textContent = isDoublesMix()
      ? "Fair Shuffle: Fewest games played first, then Longest-Wait & Winner priority. Partners rotate every game."
      : "Longest-Wait-First: Ticket number determines queue position.";
  }

  if (entries.length === 0) {
    container.innerHTML = `
      <div class="empty-grid-cell">
        <div class="empty-state">
          <div class="empty-state-icon">${icon("clock", "", "lg")}</div>
          <h3>Wait board is empty</h3>
          <p>Add ${isDoublesFixed() ? "teams" : "players"} to track wait tickets and rest status.</p>
        </div>
      </div>
    `;
    return;
  }

  const pendingMatches = data.matches.filter(m => !m.isCompleted);
  const liveMatch = pendingMatches.length > 0 ? pendingMatches[0] : null;
  const deckMatch = pendingMatches.length > 1 ? pendingMatches[1] : null;
  const liveIds = new Set(getMatchParticipantIds(liveMatch));
  const deckIds = new Set(getMatchParticipantIds(deckMatch));

  const statsMap = new Map();
  entries.forEach(e => {
    statsMap.set(e.id, { played: 0, won: 0, lost: 0 });
  });
  data.matches.forEach(m => {
    if (!m.isCompleted) return;
    if (isMixMatch(m)) {
      m.teamA.forEach(id => {
        const s = statsMap.get(id);
        if (s) { s.played++; if (m.winnerSide === "A") s.won++; else if (m.winnerSide === "B") s.lost++; }
      });
      m.teamB.forEach(id => {
        const s = statsMap.get(id);
        if (s) { s.played++; if (m.winnerSide === "B") s.won++; else if (m.winnerSide === "A") s.lost++; }
      });
      return;
    }
    const s1 = statsMap.get(m.p1Id);
    const s2 = statsMap.get(m.p2Id);
    if (s1) {
      s1.played++;
      if (m.winnerId === m.p1Id) s1.won++;
      else if (m.winnerId === m.p2Id) s1.lost++;
    }
    if (s2) {
      s2.played++;
      if (m.winnerId === m.p2Id) s2.won++;
      else if (m.winnerId === m.p1Id) s2.lost++;
    }
  });

  const sorted = [...entries].sort((a, b) => {
    if (a.isResting !== b.isResting) return a.isResting ? 1 : -1;
    return (a.waitSeq || 0) - (b.waitSeq || 0);
  });

  sorted.forEach((entry, idx) => {
    const stats = statsMap.get(entry.id) || { played: 0, won: 0, lost: 0 };
    const isPlaying = liveIds.has(entry.id);
    const isDeck = !isPlaying && deckIds.has(entry.id);

    let statusTag = "";
    let cardCls = "fairness-card wait-board-card";
    if (entry.isResting) {
      cardCls += " is-resting-card";
      statusTag = `<span class="wait-tag-resting">${icon("pause", "", "sm")}<span>Resting</span></span>`;
    } else if (isPlaying) {
      cardCls += " is-playing";
      statusTag = `<span class="wait-tag-playing"><span class="status-dot dot-live" aria-hidden="true"></span><span>Playing</span></span>`;
    } else if (isDeck) {
      cardCls += " is-deck";
      statusTag = `<span class="wait-tag-deck"><span class="status-dot dot-next" aria-hidden="true"></span><span>Up Next</span></span>`;
    } else {
      statusTag = `<span class="wait-tag-queue">#${idx + 1} In Line</span>`;
    }

    const lastResBadge = isDoublesMix() && entry.lastResult
      ? `<span class="result-pill ${entry.lastResult === "W" ? "result-pill-w" : "result-pill-l"}" title="Last match result">${entry.lastResult}</span>`
      : "";

    const waitDurationText = formatWaitDuration(entry.lastFinishedAt || entry.addedAt);

    const card = document.createElement("div");
    card.className = cardCls;

    card.innerHTML = `
      <div class="wait-board-header">
        <span class="cursor-pointer inline-edit-trigger wait-board-name" title="Edit name">${escapeHtml(entry.name)} ${lastResBadge} ${icon("edit", "", "sm")}</span>
        ${statusTag}
      </div>
      <div class="wait-board-stats">
        <span>Played: <strong>${stats.played}</strong> (${stats.won}W - ${stats.lost}L)</span>
        <span>Ticket: <strong>#${entry.waitSeq || 0}</strong></span>
      </div>
      <div class="wait-duration-row">
        ${icon("clock", "", "sm")}<span>Waiting: <strong>${waitDurationText}</strong></span>
      </div>
      <div class="wait-board-actions">
        <button type="button" class="btn btn-sm btn-bump-up" title="Bump forward in line" aria-label="Bump ${escapeHtml(entry.name)} forward" ${idx === 0 || entry.isResting ? 'disabled' : ''}>
          ${icon("chevron-up", "", "sm")}<span>Up</span>
        </button>
        <button type="button" class="btn btn-sm btn-bump-down" title="Bump back in line" aria-label="Bump ${escapeHtml(entry.name)} back" ${idx === sorted.length - 1 || entry.isResting ? 'disabled' : ''}>
          ${icon("chevron-down", "", "sm")}<span>Down</span>
        </button>
        <button type="button" class="btn btn-sm btn-play-next" title="Promote to play next" aria-label="Play ${escapeHtml(entry.name)} next" ${isPlaying || entry.isResting ? 'disabled' : ''}>
          ${icon("play", "", "sm")}<span>Next</span>
        </button>
        <button type="button" class="btn btn-sm btn-toggle-rest" title="${entry.isResting ? 'Return to queue' : 'Take a break'}" aria-label="${entry.isResting ? 'Activate' : 'Rest'} ${escapeHtml(entry.name)}">
          ${entry.isResting ? `${icon("play", "", "sm")}<span>Active</span>` : `${icon("pause", "", "sm")}<span>Rest</span>`}
        </button>
      </div>
    `;

    card.querySelector(".cursor-pointer").addEventListener("click", () => openEditModal(entry.id));
    card.querySelector(".btn-bump-up").addEventListener("click", () => handleBumpPlayer(entry.id, -1));
    card.querySelector(".btn-bump-down").addEventListener("click", () => handleBumpPlayer(entry.id, 1));
    card.querySelector(".btn-play-next").addEventListener("click", () => handlePlayFirstEntry(entry.id));
    card.querySelector(".btn-toggle-rest").addEventListener("click", () => togglePlayerRest(entry.id));

    container.appendChild(card);
  });
}

// --- STORAGE & BACKWARD COMPATIBILITY ---
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Could not save to localStorage", e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed) return false;

    if (parsed.singles) state.singles = parsed.singles;
    if (parsed.doubles) state.doubles = parsed.doubles;
    if (parsed.doublesMix) state.doublesMix = parsed.doublesMix;
    if (parsed.category) state.category = parsed.category;
    if (parsed.doublesMode) {
      state.doublesMode = parsed.doublesMode;
    } else if (state.doubles.entries && state.doubles.entries.length > 0 && (!state.doublesMix.entries || state.doublesMix.entries.length === 0)) {
      // Preserve legacy fixed-team Doubles sessions cleanly
      state.doublesMode = "fixed";
    }
    if (parsed.avoidImmediateRematch !== undefined) state.avoidImmediateRematch = parsed.avoidImmediateRematch;

    ["singles", "doubles", "doublesMix"].forEach(cat => {
      const data = state[cat];
      if (!data) return;
      if (!Array.isArray(data.entries)) data.entries = [];
      if (!Array.isArray(data.matches)) data.matches = [];

      let maxSeq = 0;
      const now = Date.now();
      data.entries.forEach((e, idx) => {
        if (!Number.isFinite(e.waitSeq)) e.waitSeq = idx + 1;
        if (!e.addedAt) e.addedAt = now - (data.entries.length - idx) * 60000;
        if (!e.lastFinishedAt) e.lastFinishedAt = e.addedAt;
        if (e.isResting === undefined) e.isResting = false;
        if (cat === "doublesMix") {
          if (e.lastResult === undefined) e.lastResult = null;
          if (e.lastPartnerId === undefined) e.lastPartnerId = null;
        }
        if (e.waitSeq > maxSeq) maxSeq = e.waitSeq;
      });

      if (!data.waitCounter) data.waitCounter = maxSeq;
      if (!data.matchCounter) data.matchCounter = data.matches.filter(m => m.isCompleted).length;
      if (cat === "doublesMix" && !Number.isFinite(data.partnerShuffleSeed)) data.partnerShuffleSeed = 0;
    });

    return true;
  } catch (e) {
    console.warn("Could not load localStorage", e);
    return false;
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Start on DOM ready
window.addEventListener("DOMContentLoaded", init);
