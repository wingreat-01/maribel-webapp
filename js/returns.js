function renderReturn() {
  var body = document.getElementById('returnBody');
  if (!STATE.returns.length) { body.innerHTML = '<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">&#8617;</div><div class="empty-text">No return records</div></div></td></tr>'; return; }
  var html = '';
  STATE.returns.forEach(function(r) {
    html += '<tr><td>'+(r.date||'—')+'</td><td class="td-code">'+(r.itemCode||'—')+'</td><td>'+(r.desc||'—')+'</td><td><span class="pill pill-gray">'+(r.unit||'—')+'</span></td><td style="font-weight:600;color:#00695C">'+(r.qty||0)+'</td><td>'+(r.size||'—')+'</td><td>'+(r.customer||'—')+'</td><td>'+(r.whdlNo||'—')+'</td><td>'+(r.remarks||'—')+'</td></tr>';
  });
  body.innerHTML = html;
  document.getElementById('returnBadge').textContent = STATE.returns.length + ' records';
}

function saveReturn() {
  var date = document.getElementById('retDate').value;
  var code = document.getElementById('retItem').value;
  var qty = document.getElementById('retQty').value;
  var size = document.getElementById('retSize').value;
  var customer = document.getElementById('retCustomer').value;
  var whdlNo = document.getElementById('retWhdlNo').value;
  var remarks = document.getElementById('retRemarks').value;
  if (!date || !code || !qty) { showToast('Date, Item Code, and Quantity are required','error'); return; }
  var item = STATE.items.find(function(i){ return i.code === code; }) || {};
  var id = 'ret_'+Date.now()+'_'+Math.random().toString(36).substr(2,5);
  var rec = {id:id,date:date,itemCode:code,desc:item.desc,unit:item.unit,size:size,qty:parseFloat(qty),customer:customer,whdlNo:whdlNo,remarks:remarks,source:'manual'};
  STATE.returns.push(rec);
  saveState();
  renderReturn();
  renderSummary();
  clearRetForm();

  if (STATE.config.proxyUrl) {
    postToScript({action:'save_return', record: rec}, function(){
      showToast('Return saved locally + DATA tab.','success');
    }, function(err){
      showToast('Saved locally, DATA tab sync failed: '+err,'error');
    });
  } else {
    showToast('Return record saved (local only)','success');
  }
}

function clearRetForm() {
  ['retDate','retItem','retDesc','retUnits','retQty','retSize','retCustomer','retWhdlNo','retRemarks'].forEach(function(id){ var el=document.getElementById(id); if(el) el.value=''; });
}
