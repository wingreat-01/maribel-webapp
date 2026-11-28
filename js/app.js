function init() {
  loadState();
  // Hard-coded current URLs (overwrite any stale localStorage values so every
  // browser — yours or coworker's — picks up the latest deployment automatically).
  // ── IMPORTANT: Replace this with your own Apps Script Web App URL after deploying Code.gs ──
  STATE.config.proxyUrl = 'https://script.google.com/macros/s/AKfycbxJ3eW5ygBLDJSWMo50CMVcO3YRvAQwfhsH7DRXuTx3hZ3hlEdxwkS2_20tVOBLBHp-eA/exec';
  STATE.config.withdrawalUrl = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzQDca-tpfhqLkePumDjV1IrY0Z2YXXJI9EwZtXOuuUORjpG2-Fg-Ro5uqn6csb4IT7-MAM2GSzAIH/pub?gid=1565040271&single=true&output=csv';
  STATE.config.dataUrl = '';
  saveState();
  if (document.getElementById('proxyUrl')) document.getElementById('proxyUrl').value = STATE.config.proxyUrl;
  if (document.getElementById('gsheetWithdrawal')) document.getElementById('gsheetWithdrawal').value = STATE.config.withdrawalUrl;
  if (document.getElementById('gsheetWithdrawalRecent')) document.getElementById('gsheetWithdrawalRecent').value = STATE.config.withdrawalRecentUrl || '';
  if (document.getElementById('gsheetReceived')) document.getElementById('gsheetReceived').value = STATE.config.receivedUrl || '';
  if (document.getElementById('gsheetReturn')) document.getElementById('gsheetReturn').value = STATE.config.returnUrl || '';
  if (document.getElementById('gsheetData')) document.getElementById('gsheetData').value = STATE.config.dataUrl || '';

  if (STATE.lastSync) {
    document.getElementById('lastSync').textContent = formatDate(STATE.lastSync);
  }

  if (STATE.config.withdrawalUrl) {
    document.getElementById('setupPanel').style.display = 'none';
  }

  // === Stale-While-Revalidate boot (Web14.6) ===
  // 1. Show whatever we have in cache INSTANTLY — no waiting on any network.
  populateItemSelects();
  renderAll();

  // 2. Decide whether we need to refresh.
  //    - If we have no cached withdrawals yet, sync immediately (visible).
  //    - If cache is fresh (<5 min), don't refresh on boot — auto-sync handles it.
  //    - Otherwise refresh silently in the background.
  var hasCache = (STATE.withdrawal && STATE.withdrawal.length > 0);
  var lastSyncMs = STATE.lastSync ? new Date(STATE.lastSync).getTime() : 0;
  var ageMs = lastSyncMs ? (Date.now() - lastSyncMs) : Infinity;

  if (STATE.config.withdrawalUrl) {
    if (!hasCache) {
      setTimeout(function(){ syncNow(); }, 50);
    } else if (ageMs > 300000) {
      setTimeout(function(){ syncNow({silent: true}); }, 200);
    } else {
      loadItemCodeSheet(function(){ populateItemSelects(); });
    }
  } else {
    loadItemCodeSheet(function() {
      populateItemSelects();
      renderAll();
    });
  }

  startAutoSync();
}

function switchTab(tab) {
  // PIN-protected tabs: show PIN modal if not yet unlocked this session
  var PIN_PROTECTED = ['beginning','received'];
  if (PIN_PROTECTED.indexOf(tab) !== -1 && !_pinUnlocked) {
    _pinTargetTab = tab;
    _pinInput = '';
    _updatePinDots();
    document.getElementById('pinError').textContent = '';
    document.getElementById('pinOverlay').classList.add('show');
    return;
  }
  _doSwitchTab(tab);
}

function _doSwitchTab(tab) {
  // Always close the item picker and clear its state when switching tabs
  var picker = document.getElementById('itemPicker');
  if (picker) picker.style.display = 'none';
  if (typeof pickerMatches !== 'undefined') pickerMatches = [];
  if (typeof pickerSelected !== 'undefined') pickerSelected = {};
  if (typeof activeSearchCodes !== 'undefined') activeSearchCodes = [];
  var tagsEl = document.getElementById('selectedTags');
  if (tagsEl) tagsEl.innerHTML = '';
  var gSearch = document.getElementById('globalSearch');
  if (gSearch) gSearch.value = '';
  var srEl = document.getElementById('searchResultPanel');
  if (srEl) srEl.style.display = 'none';

  STATE.activeTab = tab;
  document.querySelectorAll('.tab-panel').forEach(function(p){ p.classList.remove('active'); });
  document.querySelectorAll('.nav-tab').forEach(function(t){ t.classList.remove('active'); });
  document.getElementById('tab-'+tab).classList.add('active');
  var tabs = ['summary','beginning','withdrawal','received','return','search','calc','average'];
  var idx = tabs.indexOf(tab);
  document.querySelectorAll('.nav-tab')[idx].classList.add('active');
  if (tab === 'average') renderAverage();
}

function renderAll() {
  renderSummary();
  renderBeginning();
  renderWithdrawal();
  renderReceived();
  renderReturn();
  updateCounts();
}

window.addEventListener('DOMContentLoaded', init);
