// ===== DATA tab backend integration (Web14) =====
// Apps Script /exec 302-redirects to script.googleusercontent.com, and browsers drop
// the POST body when auto-following that redirect (converting it to GET). That meant
// our earlier POST-with-no-cors "succeeded" at the network layer but the Apps Script
// never actually received the JSON body, so the DATA tab stayed empty.
// Fix: send writes as GET with the payload JSON URL-encoded into the query string.
// GET preserves the parameters across the redirect, CORS is allowed, and we can
// actually read the JSON response to confirm the write really happened.
// Fetch a read action (read_received / read_returns) from the Apps Script.
// Returns rows (2D array) through onSuccess, or an error string through onError.
function fetchFromAppsScript(action, onSuccess, onError) {
  var proxy = STATE.config.proxyUrl || '';
  if (!proxy) { onError('No Apps Script URL'); return; }
  var sep = proxy.indexOf('?') >= 0 ? '&' : '?';
  var url = proxy + sep + 'action=' + encodeURIComponent(action);
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var called = false;
  function done(err, rows) {
    if (called) return;
    called = true;
    clearTimeout(timer);
    if (err) onError(err); else onSuccess(rows);
  }
  var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); done('timeout'); }, 8000);
  try {
    fetch(url, {method:'GET', cache:'no-cache', redirect:'follow', signal: ctrl ? ctrl.signal : undefined})
      .then(function(res){ return res.text(); })
      .then(function(txt){
        var obj = null;
        try { obj = JSON.parse(txt); } catch(e) {}
        if (obj && obj.ok) done(null, obj.rows || []);
        else done((obj && obj.error) ? obj.error : ('Non-JSON: ' + txt.slice(0,200)));
      })
      .catch(function(err){ done(String(err && err.message ? err.message : err)); });
  } catch(e) {
    done(String(e && e.message ? e.message : e));
  }
}

// Convert the RECEIVED tab rows (including header row) into STATE.received.
// Expected columns: Date, ItemCode, Qty, Size, MRR, Supplier, Remarks, ID
function applyBackendReceived(rows) {
  if (!rows || rows.length < 2) {
    // Keep only legacy gsheet-sourced rows; drop anything that came from the backend before
    STATE.received = (STATE.received||[]).filter(function(r){ return r.source === 'gsheet'; });
    return;
  }
  var header = rows[0].map(function(h){ return String(h||'').trim().toLowerCase(); });
  function col(name){ return header.indexOf(name); }
  var iDate = col('date'), iCode = col('itemcode'), iQty = col('qty'),
      iSize = col('size'), iMrr = col('mrr'), iSup = col('supplier'),
      iRem = col('remarks'), iId = col('id');
  var backendRecs = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var code = String(iCode >= 0 ? r[iCode] : '').trim();
    if (!code) continue;
    var item = STATE.items.find(function(it){ return it.code === code; }) || {};
    backendRecs.push({
      id:       iId   >= 0 ? String(r[iId]||'').trim()  : '',
      date:     iDate >= 0 ? formatRawDate(String(r[iDate]||'')) : '',
      itemCode: code,
      desc:     item.desc || '',
      size:     iSize >= 0 ? String(r[iSize]||'').trim() : '',
      qty:      iQty  >= 0 ? (parseFloat(r[iQty])||0)   : 0,
      mrrNo:    iMrr  >= 0 ? String(r[iMrr]||'').trim()  : '',
      supplier: iSup  >= 0 ? String(r[iSup]||'').trim()  : '',
      remarks:  iRem  >= 0 ? String(r[iRem]||'').trim()  : '',
      source:   'backend'
    });
  }
  var legacy = (STATE.received||[]).filter(function(r){ return r.source === 'gsheet'; });
  STATE.received = backendRecs.concat(legacy);
}

// Convert the RETURNS tab rows into STATE.returns.
// Expected columns: Date, ItemCode, Qty, Size, Customer, WhdlNo, Remarks, ID
function applyBackendReturns(rows) {
  if (!rows || rows.length < 2) {
    STATE.returns = (STATE.returns||[]).filter(function(r){ return r.source === 'gsheet'; });
    return;
  }
  var header = rows[0].map(function(h){ return String(h||'').trim().toLowerCase(); });
  function col(name){ return header.indexOf(name); }
  var iDate = col('date'), iCode = col('itemcode'), iQty = col('qty'),
      iSize = col('size'), iCust = col('customer'), iWhdl = col('whdlno'),
      iRem = col('remarks'), iId = col('id');
  var backendRecs = [];
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var code = String(iCode >= 0 ? r[iCode] : '').trim();
    if (!code) continue;
    var item = STATE.items.find(function(it){ return it.code === code; }) || {};
    backendRecs.push({
      id:       iId   >= 0 ? String(r[iId]||'').trim()  : '',
      date:     iDate >= 0 ? formatRawDate(String(r[iDate]||'')) : '',
      itemCode: code,
      desc:     item.desc || '',
      unit:     item.unit || '',
      size:     iSize >= 0 ? String(r[iSize]||'').trim() : '',
      qty:      iQty  >= 0 ? (parseFloat(r[iQty])||0)   : 0,
      customer: iCust >= 0 ? String(r[iCust]||'').trim() : '',
      whdlNo:   iWhdl >= 0 ? String(r[iWhdl]||'').trim() : '',
      remarks:  iRem  >= 0 ? String(r[iRem]||'').trim()  : '',
      source:   'backend'
    });
  }
  var legacy = (STATE.returns||[]).filter(function(r){ return r.source === 'gsheet'; });
  STATE.returns = backendRecs.concat(legacy);
}

function postToScript(payload, onSuccess, onError) {
  var proxy = STATE.config.proxyUrl || '';
  if (!proxy) { if (onError) onError('No Apps Script URL configured'); return; }
  var action = (payload && payload.action) || '';
  var sep = proxy.indexOf('?') >= 0 ? '&' : '?';
  var url = proxy + sep + 'action=' + encodeURIComponent(action)
          + '&payload=' + encodeURIComponent(JSON.stringify(payload));
  // Guard against runaway URLs (Apps Script caps around ~8KB on the URL)
  if (url.length > 7500) {
    if (onError) onError('Payload too large for GET (' + url.length + ' chars). Split into smaller batches.');
    return;
  }
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 15000);
  fetch(url, {
    method: 'GET',
    cache: 'no-cache',
    redirect: 'follow',
    signal: ctrl ? ctrl.signal : undefined
  })
  .then(function(res){ return res.text(); })
  .then(function(txt){
    clearTimeout(timer);
    var obj = null;
    try { obj = JSON.parse(txt); } catch(e) { /* not JSON — treat as error */ }
    if (obj && obj.ok) {
      if (onSuccess) onSuccess(obj);
    } else {
      var msg = (obj && obj.error) ? obj.error
              : (txt ? ('Non-JSON response from Apps Script (first 200 chars): ' + txt.slice(0,200))
                     : 'Empty response from Apps Script');
      if (onError) onError(msg);
    }
  })
  .catch(function(err){
    clearTimeout(timer);
    if (onError) onError(String(err && err.message ? err.message : err));
  });
}

// ===== BEGINNING tab: apply rows fetched from Apps Script (read_data action) =====
// Expected: rows[0] = header [ItemCode, Qty, Width, W-UM, Length, L-UM, Remarks]
//           rows[1..n] = data rows (cols A:G only — H:Q ignored).
// This is the authoritative source; it completely replaces STATE.beginning on
// each sync so that changes made directly in the sheet propagate to the frontend.
// It also ensures any item codes present in the BEGINNING sheet are included in
// STATE.items (so they show up in the Beginning tab and Summary), even if they
// are not (yet) in the ITEMCODES CSV.
function applyBackendData(rows) {
  if (!rows || rows.length < 2) return;  // empty sheet — don't wipe local data
  var header = rows[0].map(function(h){ return String(h||'').trim().toLowerCase(); });
  // Column index lookup — fall back to position if header names differ
  function col(name, fallback) {
    var idx = header.indexOf(name);
    return idx >= 0 ? idx : fallback;
  }
  var iCode    = col('itemcode',     0);
  var iDesc    = col('description', -1);
  var iQty     = col('qty',          1);
  var iWidth   = col('width',        2);
  var iWidthUm = col('w-um',         3);
  var iLength  = col('length',       4);
  var iLenUm   = col('l-um',         5);
  var iRemarks = col('remarks',      6);

  var newBeginning = {};
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var code = String(r[iCode] != null ? r[iCode] : '').trim();
    if (!code) continue;

    var desc     = iDesc   >= 0 && iDesc   < r.length ? String(r[iDesc]   || '') : '';
    var qty     = iQty     < r.length ? (parseFloat(r[iQty])     || 0)  : 0;
    var width   = iWidth   < r.length ? String(r[iWidth]   || '') : '';
    var widthUm = iWidthUm < r.length ? String(r[iWidthUm] || '') : '';
    var length  = iLength  < r.length ? String(r[iLength]  || '') : '';
    var lengthUm= iLenUm   < r.length ? String(r[iLenUm]   || '') : '';
    var remarks = iRemarks < r.length ? String(r[iRemarks] || '') : '';

    // Ensure this item code exists in STATE.items so it appears in the UI.
    // Use data from ITEMCODES CSV if available; otherwise create a placeholder.
    var item = STATE.items.find(function(it){ return it.code === code; });
    if (!item) {
      item = {code: code, desc: desc || '', unit: '', size: '', width: width, widthUm: widthUm, length: length, lengthUm: lengthUm};
      STATE.items.push(item);
    } else {
      // Keep dimension data in sync — prefer BEGINNING sheet values if set
      if (desc)     { item.desc     = desc;     }
      if (width)    { item.width    = width;    }
      if (widthUm)  { item.widthUm  = widthUm;  }
      if (length)   { item.length   = length;   }
      if (lengthUm) { item.lengthUm = lengthUm; }
    }

    newBeginning[code] = {
      qty:      qty,
      remarks:  remarks,
      desc:     desc || item.desc || '',
      unit:     item.unit  || '',
      size:     item.size  || '',
      width:    width      || item.width    || '',
      widthUm:  widthUm    || item.widthUm  || '',
      length:   length     || item.length   || '',
      lengthUm: lengthUm   || item.lengthUm || ''
    };
  }

  // Merge: keep any locally-added beginning entries that are not yet in the sheet
  // (e.g. rows added after last sync but before the next push). Sheet values win
  // for codes that exist in both.
  Object.keys(STATE.beginning).forEach(function(k) {
    if (!newBeginning[k]) {
      newBeginning[k] = STATE.beginning[k];
    }
  });

  STATE.beginning = newBeginning;
}

// Push ALL current localStorage state to the DATA tab in one shot.
// This is the "rescue my Brave data" button — run it once from the device that has the real data.
function backupLocalToSheet() {
  if (!STATE.config.proxyUrl) { showToast('Please configure the Apps Script URL first','error'); return; }
  if (!confirm('This will OVERWRITE the DATA tab in your Google Sheet with everything currently saved in this browser.\n\nContinue?')) return;

  var beginningArr = Object.keys(STATE.beginning).map(function(code){
    var b = STATE.beginning[code] || {};
    return {code: code, qty: b.qty||0, remarks: b.remarks||'', desc: b.desc||'', unit: b.unit||''};
  });
  var manualReceived = STATE.received.filter(function(r){ return r.source !== 'gsheet'; });
  var manualReturns = STATE.returns.filter(function(r){ return r.source !== 'gsheet'; });

  showLoading('Backing up to DATA tab...');
  postToScript({
    action: 'backup_all',
    data: {beginning: beginningArr, received: manualReceived, returns: manualReturns}
  }, function(res){
    hideLoading();
    showToast('Backup complete! '+res.written+' rows written to DATA tab.','success');
  }, function(err){
    hideLoading();
    showToast('Backup failed: '+err,'error');
  });
}

// GitHub Pages Fetch Strategy:
// 1. Direct fetch — works for published Google Sheet CSVs (they allow CORS).
// 2. Apps Script proxy (Code.gs) — reliable fallback; handles any URL.
// 3. allorigins.win — last resort public proxy.
// Each attempt has a 5s timeout before moving to the next.
// In-memory URL cache (Web14.6).
// Service Workers don't work for HTML opened from file://, so we de-dupe
// in-process. TTL kept short (30s) so we never serve genuinely stale data
// in a normal session — its job is purely to skip redundant network calls
// when sync events fire close together (e.g. tab-focus + hourly timer).
var _urlCache = {};
var URL_CACHE_TTL_MS = 30000;

function fetchCSV(url, onSuccess, onError, opts) {
  opts = opts || {};
  // Cache hit short-circuit
  if (!opts.force && url && _urlCache[url] && (Date.now() - _urlCache[url].ts) < URL_CACHE_TTL_MS) {
    var cached = _urlCache[url].text;
    setTimeout(function(){ onSuccess(cached); }, 0);
    return;
  }
  var proxy = STATE.config.proxyUrl || '';
  var enc = encodeURIComponent(url);
  var attempts = [];

  // 1. Direct — fastest for published docs.google.com CSVs
  attempts.push({url: url, type: 'text', name: 'direct'});

  // 2. User's Apps Script proxy (reliable fallback)
  if (proxy) attempts.push({url: proxy + '?url=' + enc, type: 'text', name: 'appsScript'});

  // 3. corsproxy.io — fast public proxy
  attempts.push({url: 'https://corsproxy.io/?' + enc, type: 'text', name: 'corsproxy'});

  // 4. allorigins JSON (last-resort public proxy)
  attempts.push({
    url: 'https://api.allorigins.win/get?url=' + enc,
    type: 'json',
    extract: function(j) { return j && j.contents ? j.contents : null; },
    name: 'allorigins'
  });

  // Remember which attempt worked last time and try it first on the next fetch
  if (STATE._lastGoodAttempt) {
    for (var i = 0; i < attempts.length; i++) {
      if (attempts[i].name === STATE._lastGoodAttempt && i > 0) {
        var best = attempts.splice(i, 1)[0];
        attempts.unshift(best);
        break;
      }
    }
  }

  function isGoodCSV(t) {
    if (!t || t.length < 5) return false;
    var s = t.trim();
    if (s.startsWith('<!') || s.startsWith('<html') || s.startsWith('<HTML')) return false;
    return true;
  }

  function tryFetch(idx) {
    if (idx >= attempts.length) { onError('All ' + attempts.length + ' attempts failed'); return; }
    var a = attempts[idx];
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timeoutId = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 5000);

    fetch(a.url, {cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined})
      .then(function(res) {
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return a.type === 'json' ? res.json() : res.text();
      })
      .then(function(data) {
        var text = a.type === 'json' ? (a.extract ? a.extract(data) : null) : data;
        if (isGoodCSV(text)) {
          STATE._lastGoodAttempt = a.name;
          if (url) _urlCache[url] = {text: text, ts: Date.now()};
          onSuccess(text);
        } else {
          tryFetch(idx + 1);
        }
      })
      .catch(function(){ clearTimeout(timeoutId); tryFetch(idx + 1); });
  }
  tryFetch(0);
}
