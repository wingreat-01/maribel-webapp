function renderPagination(prefix, total) {
  var pages = Math.ceil(total/STATE.pageSize);
  var cur = prefix === 'w' ? STATE.wPage : STATE.rPage;
  var pag = document.getElementById(prefix+'Pagination');
  if (pages <= 1) { pag.style.display='none'; return; }
  pag.style.display = 'flex';
  document.getElementById(prefix+'PageInfo').textContent = 'Showing '+(((cur-1)*STATE.pageSize)+1)+'-'+Math.min(cur*STATE.pageSize,total)+' of '+total;
  document.getElementById(prefix+'Prev').disabled = cur === 1;
  document.getElementById(prefix+'Next').disabled = cur === pages;
  var nums = '';
  var start = Math.max(1, cur-2), end = Math.min(pages, cur+2);
  if (start > 1) nums += '<button class="page-btn" onclick="goPage(\''+prefix+'\',1)">1</button>';
  if (start > 2) nums += '<span style="padding:5px">...</span>';
  for (var i=start;i<=end;i++) nums += '<button class="page-btn'+(i===cur?' active':'')+'" onclick="goPage(\''+prefix+'\','+i+')">'+i+'</button>';
  if (end < pages-1) nums += '<span style="padding:5px">...</span>';
  if (end < pages) nums += '<button class="page-btn" onclick="goPage(\''+prefix+'\','+pages+')">'+pages+'</button>';
  document.getElementById(prefix+'PageNums').innerHTML = nums;
}

function goPage(prefix, page) {
  if (prefix === 'w') { STATE.wPage = page; renderWithdrawal(); }
  else { STATE.rPage = page; renderReceived(); }
}

function changePage(prefix, dir) {
  if (prefix === 'w') { STATE.wPage = Math.max(1, STATE.wPage+dir); renderWithdrawal(); }
  else { STATE.rPage = Math.max(1, STATE.rPage+dir); renderReceived(); }
}

function updateCounts() {}

function showLoading(text) {
  document.getElementById('loadingText').textContent = text || 'Loading...';
  document.getElementById('loadingOverlay').style.display = 'flex';
}
function hideLoading() {
  document.getElementById('loadingOverlay').style.display = 'none';
}

var toastTimer = null;
function showToast(msg, type) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast show ' + (type||'');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove('show'); }, 3500);
}

document.addEventListener('click', function(e) {
  if (!e.target.closest('.search-input-wrap') && !e.target.closest('.item-picker')) {
    document.getElementById('itemPicker').style.display = 'none';
  }
});
