// ── AVERAGE TAB ───────────────────────────────────────────────────────────────
// Per item code (same list as the Stock Summary):
//   Total Withdrawn  = withdrawals dated January 1 of the current year up to today
//   Average / Month  = Total Withdrawn ÷ current month number (Jan = 1 … Dec = 12)
//   Stock On-Hand    = Stock Summary "Ending Balance" (getItemStock)
//   Stock Coverage   = Stock On-Hand ÷ Average / Month, in months
var AVG_HIDDEN_CODES = ['VG', 'VG_W', 'VG_Y']; // same codes the Summary hides

// Items the user ticked "Hide" on. Saved in this browser only (localStorage).
var AVG_USER_HIDDEN_KEY = 'ymcc_avg_hidden';
var avgUserHidden = (function() {
  try {
    var list = JSON.parse(localStorage.getItem(AVG_USER_HIDDEN_KEY) || '[]');
    var map = {};
    if (Array.isArray(list)) list.forEach(function(code) { map[code] = true; });
    return map;
  } catch (e) { return {}; }
})();

function _saveAvgHidden() {
  try { localStorage.setItem(AVG_USER_HIDDEN_KEY, JSON.stringify(Object.keys(avgUserHidden))); } catch (e) {}
}

function toggleAverageHidden(code, hide) {
  if (hide) avgUserHidden[code] = true;
  else delete avgUserHidden[code];
  _saveAvgHidden();
  renderAverage();
}

function unhideAllAverage() {
  avgUserHidden = {};
  _saveAvgHidden();
  renderAverage();
}

function _avgFmt(n, decimals) {
  return n.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
}

function _avgEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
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

  var allItems = (STATE.items || []).filter(function(item) {
    return AVG_HIDDEN_CODES.indexOf(item.code) === -1;
  });
  var hiddenCount = allItems.filter(function(item) { return avgUserHidden[item.code]; }).length;
  var showHidden = document.getElementById('avgShowHidden').checked;
  document.getElementById('avgHiddenCount').textContent = '(' + hiddenCount + ')';
  document.getElementById('avgUnhideAll').style.display = hiddenCount ? '' : 'none';

  var q = (document.getElementById('avgSearch').value || '').toLowerCase().trim();
  var items = allItems.filter(function(item) {
    if (avgUserHidden[item.code] && !showHidden) return false;
    return !q || item.code.toLowerCase().includes(q) || (item.desc || '').toLowerCase().includes(q);
  });

  var badge = items.length + ' items';
  if (hiddenCount) badge += ' · ' + hiddenCount + ' hidden';
  document.getElementById('averageBadge').textContent = badge;

  if (!items.length) {
    var msg = !allItems.length ? 'No items found'
            : q ? 'No items match your filter'
            : 'All items are hidden';
    body.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">&#128269;</div><div class="empty-text">' +
      msg + '</div></div></td></tr>';
    return;
  }

  var html = '';
  items.forEach(function(item) {
    var isHidden = !!avgUserHidden[item.code];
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
    var code = _avgEsc(item.code);
    html += '<tr' + (isHidden ? ' style="opacity:0.45"' : '') + '>'
      + '<td style="text-align:center"><input type="checkbox" style="width:15px;height:15px;accent-color:#1565C0;cursor:pointer"'
      +   ' title="' + (isHidden ? 'Unhide' : 'Hide') + ' this item"' + (isHidden ? ' checked' : '')
      +   ' data-code="' + code + '" onchange="toggleAverageHidden(this.getAttribute(\'data-code\'), this.checked)"></td>'
      + '<td class="td-code" title="' + _avgEsc(item.desc) + '">' + code + '</td>'
      + '<td style="color:#C62828;font-weight:600">' + _avgFmt(total, 0) + '</td>'
      + '<td>' + _avgFmt(avg, 2) + '</td>'
      + '<td style="font-weight:600">' + _avgFmt(onHand, 0) + '</td>'
      + '<td style="font-weight:700;' + covStyle + '">' + coverage + '</td>'
      + '</tr>';
  });
  body.innerHTML = html;
}
