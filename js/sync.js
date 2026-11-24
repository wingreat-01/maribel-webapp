// ===== Sync (Web14.6) - non-blocking + fully parallel =====
// Everything (5 CSVs + 2 Apps Script reads) fires in ONE Promise.all so total
// wall-time = slowest single request, not sum of stages. Each job renders the
// section it affects as soon as it lands (progressive render), so the user
// sees results streaming in rather than a 20s freeze. The UI is never blocked;
// a small pill in the bottom-left shows progress while the user keeps clicking.
var _syncInFlight = false;
function syncNow(opts) {
  opts = opts || {};
  if (!STATE.config.withdrawalUrl) {
    document.getElementById('setupPanel').style.display = 'block';
    showToast('Please configure Google Sheets URL first','error');
    return;
  }
  if (_syncInFlight) {
    if (!opts.silent) showToast('A sync is already running - please wait...', 'error');
    return;
  }
  _syncInFlight = true;

  var btn = document.getElementById('syncBtn');
  if (btn) { btn.textContent = 'Syncing...'; btn.classList.add('loading'); }
  var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

  // --- Non-blocking indicator ---
  var ind = document.getElementById('syncIndicator');
  var indTxt = document.getElementById('syncIndicatorText');
  var indProg = document.getElementById('syncIndicatorProgress');
  if (ind) { ind.className = 'sync-indicator show'; }
  if (indTxt) indTxt.textContent = 'Syncing from Google Sheets...';

  // Helpers: always-resolve wrappers so one bad fetch never blocks the rest.
  function pFetch(url, label) {
    return new Promise(function(resolve) {
      if (!url) { resolve({ok:false, label:label, skipped:true}); return; }
      fetchCSV(url,
        function(text){ resolve({ok:true, label:label, text:text}); },
        function(err){ resolve({ok:false, label:label, error:err}); },
        {force: !!opts.force});  // manual Sync Now bypasses URL cache
    });
  }
  function pAppsScript(action, label) {
    return new Promise(function(resolve) {
      if (!STATE.config.proxyUrl) { resolve({ok:false, label:label, skipped:true}); return; }
      // Hard 10s timeout — if Apps Script doesn't respond, resolve as skipped
      // so Promise.all can still complete and the counter reaches 7/7.
      var settled = false;
      var timer = setTimeout(function() {
        if (settled) return;
        settled = true;
        console.warn('pAppsScript timeout: ' + action);
        resolve({ok:false, label:label, skipped:true, error:'timeout'});
      }, 9000);
      fetchFromAppsScript(action,
        function(rows){
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ok:true, label:label, rows:rows});
        },
        function(err){
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ok:false, label:label, error:err});
        });
    });
  }

  var failed = [];
  var finishedCount = 0;
  var total = 0;

  var jobs = [];
  function addJob(promise, applyFn) {
    total++;
    jobs.push(promise.then(function(r) {
      try { applyFn(r); } catch(e){ console.error('Apply failed for ' + r.label + ':', e); }
      finishedCount++;
      if (indProg) indProg.textContent = finishedCount + '/' + total;
      return r;
    }));
  }

  // 1. Item codes (descriptions enrich everything else)
  addJob(pFetch(ITEMCODE_CSV_URL, 'items'), function(r){
    if (r.ok) {
      var parsed = parseItemCodeCSV(r.text);
      if (parsed.length) {
        parsed.forEach(function(newItem) {
          var existing = STATE.items.find(function(i){ return i.code === newItem.code; });
          if (existing) {
            existing.desc = newItem.desc;
            existing.unit = newItem.unit;
            existing.size = newItem.size;
            if (STATE.beginning[newItem.code]) {
              STATE.beginning[newItem.code].desc = newItem.desc;
              STATE.beginning[newItem.code].unit = newItem.unit;
            }
          } else { STATE.items.push(newItem); }
        });
        STATE.itemCodeData = parsed;
      }
      populateItemSelects();
    } else if (!r.skipped) { failed.push('items'); }
  });

  // 2. Withdrawal CSV - biggest / most-awaited. Progressive render on arrival.
  //    If a "recent" URL is configured, prefer it for fast default sync.
  //    The full history can be pulled on demand via the Load Full History button.
  var withdrawalUrlForSync = STATE.config.withdrawalRecentUrl || STATE.config.withdrawalUrl;
  STATE._lastSyncUsedRecent = !!STATE.config.withdrawalRecentUrl;
  addJob(pFetch(withdrawalUrlForSync, 'withdrawal'), function(r){
    if (r.ok) {
      parseWithdrawalCSV(r.text);
      STATE.withdrawal.forEach(function(w) {
        if (!w.desc) {
          var it = STATE.items.find(function(i){ return i.code === w.itemCode; });
          if (it) w.desc = it.desc || '';
        }
      });
      STATE.withdrawalFiltered = [];
      try { if (typeof renderWithdrawals === 'function') renderWithdrawals(); } catch(e){}
      try { if (typeof renderSummary === 'function') renderSummary(); } catch(e){}
    } else { failed.push('withdrawal'); }
  });

  // 3. Received / Returns / DATA CSVs (legacy optional)
  addJob(pFetch(STATE.config.receivedUrl, 'received'), function(r){
    if (r.ok) parseReceivedCSV(r.text);
    else if (!r.skipped) failed.push('received');
  });
  addJob(pFetch(STATE.config.returnUrl, 'returns'), function(r){
    if (r.ok) parseReturnCSV(r.text);
    else if (!r.skipped) failed.push('returns');
  });
  addJob(pFetch(STATE.config.dataUrl, 'data'), function(r){
    // Skip the legacy CSV parse when Apps Script is configured — read_data below
    // is the authoritative source and reads the correct column mapping.
    // parseDataCSV reads col B as Qty but your sheet has Description in B and
    // BeginningQty in G, which would race and overwrite STATE.beginning with zeros.
    if (r.ok && !STATE.config.proxyUrl) parseDataCSV(r.text);
    else if (!r.ok && !r.skipped) failed.push('data');
  });

  // 6. Read BEGINNING tab from Apps Script backend — authoritative source.
  //    Correctly reads col A=ItemCode, col G=BeginningQty, col I=Remarks.
  //    Sheet edits appear in the frontend on next Sync Now.
  addJob(pAppsScript('read_data', 'beginning'), function(r){
    if (r.ok) {
      applyBackendData(r.rows);
      try { renderBeginning(); renderSummary(); } catch(e){}
    } else if (!r.skipped) { failed.push('beginning'); }
  });

  // 7. Read RECEIVED tab from Apps Script backend — authoritative source.
  //    applyBackendReceived() was previously defined but never wired up here,
  //    so the RECEIVED tab never reflected Google Sheet updates. Fixed.
  addJob(pAppsScript('read_received', 'received-backend'), function(r){
    if (r.ok) {
      applyBackendReceived(r.rows);
      STATE.receivedFiltered = [];
      try { renderReceived(); renderSummary(); } catch(e){}
    } else if (!r.skipped) { failed.push('received-backend'); }
  });

  // 8. Read RETURNS tab from Apps Script backend — authoritative source.
  //    Same fix as above: applyBackendReturns() existed but was never called.
  addJob(pAppsScript('read_returns', 'returns-backend'), function(r){
    if (r.ok) {
      applyBackendReturns(r.rows);
      try { renderReturn(); renderSummary(); } catch(e){}
    } else if (!r.skipped) { failed.push('returns-backend'); }
  });

  // Final pass when all jobs are done.
  Promise.all(jobs).then(function() {
    _syncInFlight = false;
    if (btn) { btn.textContent = 'Sync Now'; btn.classList.remove('loading'); }
    STATE.lastSync = new Date().toISOString();
    saveState();
    try { renderAll(); } catch(e){}

    var elapsed = Math.round(((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0)/100)/10;
    var hardFail = failed.indexOf('withdrawal') !== -1;
    var msg;
    if (hardFail) {
      msg = 'Sync failed (' + elapsed + 's) - withdrawal unreachable';
      if (ind) ind.className = 'sync-indicator show err';
      if (indTxt) indTxt.textContent = msg;
      if (indProg) indProg.textContent = '';
      if (!opts.silent) showToast(msg + '. Check internet / Apps Script URL.','error');
    } else if (failed.length) {
      msg = 'Synced in ' + elapsed + 's (partial: ' + failed.join(', ') + ')';
      if (ind) ind.className = 'sync-indicator show done';
      if (indTxt) indTxt.textContent = msg;
      if (indProg) indProg.textContent = '';
      if (!opts.silent) showToast('Sync done in ' + elapsed + 's. ' + STATE.withdrawal.length + ' withdrawals. Failed: ' + failed.join(', '), 'success');
    } else {
      msg = 'Sync complete - ' + elapsed + 's - ' + STATE.withdrawal.length + ' withdrawals';
      if (ind) ind.className = 'sync-indicator show done';
      if (indTxt) indTxt.textContent = msg;
      if (indProg) indProg.textContent = '';
      if (!opts.silent) showToast(msg, 'success');
    }
    setTimeout(function(){ if (ind && !_syncInFlight) ind.className = 'sync-indicator'; }, hardFail ? 6000 : 2500);
  }).catch(function(err){
    _syncInFlight = false;
    if (btn) { btn.textContent = 'Sync Now'; btn.classList.remove('loading'); }
    if (ind) ind.className = 'sync-indicator show err';
    if (indTxt) indTxt.textContent = 'Sync error: ' + err;
    if (indProg) indProg.textContent = '';
    if (!opts.silent) showToast('Sync error: ' + err, 'error');
  });
}

// Manually fetch the FULL withdrawal CSV (used by Load Full History button).
// Useful when default sync uses the smaller recent-only CSV for speed.
function loadFullWithdrawalHistory() {
  if (!STATE.config.withdrawalUrl) {
    showToast('No full withdrawal URL configured', 'error');
    return;
  }
  var btn = document.getElementById('loadFullHistoryBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Loading full history...'; }
  var ind = document.getElementById('syncIndicator');
  var indTxt = document.getElementById('syncIndicatorText');
  var indProg = document.getElementById('syncIndicatorProgress');
  if (ind) ind.className = 'sync-indicator show';
  if (indTxt) indTxt.textContent = 'Loading full withdrawal history...';
  if (indProg) indProg.textContent = '';
  fetchCSV(STATE.config.withdrawalUrl, function(text){
    parseWithdrawalCSV(text);
    STATE.withdrawal.forEach(function(w) {
      if (!w.desc) {
        var it = STATE.items.find(function(i){ return i.code === w.itemCode; });
        if (it) w.desc = it.desc || '';
      }
    });
    STATE.withdrawalFiltered = [];
    saveState();
    try { renderWithdrawals(); renderSummary(); } catch(e){}
    if (btn) { btn.disabled = false; btn.textContent = '⏬ Load Full History'; }
    if (ind) ind.className = 'sync-indicator show done';
    if (indTxt) indTxt.textContent = 'Full history loaded - ' + STATE.withdrawal.length + ' withdrawals';
    showToast('Full history loaded - ' + STATE.withdrawal.length + ' withdrawals', 'success');
    setTimeout(function(){ if (ind) ind.className = 'sync-indicator'; }, 2500);
  }, function(err){
    if (btn) { btn.disabled = false; btn.textContent = '⏬ Load Full History'; }
    if (ind) ind.className = 'sync-indicator show err';
    if (indTxt) indTxt.textContent = 'Full history load failed: ' + err;
    showToast('Failed to load full history: ' + err, 'error');
    setTimeout(function(){ if (ind) ind.className = 'sync-indicator'; }, 5000);
  }, {force: true});
}

// Auto-sync (Web14.6) — debounced for tab visibility.
//   - Hourly timer skips when the tab is hidden (no point syncing in background)
//   - When the tab becomes visible, sync silently if data is older than 15 min
//   - Background syncs use the non-blocking indicator and silent toasts
var autoSyncTimer = null;
var _visibilityHandlerInstalled = false;
function startAutoSync() {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  autoSyncTimer = setInterval(function() {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (STATE.config.withdrawalUrl) syncNow({silent: true});
  }, 3600000);

  if (!_visibilityHandlerInstalled && typeof document !== 'undefined') {
    _visibilityHandlerInstalled = true;
    document.addEventListener('visibilitychange', function() {
      if (document.hidden) return;
      if (!STATE.config.withdrawalUrl) return;
      var lastSyncMs = STATE.lastSync ? new Date(STATE.lastSync).getTime() : 0;
      var ageMs = lastSyncMs ? (Date.now() - lastSyncMs) : Infinity;
      if (ageMs > 900000) {
        syncNow({silent: true});
      }
    });
  }
}
