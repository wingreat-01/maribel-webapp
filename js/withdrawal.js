function renderWithdrawal() {
  var rawSource = (STATE.withdrawalFiltered.length || document.getElementById('wFilter').value || document.getElementById('wDateFrom').value) ? STATE.withdrawalFiltered : STATE.withdrawal;
  var source = rawSource;
  var total = source.length;
  var body = document.getElementById('withdrawalBody');
  if (!total) {
    body.innerHTML = '<tr><td colspan="11"><div class="empty-state"><div class="empty-icon">&#8599;</div><div class="empty-text">No withdrawal records found. Click Sync Now to load from GSheet.</div></div></td></tr>';
    document.getElementById('wPagination').style.display='none';
    document.getElementById('withdrawalBadge').textContent = '0 records';
    return;
  }
  // Clamp page
  var pages = Math.ceil(total / STATE.pageSize);
  if (STATE.wPage < 1) STATE.wPage = 1;
  if (STATE.wPage > pages) STATE.wPage = pages;
  var start = (STATE.wPage - 1) * STATE.pageSize;
  var display = source.slice(start, start + STATE.pageSize);
  var html = '';
  display.forEach(function(w) {
    var item = STATE.items.find(function(it){ return it.code === w.itemCode; }) || {};
    // Always re-resolve desc in case items loaded after withdrawal (race condition)
    if (!w.desc && item.desc) w.desc = item.desc;
    var desc = w.desc || item.desc || '—';
    // Balance comes directly from sheet col K (Avail Bal)
    var bal = (w.balance !== null && w.balance !== undefined && !isNaN(w.balance)) ? w.balance : null;
    var balColor = bal === null ? '#90A4AE' : (bal < 0 ? '#C62828' : (bal === 0 ? '#EF6C00' : '#2E7D32'));
    var balText = bal === null ? '—' : bal;
    html += '<tr>'
      +'<td style="white-space:nowrap">'+(w.date||'—')+'</td>'
      +'<td class="td-code">'+(w.itemCode||'—')+'</td>'
      +'<td style="color:#455A64">'+desc+'</td>'
      +'<td style="color:#546E7A">'+(w.width||'—')+'</td>'
      +'<td style="color:#546E7A">'+(w.length||'—')+'</td>'
      +'<td style="font-weight:700;color:#C62828">'+(w.qty||0)+'</td>'
      +'<td style="font-weight:700;color:'+balColor+'">'+balText+'</td>'
      +'<td><span class="pill pill-blue">'+(w.withdrawalNo||'—')+'</span></td>'
      +'<td><span class="pill pill-blue">'+(w.salesOrderNo||'—')+'</span></td>'
      +'<td>'+(w.customer||'—')+'</td>'
      +'<td><span class="pill pill-blue">'+(w.shipmentNo||'—')+'</span></td>'
      +'</tr>';
  });
  body.innerHTML = html;
  document.getElementById('withdrawalBadge').textContent = 'Showing '+(start+1)+'-'+Math.min(start+STATE.pageSize,total)+' of '+total+' records';
  renderPagination('w', total);
}

// Walks every item's transaction history in chronological order and stores
// the remaining stock after each withdrawal on the withdrawal record itself
// (w._balance). Formula: Beginning + Σ(Received ≤ date) − Σ(Withdrawn ≤ this)
//                        + Σ(Returns ≤ date).
// On ties (same date), Received and Returns are applied BEFORE Withdrawals.
function computeWithdrawalBalances() {
  if (!STATE.withdrawal || !STATE.withdrawal.length) return;

  function dkey(s) {
    if (!s || s === '—') return Number.POSITIVE_INFINITY; // missing dates go last
    var t = Date.parse(s);
    return isNaN(t) ? Number.POSITIVE_INFINITY : t;
  }

  // Build per-item event lists
  var byItem = {};
  function bucket(code) {
    if (!byItem[code]) byItem[code] = [];
    return byItem[code];
  }

  // Beginning is the anchor point, before any dated event
  Object.keys(STATE.beginning || {}).forEach(function(code) {
    bucket(code).push({ts: -Infinity, prio: 0, type: 'beginning',
                       qty: parseFloat((STATE.beginning[code]||{}).qty)||0});
  });
  (STATE.received || []).forEach(function(r) {
    if (!r.itemCode) return;
    bucket(r.itemCode).push({ts: dkey(r.date), prio: 1, type: 'received',
                             qty: parseFloat(r.qty)||0});
  });
  (STATE.returns || []).forEach(function(r) {
    if (!r.itemCode) return;
    bucket(r.itemCode).push({ts: dkey(r.date), prio: 2, type: 'return',
                             qty: parseFloat(r.qty)||0});
  });
  // Withdrawals — keep a reference so we can write the running balance back
  STATE.withdrawal.forEach(function(w, idx) {
    if (!w.itemCode) { w._balance = null; return; }
    bucket(w.itemCode).push({ts: dkey(w.date), prio: 3, type: 'withdrawal',
                             qty: parseFloat(w.qty)||0, ref: w, order: idx});
  });

  Object.keys(byItem).forEach(function(code) {
    var events = byItem[code];
    events.sort(function(a, b) {
      if (a.ts !== b.ts) return a.ts - b.ts;
      if (a.prio !== b.prio) return a.prio - b.prio;
      return (a.order||0) - (b.order||0);
    });
    var bal = 0;
    events.forEach(function(e) {
      if (e.type === 'beginning')      bal  = e.qty;
      else if (e.type === 'received')  bal += e.qty;
      else if (e.type === 'return')    bal += e.qty;
      else if (e.type === 'withdrawal') {
        bal -= e.qty;
        if (e.ref) e.ref._balance = bal;
      }
    });
  });
}

function filterWithdrawal() {
  var q = document.getElementById('wFilter').value.toLowerCase();
  var from = document.getElementById('wDateFrom').value;
  var to = document.getElementById('wDateTo').value;
  STATE.withdrawalFiltered = STATE.withdrawal.filter(function(w) {
    var matchQ = !q || (w.itemCode||'').toLowerCase().includes(q) || (w.desc||'').toLowerCase().includes(q) || (w.withdrawalNo||'').toLowerCase().includes(q) || (w.salesOrderNo||'').toLowerCase().includes(q) || (w.shipmentNo||'').toLowerCase().includes(q) || (w.customer||'').toLowerCase().includes(q);
    return matchQ;
  });
  STATE.wPage = 1;
  renderWithdrawal();
}

function clearWFilter() {
  document.getElementById('wFilter').value = '';
  document.getElementById('wDateFrom').value = '';
  document.getElementById('wDateTo').value = '';
  STATE.withdrawalFiltered = [];
  STATE.wPage = 1;
  renderWithdrawal();
}
