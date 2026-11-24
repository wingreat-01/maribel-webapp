var STATE = {
  items: [],
  beginning: {},
  withdrawal: [],
  withdrawalFiltered: [],
  received: [],
  receivedFiltered: [],
  returns: [],
  config: {proxyUrl:'',withdrawalUrl:'',withdrawalRecentUrl:'',receivedUrl:'',returnUrl:'',dataUrl:''},
  lastSync: null,
  wPage: 1,
  rPage: 1,
  pageSize: 50,
  activeTab: 'summary'
};

function loadState() {
  try {
    var s = localStorage.getItem('ymcc_state');
    if (s) {
      var parsed = JSON.parse(s);
      STATE.items = parsed.items || [];
      STATE.beginning = parsed.beginning || {};
      STATE.received = parsed.received || [];
      STATE.returns = parsed.returns || [];
      STATE.config = parsed.config || {withdrawalUrl:'',withdrawalRecentUrl:'',receivedUrl:'',returnUrl:'',dataUrl:''};
      // proxyUrl kept for fetchCSV proxy fallback (withdrawal CSV fetch)
      if (!STATE.config.dataUrl) STATE.config.dataUrl = '';
      if (!STATE.config.withdrawalRecentUrl) STATE.config.withdrawalRecentUrl = '';
      STATE.lastSync = parsed.lastSync || null;
      STATE.withdrawal = parsed.withdrawal || [];
    }
  } catch(e) {}
}

function saveState() {
  try {
    localStorage.setItem('ymcc_state', JSON.stringify({
      items: STATE.items,
      beginning: STATE.beginning,
      received: STATE.received,
      returns: STATE.returns,
      config: STATE.config,
      lastSync: STATE.lastSync,
      withdrawal: STATE.withdrawal
    }));
  } catch(e) {}
}
