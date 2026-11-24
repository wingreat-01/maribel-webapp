// ── Item Picker state ──
var pickerMatches = [];      // all items matching current typed query
var pickerSelected = {};     // { itemCode: true } — user-ticked items
var activeSearchCodes = [];  // codes actually used in the last search (null = all)

var searchDebounce = null;
function handleSearchInput(val) {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(function() { showPicker(val); }, 180);
}

function showPicker(val) {
  var picker = document.getElementById('itemPicker');
  if (!val || val.length < 1) { picker.style.display = 'none'; pickerMatches = []; return; }
  var v = val.toLowerCase();

  // Build item matches
  var itemMatches = STATE.items.filter(function(item) {
    return item.code.toLowerCase().includes(v) || item.desc.toLowerCase().includes(v);
  });

  pickerMatches = itemMatches;

  if (!pickerMatches.length) { picker.style.display = 'none'; return; }

  // Auto-select ONLY items whose code is an exact prefix-match (case-insensitive)
  // so typing "BPYB" pre-ticks BPYB but not A4_BPYB / BPYB_24X36 etc.
  pickerMatches.forEach(function(item) {
    if (!(item.code in pickerSelected)) {
      pickerSelected[item.code] = item.code.toLowerCase() === v;
    }
  });

  renderPicker();
  document.getElementById('pickerTitle').textContent = pickerMatches.length + ' item' + (pickerMatches.length > 1 ? 's' : '') + ' found — tick to include in search';

  // Position picker below the search input using fixed coords
  var inputEl = document.getElementById('globalSearch');
  var rect = inputEl.getBoundingClientRect();
  picker.style.top = (rect.bottom + 4) + 'px';
  picker.style.left = rect.left + 'px';
  picker.style.display = 'block';
}

function renderPicker() {
  var html = '';
  pickerMatches.forEach(function(item) {
    var checked = !!pickerSelected[item.code];
    var safeCode = item.code.replace(/'/g, "\\'");
    var safeId = item.code.replace(/[^a-zA-Z0-9_-]/g,'_');
    // onmousedown + preventDefault keeps the search input focused so picker stays open
    html += '<div class="picker-row' + (checked ? ' checked' : '') + '" onmousedown="event.preventDefault();togglePickerItem(\'' + safeCode + '\')" id="prow-' + safeId + '">'
      + '<input type="checkbox" class="picker-checkbox" ' + (checked ? 'checked' : '') + ' onmousedown="event.preventDefault()" onclick="event.stopPropagation()">'
      + '<span class="picker-code">' + item.code + '</span>'
      + '<span class="picker-desc">' + item.desc + '</span>'
      + '</div>';
  });
  document.getElementById('pickerList').innerHTML = html;
}

function togglePickerItem(code) {
  pickerSelected[code] = !pickerSelected[code];
  renderPicker();
}

function pickerSelectAll() {
  pickerMatches.forEach(function(item){ pickerSelected[item.code] = true; });
  renderPicker();
}

function pickerClearAll() {
  pickerMatches.forEach(function(item){ pickerSelected[item.code] = false; });
  renderPicker();
}

function pickerSearch() {
  document.getElementById('itemPicker').style.display = 'none';
  // Collect ticked codes
  var ticked = pickerMatches.filter(function(item){ return !!pickerSelected[item.code]; }).map(function(item){ return item.code; });
  activeSearchCodes = ticked.length ? ticked : null;
  renderSelectedTags();
  performSearch();
}

function renderSelectedTags() {
  var strip = document.getElementById('selectedTags');
  if (!activeSearchCodes || !activeSearchCodes.length) { strip.innerHTML = ''; return; }
  var html = activeSearchCodes.map(function(code) {
    return '<span class="sel-tag">' + code + '<span class="sel-tag-x" onclick="removeTagCode(\'' + code.replace(/'/g, "\\'") + '\')">&#10005;</span></span>';
  }).join('');
  strip.innerHTML = html;
}

function removeTagCode(code) {
  if (!activeSearchCodes) return;
  activeSearchCodes = activeSearchCodes.filter(function(c){ return c !== code; });
  if (!activeSearchCodes.length) activeSearchCodes = null;
  renderSelectedTags();
  performSearch();
}

function handleSearchKey(e) {
  if (e.key === 'Enter') {
    // If picker is visible, treat Enter as "search with whatever is ticked (or all if none ticked)"
    var picker = document.getElementById('itemPicker');
    if (picker.style.display !== 'none') {
      pickerSearch();
    } else {
      activeSearchCodes = null;
      performSearch();
    }
    picker.style.display = 'none';
  }
  if (e.key === 'Escape') document.getElementById('itemPicker').style.display = 'none';
}

function performSearch() {
  var q = document.getElementById('globalSearch').value.trim();
  var category = document.getElementById('searchFilter').value;
  var type = document.getElementById('searchType').value;
  if (!q && (!activeSearchCodes || !activeSearchCodes.length)) { clearSearch(); return; }

  // Determine effective codes filter
  var codes = activeSearchCodes; // null = no restriction (use q), array = restrict to these codes

  var wResults = [], rResults = [], retResults = [];

  if (category === 'all' || category === 'withdrawal') {
    wResults = STATE.withdrawal.filter(function(w) {
      if (codes) return codes.indexOf(w.itemCode) !== -1;
      if (type==='item') return (w.itemCode||'').toLowerCase().includes(q.toLowerCase());
      if (type==='cutting') return (w.withdrawalNo||'').toLowerCase().includes(q.toLowerCase());
      if (type==='shipment') return (w.shipmentNo||'').toLowerCase().includes(q.toLowerCase());
      if (type==='customer') return (w.customer||'').toLowerCase().includes(q.toLowerCase());
      return (w.itemCode||'').toLowerCase().includes(q.toLowerCase()) || (w.desc||'').toLowerCase().includes(q.toLowerCase()) || (w.withdrawalNo||'').toLowerCase().includes(q.toLowerCase()) || (w.shipmentNo||'').toLowerCase().includes(q.toLowerCase()) || (w.customer||'').toLowerCase().includes(q.toLowerCase());
    });
  }
  if (category === 'all' || category === 'received') {
    rResults = STATE.received.filter(function(r) {
      if (codes) return codes.indexOf(r.itemCode) !== -1;
      return (r.itemCode||'').toLowerCase().includes(q.toLowerCase()) || (r.desc||'').toLowerCase().includes(q.toLowerCase()) || (r.mrrNo||'').toLowerCase().includes(q.toLowerCase());
    });
  }
  if (category === 'all' || category === 'return') {
    retResults = STATE.returns.filter(function(r) {
      if (codes) return codes.indexOf(r.itemCode) !== -1;
      return (r.itemCode||'').toLowerCase().includes(q.toLowerCase()) || (r.customer||'').toLowerCase().includes(q.toLowerCase());
    });
  }

  var totalW = wResults.reduce(function(a,w){ return a+(parseFloat(w.qty)||0); }, 0);
  var totalR = rResults.reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
  var totalRet = retResults.reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
  var months = {};
  wResults.forEach(function(w) {
    if (!w.date) return;
    var m = (w.date+'').substring(0,7);
    months[m] = (months[m]||0) + (parseFloat(w.qty)||0);
  });
  var monthCount = Object.keys(months).length;
  var avgPerMonth = monthCount ? Math.round(totalW/monthCount) : 0;

  // Compute current stock for the filtered codes
  var matchedCodes = {};
  if (codes) {
    codes.forEach(function(c){ matchedCodes[c] = true; });
  } else {
    wResults.forEach(function(w){ if (w.itemCode) matchedCodes[w.itemCode] = true; });
    rResults.forEach(function(r){ if (r.itemCode) matchedCodes[r.itemCode] = true; });
    retResults.forEach(function(r){ if (r.itemCode) matchedCodes[r.itemCode] = true; });
    STATE.items.forEach(function(item) {
      if (item.code.toLowerCase().includes(q.toLowerCase()) || item.desc.toLowerCase().includes(q.toLowerCase())) {
        matchedCodes[item.code] = true;
      }
    });
  }
  var currentStock = 0;
  Object.keys(matchedCodes).forEach(function(code) {
    var beg = (STATE.beginning[code] && STATE.beginning[code].qty) ? parseFloat(STATE.beginning[code].qty) : 0;
    var rec = STATE.received.filter(function(r){ return r.itemCode === code; }).reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
    var wth = STATE.withdrawal.filter(function(w){ return w.itemCode === code; }).reduce(function(a,w){ return a+(parseFloat(w.qty)||0); }, 0);
    var ret = STATE.returns.filter(function(r){ return r.itemCode === code; }).reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
    currentStock += beg + rec - wth + ret;
  });

  // Label
  var searchLabel = codes ? codes.join(', ') : '"' + q + '"';
  document.getElementById('searchQuery').textContent = searchLabel;
  var statsHtml = '<div class="result-stat"><div class="result-stat-label">&#128230; Current Stock</div><div class="result-stat-value" style="color:#1565C0">'+currentStock+'</div></div>';
  statsHtml += '<div class="result-stat"><div class="result-stat-label">&#8599; Total Withdrawals</div><div class="result-stat-value" style="color:#C62828">'+totalW+'</div></div>';
  statsHtml += '<div class="result-stat"><div class="result-stat-label">&#8600; Total Received</div><div class="result-stat-value" style="color:#2E7D32">'+totalR+'</div></div>';
  statsHtml += '<div class="result-stat"><div class="result-stat-label">&#128200; Avg/Month Withdrawn</div><div class="result-stat-value" style="color:#E65100">'+avgPerMonth+'</div></div>';
  statsHtml += '<div class="result-stat"><div class="result-stat-label">&#8617; Returns</div><div class="result-stat-value" style="color:#00695C">'+totalRet+'</div></div>';
  document.getElementById('resultStats').innerHTML = statsHtml;

  var tableHtml = '';
  if (wResults.length) {
    tableHtml += '<div style="font-size:13px;font-weight:700;color:#C62828;margin:10px 0 6px">Withdrawal Records ('+wResults.length+')</div>';
    tableHtml += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>';
    ['Date','Item Code','Description','Width','Length','Qty','Withdrawal No.','Shipment No.','Customer'].forEach(function(h){ tableHtml+='<th style="background:#F5F8FF;padding:8px 10px;text-align:left;font-size:11px;font-weight:700;color:#607D8B;text-transform:uppercase;border-bottom:2px solid #E3EAF5;white-space:nowrap">'+h+'</th>'; });
    tableHtml += '</tr></thead><tbody>';
    wResults.slice(0,50).forEach(function(w){
      var item = STATE.items.find(function(it){ return it.code === w.itemCode; }) || {};
      var desc = w.desc || item.desc || '—';
      tableHtml+='<tr style="border-bottom:1px solid #F0F0F0"><td style="padding:8px 10px">'+(w.date||'—')+'</td><td style="padding:8px 10px;font-family:monospace;color:#1565C0;font-weight:600">'+(w.itemCode||'—')+'</td><td style="padding:8px 10px">'+desc+'</td><td style="padding:8px 10px">'+(w.width||'—')+'</td><td style="padding:8px 10px">'+(w.length||'—')+'</td><td style="padding:8px 10px;font-weight:700;color:#C62828">'+(w.qty||0)+'</td><td style="padding:8px 10px">'+(w.withdrawalNo||'—')+'</td><td style="padding:8px 10px">'+(w.shipmentNo||'—')+'</td><td style="padding:8px 10px">'+(w.customer||'—')+'</td></tr>';
    });
    tableHtml += '</tbody></table></div>';
  }
  if (rResults.length) {
    tableHtml += '<div style="font-size:13px;font-weight:700;color:#2E7D32;margin:14px 0 6px">Received Records ('+rResults.length+')</div>';
    tableHtml += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr>';
    ['Date','Item Code','Desc','Size','Qty','MRR#','Supplier'].forEach(function(h){ tableHtml+='<th style="background:#F5F8FF;padding:8px 10px;text-align:left;font-size:11px;font-weight:700;color:#607D8B;text-transform:uppercase;border-bottom:2px solid #E3EAF5">'+h+'</th>'; });
    tableHtml += '</tr></thead><tbody>';
    rResults.slice(0,50).forEach(function(r){ tableHtml+='<tr style="border-bottom:1px solid #F0F0F0"><td style="padding:8px 10px">'+(r.date||'—')+'</td><td style="padding:8px 10px;font-family:monospace;color:#1565C0;font-weight:600">'+(r.itemCode||'—')+'</td><td style="padding:8px 10px">'+(r.desc||'—')+'</td><td style="padding:8px 10px">'+(r.size||'—')+'</td><td style="padding:8px 10px;font-weight:700;color:#2E7D32">'+(r.qty||0)+'</td><td style="padding:8px 10px">'+(r.mrrNo||'—')+'</td><td style="padding:8px 10px">'+(r.supplier||'—')+'</td></tr>'; });
    tableHtml += '</tbody></table></div>';
  }
  if (!wResults.length && !rResults.length && !retResults.length) {
    tableHtml = '<div class="empty-state"><div class="empty-icon">&#128269;</div><div class="empty-text">No results found for '+searchLabel+'</div></div>';
  }
  document.getElementById('searchResultsTable').innerHTML = tableHtml;
  document.getElementById('searchResultPanel').style.display = 'block';

  if (STATE.activeTab !== 'search') switchTab('search');
  document.getElementById('searchDetailStats').style.display = 'grid';
  document.getElementById('searchDetailStats').innerHTML = document.getElementById('resultStats').innerHTML;
  document.getElementById('searchDetailContent').innerHTML = tableHtml;
}

function clearSearch() {
  document.getElementById('globalSearch').value = '';
  document.getElementById('itemPicker').style.display = 'none';
  document.getElementById('searchResultPanel').style.display = 'none';
  document.getElementById('searchDetailStats').style.display = 'none';
  document.getElementById('selectedTags').innerHTML = '';
  pickerMatches = [];
  pickerSelected = {};
  activeSearchCodes = [];
  document.getElementById('searchDetailContent').innerHTML = '<div class="empty-state" style="padding:60px 20px;background:#fff;border-radius:12px;box-shadow:var(--shadow);border:1px solid var(--border)"><div class="empty-icon" style="font-size:50px">&#128269;</div><div class="empty-text" style="font-size:15px;margin-top:8px">Use the search bar above to find items</div><div style="font-size:13px;color:#90A4AE;margin-top:6px">Search by item code, description, cutting no., or shipment no.</div></div>';
}
