function renderReceived() {
  var filtered = STATE.receivedFiltered.length || document.getElementById('rFilter').value || document.getElementById('rDateFrom').value ? STATE.receivedFiltered : STATE.received;
  var total = filtered.length;
  var start = (STATE.rPage-1)*STATE.pageSize;
  var pageData = filtered.slice(start, start+STATE.pageSize);
  var body = document.getElementById('receivedBody');
  document.getElementById('receivedBadge').textContent = total + ' records';
  if (!total) { body.innerHTML = '<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">&#8600;</div><div class="empty-text">No received records</div></div></td></tr>'; document.getElementById('rPagination').style.display='none'; return; }
  var html = '';
  pageData.forEach(function(r) {
    var item = STATE.items.find(function(i){ return i.code === r.itemCode; }) || {};
    var srcLabel = r.source==='gsheet' ? 'GSheet'
                  : r.source==='backend' ? 'Shared'
                  : 'Manual';
    var srcClass = r.source==='gsheet' ? 'pill-blue'
                  : r.source==='backend' ? 'pill-blue'
                  : 'pill-gray';
    var canEdit = r.source !== 'gsheet'; // legacy gsheet CSV rows aren't editable from webapp
    var actionsHtml = canEdit
      ? ('<button class="btn-secondary" style="padding:4px 10px;font-size:11px;margin-right:4px" onclick="editReceived(\''+r.id+'\')">✎ Edit</button>'
        +'<button class="btn-secondary" style="padding:4px 10px;font-size:11px;background:#FFEBEE;color:#C62828;border-color:#FFCDD2" onclick="deleteReceived(\''+r.id+'\')">🗑 Delete</button>')
      : '<span style="color:#90A4AE;font-size:11px">read-only</span>';
    html += '<tr><td>'+(r.date||'—')+'</td><td class="td-code">'+(r.itemCode||'—')+'</td><td>'+(r.desc||item.desc||'—')+'</td><td><span class="pill pill-gray">'+(r.size||'—')+'</span></td><td style="font-weight:600;color:#2E7D32">'+(r.qty||0)+'</td><td>'+(r.mrrNo||'—')+'</td><td>'+(r.supplier||'—')+'</td><td>'+(r.remarks||'—')+'</td><td><span class="pill '+srcClass+'">'+srcLabel+'</span></td><td style="white-space:nowrap">'+actionsHtml+'</td></tr>';
  });
  body.innerHTML = html;
  document.getElementById('receivedBadge').textContent = total + ' records';
  renderPagination('r', total);
}

// When non-empty, saveReceived() will UPDATE this existing record instead of creating a new one.
var _editingReceivedId = null;

function saveReceived() {
  var date = document.getElementById('recDate').value;
  var code = document.getElementById('recItem').value;
  var qty = document.getElementById('recQty').value;
  var recWidth = (document.getElementById('recWidth').value || '').trim();
  var recLength = (document.getElementById('recLength').value || '').trim();
  var size = (recWidth && recLength) ? recWidth + 'X' + recLength : (recWidth || recLength || '');
  var mrrNo = document.getElementById('recMRR').value;
  var supplier = document.getElementById('recSupplier').value;
  var remarks = document.getElementById('recRemarks').value;
  if (!date || !code || !qty) { showToast('Date, Item Code, and Quantity are required','error'); return; }
  var item = STATE.items.find(function(i){ return i.code === code; }) || {};
  var isEditing = !!_editingReceivedId;
  var id = isEditing ? _editingReceivedId : ('rec_'+Date.now()+'_'+Math.random().toString(36).substr(2,5));
  var rec = {id:id,date:date,itemCode:code,desc:item.desc,size:size,qty:parseFloat(qty),mrrNo:mrrNo,supplier:supplier,remarks:remarks,source: isEditing ? (STATE.received.find(function(x){return x.id===id;})||{}).source || 'manual' : 'manual'};

  if (isEditing) {
    var idx = STATE.received.findIndex(function(x){ return x.id === id; });
    if (idx >= 0) STATE.received[idx] = rec;
    else STATE.received.push(rec); // fell through (e.g., deleted elsewhere) — just add it
  } else {
    STATE.received.push(rec);
  }

  saveState();
  STATE.receivedFiltered = [];
  renderReceived();
  renderSummary();
  clearRecForm();
  _editingReceivedId = null;
  _updateReceivedFormButtons();

  if (STATE.config.proxyUrl) {
    postToScript({action:'save_received', record: rec}, function(){
      showToast((isEditing?'Updated':'Saved')+' received record — synced to Google Sheet.','success');
    }, function(err){
      showToast((isEditing?'Updated':'Saved')+' locally, sync failed: '+err,'error');
    });
  } else {
    showToast((isEditing?'Updated':'Added')+' received record (local only)','success');
  }
}

// Load an existing received record into the form for editing.
function editReceived(id) {
  var r = STATE.received.find(function(x){ return x.id === id; });
  if (!r) { showToast('Received record not found','error'); return; }
  _editingReceivedId = id;
  document.getElementById('recDate').value     = r.date || '';
  document.getElementById('recItem').value     = r.itemCode || '';
  document.getElementById('recQty').value      = r.qty || '';
  var sizeMatch = (r.size || '').match(/^([^xX]+)[xX](.+)$/);
  var item = STATE.items.find(function(i){ return i.code === r.itemCode; }) || {};
  document.getElementById('recWidth').value  = sizeMatch ? sizeMatch[1].trim() : (item.width || '');
  document.getElementById('recLength').value = sizeMatch ? sizeMatch[2].trim() : (item.length || '');
  document.getElementById('recMRR').value      = r.mrrNo || '';
  document.getElementById('recSupplier').value = r.supplier || '';
  document.getElementById('recRemarks').value  = r.remarks || '';
  _updateReceivedFormButtons();
  document.getElementById('recDate').scrollIntoView({behavior:'smooth', block:'center'});
  showToast('Editing '+id+' — make changes then click Save Changes','success');
}

// Delete a received record (confirm → remove locally → delete in Apps Script).
function deleteReceived(id) {
  var r = STATE.received.find(function(x){ return x.id === id; });
  if (!r) { showToast('Received record not found','error'); return; }
  if (!confirm('Delete this Received record?\n\nItem: '+r.itemCode+'\nQty: '+r.qty+'\nDate: '+r.date)) return;

  STATE.received = STATE.received.filter(function(x){ return x.id !== id; });
  saveState();
  STATE.receivedFiltered = [];
  renderReceived();
  renderSummary();

  if (_editingReceivedId === id) {
    _editingReceivedId = null;
    clearRecForm();
    _updateReceivedFormButtons();
  }

  if (STATE.config.proxyUrl) {
    postToScript({action:'delete_received', id: id}, function(){
      showToast('Deleted received record '+id+' (synced).','success');
    }, function(err){
      showToast('Deleted locally, remote delete failed: '+err,'error');
    });
  } else {
    showToast('Deleted locally (no Apps Script URL configured)','success');
  }
}

// Swap the form's Add/Save button label based on whether we're editing.
function _updateReceivedFormButtons() {
  var btnRow = document.querySelector('#tab-received .btn-row');
  if (!btnRow) return;
  var primary = btnRow.querySelector('.btn-primary');
  var cancel  = btnRow.querySelector('.btn-cancel-edit');
  if (_editingReceivedId) {
    if (primary) primary.textContent = '✓ Save Changes';
    if (!cancel) {
      cancel = document.createElement('button');
      cancel.className = 'btn-secondary btn-cancel-edit';
      cancel.textContent = '✕ Cancel Edit';
      cancel.style.background = '#FFF3E0';
      cancel.style.color = '#E65100';
      cancel.style.borderColor = '#FFE0B2';
      cancel.onclick = function(){
        _editingReceivedId = null;
        clearRecForm();
        _updateReceivedFormButtons();
      };
      btnRow.appendChild(cancel);
    }
  } else {
    if (primary) primary.textContent = '+ Add Received Record';
    if (cancel) cancel.remove();
  }
}

function clearRecForm() {
  ['recDate','recItem','recQty','recWidth','recLength','recMRR','recSupplier','recRemarks'].forEach(function(id){ document.getElementById(id).value = ''; });
}

function filterReceived() {
  var q = document.getElementById('rFilter').value.toLowerCase();
  STATE.receivedFiltered = STATE.received.filter(function(r) {
    return !q || (r.itemCode||'').toLowerCase().includes(q) || (r.desc||'').toLowerCase().includes(q) || (r.mrrNo||'').toLowerCase().includes(q) || (r.supplier||'').toLowerCase().includes(q);
  });
  // Latest received on top; same-date rows keep newest-entered first
  STATE.receivedFiltered = STATE.receivedFiltered
    .map(function(r, i){ var t = Date.parse(r.date); return { r: r, i: i, t: isNaN(t) ? -Infinity : t }; })
    .sort(function(a, b){ return (b.t - a.t) || (b.i - a.i); })
    .map(function(x){ return x.r; });
  STATE.rPage = 1;
  renderReceived();
}

function clearRFilter() {
  document.getElementById('rFilter').value = '';
  document.getElementById('rDateFrom').value = '';
  document.getElementById('rDateTo').value = '';
  STATE.receivedFiltered = [];
  STATE.rPage = 1;
  renderReceived();
}
