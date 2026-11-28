// Stock movement totals for one item code. Shared by the Summary and Average tabs
// so "Ending Balance" and "Stock On-Hand" always match.
function getItemStock(code) {
  function sum(list) {
    return (list || []).reduce(function(a, r){ return r.itemCode === code ? a + (parseFloat(r.qty)||0) : a; }, 0);
  }
  var b   = STATE.beginning[code] || {};
  var beg = b.qty ? parseFloat(b.qty) : 0;
  var rec = sum(STATE.received), wth = sum(STATE.withdrawal), ret = sum(STATE.returns);
  return {beg: beg, rec: rec, wth: wth, ret: ret, ending: beg + rec - wth + ret};
}

function renderSummary() {
  var body = document.getElementById('summaryBody');
  if (!STATE.items.length) { body.innerHTML = '<tr><td colspan="12"><div class="empty-state"><div class="empty-icon">&#128230;</div><div class="empty-text">No items found</div></div></td></tr>'; return; }

  // Summary shows ALL items from the ITEMCODES tab.
  // ALLOWED_CODES is only used by the Withdrawal tab to restrict which withdrawal
  // records are displayed — it does not limit the Stock Summary.
  var HIDDEN_CODES = ['VG', 'VG_W', 'VG_Y'];
  var q = (document.getElementById('sumSearch') ? document.getElementById('sumSearch').value : '').toLowerCase().trim();
  var items;
  if (sumFilterActive && sumFilteredCodes !== null) {
    items = STATE.items.filter(function(item) { return sumFilteredCodes.indexOf(item.code) !== -1 && HIDDEN_CODES.indexOf(item.code) === -1; });
  } else if (q) {
    items = STATE.items.filter(function(item) {
      return HIDDEN_CODES.indexOf(item.code) === -1 && (item.code.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q));
    });
  } else {
    items = STATE.items.filter(function(item) { return HIDDEN_CODES.indexOf(item.code) === -1; });
  }

  var html = '';
  items.forEach(function(item) {
    var b        = STATE.beginning[item.code] || {};
    var beg      = b.qty ? parseFloat(b.qty) : 0;
    var desc     = b.desc     || item.desc || '';
    var width    = item.width    || b.width    || '';
    var widthUm  = item.widthUm  || b.widthUm  || '';
    var length   = item.length   || b.length   || '';
    var lengthUm = item.lengthUm || b.lengthUm || '';
    var stock = getItemStock(item.code);
    var rec = stock.rec, wth = stock.wth, ret = stock.ret, ending = stock.ending;
    var status = ending <= 0 ? '<span class="pill pill-red">Out of Stock</span>' : ending < 5 ? '<span class="pill pill-amber">Low Stock</span>' : '<span class="pill pill-green">In Stock</span>';
    html += '<tr>'
      + '<td class="td-code">'+item.code+'</td>'
      + '<td>'+desc+'</td>'
      + '<td>'+width+'</td>'
      + '<td>'+widthUm+'</td>'
      + '<td>'+length+'</td>'
      + '<td>'+lengthUm+'</td>'
      + '<td>'+beg+'</td>'
      + '<td style="color:#2E7D32;font-weight:600">'+rec+'</td>'
      + '<td style="color:#C62828;font-weight:600">'+wth+'</td>'
      + '<td style="color:#00695C;font-weight:600">'+ret+'</td>'
      + '<td style="font-weight:700;font-size:15px">'+ending+'</td>'
      + '<td>'+status+'</td>'
      + '</tr>';
  });
  if (!html) html = '<tr><td colspan="12"><div class="empty-state"><div class="empty-icon">&#128269;</div><div class="empty-text">No items match your filter</div></div></td></tr>';
  body.innerHTML = html;
  document.getElementById('summaryBadge').textContent = items.length + (items.length !== STATE.items.length ? ' of ' + STATE.items.length : '') + ' items';

  var totalW = STATE.withdrawal.reduce(function(a,w){ return a+(parseFloat(w.qty)||0); }, 0);
  var totalR = STATE.received.reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
  var totalRet = STATE.returns.reduce(function(a,r){ return a+(parseFloat(r.qty)||0); }, 0);
  document.getElementById('totalItems').textContent = STATE.items.length;
  document.getElementById('totalReceived').textContent = totalR;
  document.getElementById('totalWithdrawn').textContent = totalW;
  document.getElementById('totalReturns').textContent = totalRet;
  if (STATE.lastSync) document.getElementById('lastSync').textContent = formatDate(STATE.lastSync);
  if (STATE.activeTab === 'average') renderAverage();
}

// ---- Summary Tab Filter ----
var sumFilterActive = false;
var sumFilteredCodes = null;

function onSumSearchInput() {
  sumFilterActive = false;
  sumFilteredCodes = null;
  renderSummary();
}

function showFilteredSummary() {
  var q = (document.getElementById('sumSearch').value || '').trim().toLowerCase();
  if (!q) {
    sumFilterActive = false;
    sumFilteredCodes = null;
    renderSummary();
    return;
  }
  var matched = STATE.items.filter(function(item) {
    return item.code.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
  });
  sumFilteredCodes = matched.map(function(i){ return i.code; });
  sumFilterActive = true;
  renderSummary();
}

function clearSumFilter() {
  document.getElementById('sumSearch').value = '';
  sumFilterActive = false;
  sumFilteredCodes = null;
  renderSummary();
}
