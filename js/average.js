// ── AVERAGE TAB ───────────────────────────────────────────────────────────────
// Per item code (same list as the Stock Summary):
//   Total Withdrawn  = withdrawals dated January 1 of the current year up to today
//   Average / Month  = Total Withdrawn ÷ current month number (Jan = 1 … Dec = 12)
//   Stock On-Hand    = Stock Summary "Ending Balance" (getItemStock)
//   Stock Coverage   = Stock On-Hand ÷ Average / Month, in months
var AVG_HIDDEN_CODES = ['VG', 'VG_W', 'VG_Y']; // same codes the Summary hides

function _avgFmt(n, decimals) {
  return n.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
}

function renderAverage() {
  var body = document.getElementById('averageBody');
  if (!body) return;

  var now = new Date();
  var year = now.getFullYear();
  var monthNo = now.getMonth() + 1;
  var yearStart = new Date(year, 0, 1).getTime();
  var monthName = now.toLocaleString('en-US', {month: 'long'});

  document.getElementById('avgThTotal').textContent = 'Total Withdrawn (' + year + ')';
  document.getElementById('avgNote').textContent =
    'Total Withdrawn counts withdrawals from Jan 1, ' + year + ' to today. Average / Month = Total ÷ ' + monthNo +
    ' (' + monthName + '). Stock Coverage = Stock On-Hand ÷ Average / Month.';

  // Year-to-date withdrawn per item, in one pass
  var ytd = {};
  (STATE.withdrawal || []).forEach(function(w) {
    if (!w.itemCode) return;
    var t = Date.parse(w.date);
    if (isNaN(t) || t < yearStart || t > now.getTime()) return;
    ytd[w.itemCode] = (ytd[w.itemCode] || 0) + (parseFloat(w.qty) || 0);
  });

  var q = (document.getElementById('avgSearch').value || '').toLowerCase().trim();
  var items = (STATE.items || []).filter(function(item) {
    if (AVG_HIDDEN_CODES.indexOf(item.code) !== -1) return false;
    return !q || item.code.toLowerCase().includes(q) || (item.desc || '').toLowerCase().includes(q);
  });

  if (!items.length) {
    body.innerHTML = '<tr><td colspan="5"><div class="empty-state"><div class="empty-icon">&#128269;</div><div class="empty-text">' +
      (STATE.items.length ? 'No items match your filter' : 'No items found') + '</div></div></td></tr>';
    document.getElementById('averageBadge').textContent = '0 items';
    return;
  }

  var html = '';
  items.forEach(function(item) {
    var total = ytd[item.code] || 0;
    var avg = total / monthNo;
    var onHand = getItemStock(item.code).ending;
    var coverage, covStyle = '';
    if (avg > 0) {
      var c = Math.max(0, onHand / avg); // negative stock means no coverage left
      coverage = _avgFmt(c, 1);
      covStyle = c < 1 ? 'color:#C62828' : c < 3 ? 'color:#E65100' : 'color:#2E7D32';
    } else {
      coverage = '—'; // no withdrawals this year, coverage cannot be computed
    }
    html += '<tr>'
      + '<td class="td-code" title="' + (item.desc || '').replace(/"/g, '&quot;') + '">' + item.code + '</td>'
      + '<td style="color:#C62828;font-weight:600">' + _avgFmt(total, 0) + '</td>'
      + '<td>' + _avgFmt(avg, 2) + '</td>'
      + '<td style="font-weight:600">' + _avgFmt(onHand, 0) + '</td>'
      + '<td style="font-weight:700;' + covStyle + '">' + coverage + '</td>'
      + '</tr>';
  });
  body.innerHTML = html;
  document.getElementById('averageBadge').textContent =
    items.length + (items.length !== STATE.items.length ? ' of ' + STATE.items.length : '') + ' items';
}
