function filterBegGroup(prefix) {
  document.getElementById('begSearch').value = prefix;
  renderBeginning();
}

var begFilterActive = false; // tracks if "Show" button was used
var begFilteredCodes = null; // null = show all, array = filtered codes

function onBegSearchInput() {
  // Reset filter-active state when user types — they need to click Show again
  begFilterActive = false;
  begFilteredCodes = null;
  renderBeginning();
}

function showFilteredBeginning() {
  var q = (document.getElementById('begSearch').value || '').trim().toLowerCase();
  if (!q) {
    begFilterActive = false;
    begFilteredCodes = null;
    renderBeginning();
    return;
  }
  var matched = STATE.items.filter(function(item) {
    return item.code.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
  });
  begFilteredCodes = matched.map(function(i){ return i.code; });
  begFilterActive = true;
  renderBeginning();
}

function clearBegFilter() {
  document.getElementById('begSearch').value = '';
  begFilterActive = false;
  begFilteredCodes = null;
  renderBeginning();
}

function renderBeginning() {
  var body = document.getElementById('beginningBody');
  var q = (document.getElementById('begSearch') ? document.getElementById('begSearch').value : '').toLowerCase().trim();
  var items;
  if (begFilterActive && begFilteredCodes !== null) {
    items = STATE.items.filter(function(item) { return begFilteredCodes.indexOf(item.code) !== -1; });
  } else if (q) {
    items = STATE.items.filter(function(item) {
      return item.code.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
    });
  } else {
    items = STATE.items;
  }
  var html = '';
  items.forEach(function(item) {
    var b = STATE.beginning[item.code] || {qty:0, remarks:''};
    var qty = (b.qty !== undefined && b.qty !== null) ? b.qty : 0;
    var remarks = b.remarks || '';
    var iWidth    = item.width    || '';
    var iWidthUm  = item.widthUm  || '';
    var iLength   = item.length   || '';
    var iLengthUm = item.lengthUm || '';
    var safeId = item.code.replace(/[^a-zA-Z0-9_-]/g,'_');
    html += '<tr>'
      +'<td class="td-code">'+item.code+' <span class="beg-save-dot" id="begdot-'+safeId+'" style="display:inline-block;width:7px;height:7px;border-radius:50%;margin-left:4px;vertical-align:middle"></span></td>'
      +'<td style="color:#455A64">'+item.desc+'</td>'
      +'<td style="text-align:center;font-size:12px;color:#263238">'+iWidth+'</td>'
      +'<td style="text-align:center;font-size:12px;color:#607D8B">'+iWidthUm+'</td>'
      +'<td style="text-align:center;font-size:12px;color:#263238">'+iLength+'</td>'
      +'<td style="text-align:center;font-size:12px;color:#607D8B">'+iLengthUm+'</td>'
      +'<td><input type="number" class="form-input beg-qty-input" data-code="'+item.code+'" value="'+qty+'" min="0" style="padding:6px 10px;font-size:13px;font-weight:700;width:110px;text-align:center" placeholder="0" oninput="onBegQtyChange(this)"></td>'
      +'<td><input type="text" class="form-input beg-rem-input" data-code="'+item.code+'" value="'+remarks+'" style="padding:6px 10px;font-size:12px;width:100%" placeholder="optional notes" oninput="onBegRemarksChange(this)"></td>'
      +'</tr>';
  });
  if (!html) html = '<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">&#128269;</div><div class="empty-text">No items match your search</div></div></td></tr>';
  body.innerHTML = html;
  var setCount = Object.keys(STATE.beginning).filter(function(k){ return STATE.beginning[k] && STATE.beginning[k].qty > 0; }).length;
  document.getElementById('beginningBadge').textContent = setCount + ' items with beginning stock';
}

function saveAllBeginning() {
  var qtyInputs = document.querySelectorAll('.beg-qty-input');
  var saved = 0;
  var items = [];
  qtyInputs.forEach(function(input) {
    var code = input.getAttribute('data-code');
    var qty = parseFloat(input.value) || 0;
    var remEl = document.querySelector('.beg-rem-input[data-code="'+code+'"]');
    var remarks = remEl ? remEl.value : '';
    var item = STATE.items.find(function(i){ return i.code === code; }) || {};
    STATE.beginning[code] = {qty: qty, remarks: remarks, desc: item.desc, unit: item.unit, size: item.size||'', width: item.width||'', widthUm: item.widthUm||'', length: item.length||'', lengthUm: item.lengthUm||''};
    items.push({code: code, qty: qty, remarks: remarks, desc: item.desc||'', unit: item.unit||'', size: item.size||'', width: item.width||'', widthUm: item.widthUm||'', length: item.length||'', lengthUm: item.lengthUm||''});
    saved++;
  });
  saveState();
  renderSummary();
  renderBeginning();

  // Push to DATA tab so coworkers see same numbers
  if (STATE.config.proxyUrl) {
    postToScript({action:'save_beginning_bulk', items: items}, function(){
      showToast('Saved ' + saved + ' beginning rows locally + DATA tab.', 'success');
    }, function(err){
      showToast('Saved locally, but DATA tab sync failed: '+err, 'error');
    });
  } else {
    showToast('Saved beginning stock for ' + saved + ' items (local only — configure Apps Script to share).', 'success');
  }
}

// Live-update summary when beginning qty changes + auto-save to DATA tab (debounced)
function onBegQtyChange(input) {
  var code = input.getAttribute('data-code');
  var qty = parseFloat(input.value) || 0;
  var item = STATE.items.find(function(i){ return i.code === code; }) || {};
  var existing = STATE.beginning[code] || {};
  STATE.beginning[code] = {qty: qty, remarks: existing.remarks || '', desc: item.desc, unit: item.unit, size: item.size||'', width: item.width||'', widthUm: item.widthUm||'', length: item.length||'', lengthUm: item.lengthUm||''};
  renderSummary();
  scheduleBegAutoSave(code);
}

function onBegRemarksChange(input) {
  var code = input.getAttribute('data-code');
  var remarks = input.value;
  var item = STATE.items.find(function(i){ return i.code === code; }) || {};
  var existing = STATE.beginning[code] || {};
  STATE.beginning[code] = {qty: existing.qty || 0, remarks: remarks, desc: item.desc, unit: item.unit, size: item.size||'', width: item.width||existing.width||'', widthUm: item.widthUm||existing.widthUm||'', length: item.length||existing.length||'', lengthUm: item.lengthUm||existing.lengthUm||''};
  scheduleBegAutoSave(code);
}

// Debounced per-row auto-save: waits 1.5s after last input, then POSTs one row.
// Keeps Apps Script request count sane (typing "1234" = 1 save, not 4).
var begAutoSaveTimers = {};
function scheduleBegAutoSave(code) {
  saveState(); // always persist to localStorage immediately
  if (!STATE.config.proxyUrl) { setBegDot(code, 'local'); return; }
  setBegDot(code, 'pending');
  if (begAutoSaveTimers[code]) clearTimeout(begAutoSaveTimers[code]);
  begAutoSaveTimers[code] = setTimeout(function() {
    var b = STATE.beginning[code] || {};
    postToScript(
      {action:'save_beginning_single', item: {code: code, qty: b.qty||0, remarks: b.remarks||'', desc: b.desc||'', unit: b.unit||'', size: b.size||'', width: b.width||'', widthUm: b.widthUm||'', length: b.length||'', lengthUm: b.lengthUm||''}},
      function(){ setBegDot(code, 'ok'); },
      function(err){ setBegDot(code, 'err'); console.warn('Auto-save failed for '+code+': '+err); showToast('Save failed for '+code+': '+err, 'error'); }
    );
  }, 1500);
}

function setBegDot(code, state) {
  var safeId = code.replace(/[^a-zA-Z0-9_-]/g,'_');
  var dot = document.getElementById('begdot-' + safeId);
  if (!dot) return;
  dot.title = {pending:'Saving...', ok:'Saved to DATA tab', err:'Save failed', local:'Saved locally only'}[state] || '';
  dot.style.background = {pending:'#FFC107', ok:'#4CAF50', err:'#F44336', local:'#90A4AE'}[state] || 'transparent';
  if (state === 'ok') {
    setTimeout(function(){
      if (dot && dot.style.background === 'rgb(76, 175, 80)') dot.style.background = 'transparent';
    }, 2000);
  }
}

function saveBeginning() {
  var code = document.getElementById('begItemCode').value;
  var qty = document.getElementById('begQty').value;
  var remarks = document.getElementById('begRemarks').value;
  if (!code) { showToast('Please select an item code','error'); return; }
  if (qty === '' || isNaN(qty)) { showToast('Please enter a valid quantity','error'); return; }
  var item = STATE.items.find(function(i){ return i.code === code; }) || {};
  STATE.beginning[code] = {qty: parseFloat(qty), remarks: remarks, desc: item.desc, unit: item.unit, size: item.size||'', width: item.width||'', widthUm: item.widthUm||'', length: item.length||'', lengthUm: item.lengthUm||''};
  saveState();
  renderBeginning();
  renderSummary();
  clearBegForm();
  showToast('Beginning stock saved for '+code,'success');
}

function clearBegForm() {
  document.getElementById('begItemCode').value = '';
  document.getElementById('begDescription').value = '';
  document.getElementById('begUnits').value = '';
  document.getElementById('begQty').value = '';
  document.getElementById('begRemarks').value = '';
}

function deleteBeginning(code) {
  if (!confirm('Delete beginning inventory for '+code+'?')) return;
  delete STATE.beginning[code];
  saveState();
  renderBeginning();
  renderSummary();
  showToast('Deleted beginning for '+code,'success');
}
