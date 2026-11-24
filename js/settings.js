function toggleSetupPanel() {
  var p = document.getElementById('setupPanel');
  if (!p) return;
  if (p.style.display === 'none' || !p.style.display) {
    p.style.display = 'block';
    p.scrollIntoView({behavior:'smooth', block:'start'});
  } else {
    p.style.display = 'none';
  }
}

function saveConfig() {
  STATE.config.proxyUrl = document.getElementById('proxyUrl').value.trim();
  STATE.config.withdrawalUrl = document.getElementById('gsheetWithdrawal').value.trim();
  var wRecentEl = document.getElementById('gsheetWithdrawalRecent');
  STATE.config.withdrawalRecentUrl = wRecentEl ? wRecentEl.value.trim() : (STATE.config.withdrawalRecentUrl||'');
  STATE.config.receivedUrl = document.getElementById('gsheetReceived').value.trim();
  STATE.config.returnUrl = document.getElementById('gsheetReturn').value.trim();
  var dataEl = document.getElementById('gsheetData');
  STATE.config.dataUrl = dataEl ? dataEl.value.trim() : (STATE.config.dataUrl||'');
  if (!STATE.config.withdrawalUrl) { showToast('Please enter the Withdrawal sheet URL','error'); return; }
  saveState();
  document.getElementById('setupPanel').style.display = 'none';
  showToast('Config saved! Syncing...','success');
  syncNow();
}

function testUrl() {
  var proxy = document.getElementById('proxyUrl').value.trim();
  var csvUrl = document.getElementById('gsheetWithdrawal').value.trim();
  var box = document.getElementById('urlTestResult');
  box.style.display = 'block';
  if (!csvUrl) { box.style.background='#FFEBEE'; box.style.color='#C62828'; box.innerHTML='&#9940; Please paste your Withdrawal CSV URL first.'; return; }
  if (!proxy) {
    box.style.background='#FFF8E1'; box.style.color='#E65100';
    box.innerHTML='&#9888; No Apps Script proxy URL entered. Trying public proxies (may be slow or fail)...';
  } else {
    box.style.background='#E3F2FD'; box.style.color='#1565C0';
    box.innerHTML='&#128260; Testing connection via your Apps Script proxy...';
  }
  // Temporarily set proxy in state for the test
  var savedProxy = STATE.config.proxyUrl;
  STATE.config.proxyUrl = proxy;
  fetchCSV(csvUrl, function(text) {
    STATE.config.proxyUrl = savedProxy;
    var lines = text.trim().split('\n').filter(function(l){ return l.trim(); });
    box.style.background='#E8F5E9'; box.style.color='#2E7D32';
    box.innerHTML='&#9989; <strong>Connection successful!</strong> Got <strong>' + lines.length + ' rows</strong> of data. Click Save &amp; Connect to proceed.';
  }, function(err) {
    STATE.config.proxyUrl = savedProxy;
    box.style.background='#FFEBEE'; box.style.color='#C62828';
    box.innerHTML='&#10060; <strong>Failed.</strong> ' + (proxy ? 'Your Apps Script proxy could not fetch the URL. Make sure you deployed it correctly and set access to <strong>Anyone</strong>.' : 'All public proxies failed. Please set up the Apps Script proxy (Step 1 above).') + '<br><small>Error: ' + err + '</small>';
  });
}
