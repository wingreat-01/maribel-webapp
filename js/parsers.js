// Parse received CSV from GSheet (if URL configured)
function parseReceivedCSV(csvText) {
  var lines = csvText.split('\n');
  if (lines.length < 2) return;
  var header = parseCSVLine(lines[0]);
  var hLow = header.map(function(h){ return h.trim().toLowerCase(); });
  var dateIdx = hLow.indexOf('date'), codeIdx = hLow.indexOf('item code');
  if (codeIdx === -1) codeIdx = hLow.indexOf('itemcode');
  var descIdx = hLow.indexOf('description'), qtyIdx = hLow.indexOf('qty');
  if (qtyIdx === -1) qtyIdx = hLow.indexOf('quantity');
  var mrrIdx = hLow.indexOf('mrr'), supplierIdx = hLow.indexOf('supplier');
  var sizeIdx = hLow.indexOf('size');
  if (dateIdx === -1) dateIdx = 0;
  if (codeIdx === -1) codeIdx = 1;
  if (qtyIdx === -1) qtyIdx = 2;
  var gsheetRecs = [];
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var cols = parseCSVLine(lines[i]);
    var code = (cols[codeIdx]||'').trim();
    var qty = parseFloat(cols[qtyIdx]) || 0;
    if (!code && !qty) continue;
    gsheetRecs.push({
      date: formatRawDate((cols[dateIdx]||'').trim()),
      itemCode: code,
      desc: descIdx >= 0 ? (cols[descIdx]||'').trim() : '',
      qty: qty,
      mrrNo: mrrIdx >= 0 ? (cols[mrrIdx]||'').trim() : '',
      supplier: supplierIdx >= 0 ? (cols[supplierIdx]||'').trim() : '',
      size: sizeIdx >= 0 ? (cols[sizeIdx]||'').trim() : '',
      source: 'gsheet'
    });
  }
  // Merge: keep manual records, replace all gsheet records
  var manual = STATE.received.filter(function(r){ return r.source !== 'gsheet'; });
  STATE.received = manual.concat(gsheetRecs);
}

// Parse returns CSV from GSheet (if URL configured)
function parseReturnCSV(csvText) {
  var lines = csvText.split('\n');
  if (lines.length < 2) return;
  var header = parseCSVLine(lines[0]);
  var hLow = header.map(function(h){ return h.trim().toLowerCase(); });
  var dateIdx = hLow.indexOf('date'), codeIdx = hLow.indexOf('item code');
  if (codeIdx === -1) codeIdx = hLow.indexOf('itemcode');
  var descIdx = hLow.indexOf('description'), qtyIdx = hLow.indexOf('qty');
  if (qtyIdx === -1) qtyIdx = hLow.indexOf('quantity');
  if (dateIdx === -1) dateIdx = 0;
  if (codeIdx === -1) codeIdx = 1;
  if (qtyIdx === -1) qtyIdx = 2;
  var gsheetRets = [];
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var cols = parseCSVLine(lines[i]);
    var code = (cols[codeIdx]||'').trim();
    var qty = parseFloat(cols[qtyIdx]) || 0;
    if (!code && !qty) continue;
    gsheetRets.push({
      date: formatRawDate((cols[dateIdx]||'').trim()),
      itemCode: code,
      desc: descIdx >= 0 ? (cols[descIdx]||'').trim() : '',
      qty: qty,
      source: 'gsheet'
    });
  }
  var manual = STATE.returns.filter(function(r){ return r.source !== 'gsheet'; });
  STATE.returns = manual.concat(gsheetRets);
}

// Parse the DATA tab CSV (2-column: ItemCode in A, Quantity in B) and merge
// rows back into STATE.beginning. If the sheet still has the legacy 14-column
// "Type, Timestamp, ID, ..." header, fall back to the old parser so existing
// data keeps loading.
function parseDataCSV(csvText) {
  var lines = csvText.split('\n');
  if (lines.length < 1) return;
  var header = parseCSVLine(lines[0] || '').map(function(h){ return h.trim().toLowerCase(); });
  var looksLegacy = header.indexOf('type') !== -1 && header.indexOf('itemcode') !== -1;
  if (looksLegacy) { parseDataCSV_legacy14col(csvText); return; }

  // Detect column positions from header row.
  // Supports both the old 2-col layout (ItemCode, Qty) and the actual sheet layout:
  //   A=ItemCode, B=Description, C=Width, D=W-UM, E=Length, F=L-UM,
  //   G=BeginningQty, H=StockingUnit, I=Remarks
  var iCode    = header.indexOf('item code');
  if (iCode < 0) iCode = header.indexOf('itemcode');
  if (iCode < 0) iCode = 0; // fallback: col A

  var iQty     = header.indexOf('beginningqty');
  if (iQty < 0) iQty = header.indexOf('beginning qty');
  if (iQty < 0) iQty = header.indexOf('qty');
  if (iQty < 0) iQty = 6; // fallback: col G (BeginningQty in your sheet)

  var iRemarks = header.indexOf('remarks');
  // iRemarks may be -1 if no remarks column — that's fine

  var startIdx = 1; // always skip header row

  var newBeginning = {};
  for (var i = startIdx; i < lines.length; i++) {
    if (!lines[i] || !lines[i].trim()) continue;
    var cols = parseCSVLine(lines[i]);
    var code = (cols[iCode] || '').trim();
    if (!code) continue;
    var qty = (iQty < cols.length) ? (parseFloat(cols[iQty]) || 0) : 0;
    var remarks = (iRemarks >= 0 && iRemarks < cols.length) ? (cols[iRemarks] || '').trim() : '';
    var item = STATE.items.find(function(it){ return it.code === code; }) || {};
    newBeginning[code] = {
      qty: qty,
      remarks: remarks,
      desc: item.desc || '',
      unit: item.unit || ''
    };
  }
  STATE.beginning = newBeginning;
}

// Legacy 14-column DATA tab parser — kept for backward compatibility with older sheets.
function parseDataCSV_legacy14col(csvText) {
  var lines = csvText.split('\n');
  if (lines.length < 2) return;
  var header = parseCSVLine(lines[0]).map(function(h){ return h.trim().toLowerCase(); });
  function col(name){ return header.indexOf(name); }
  var iType = col('type'), iId = col('id'), iDate = col('date'),
      iCode = col('itemcode'), iQty = col('qty'), iDesc = col('desc'),
      iSize = col('size'), iUnit = col('unit'), iMRR = col('mrr'),
      iSup = col('supplier'), iCust = col('customer'),
      iWhdl = col('whdlno'), iRem = col('remarks');
  if (iType === -1 || iCode === -1) return;

  var newBeginning = {};
  var manualReceived = [];
  var manualReturns = [];

  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var cols = parseCSVLine(lines[i]);
    var type = (cols[iType]||'').trim().toLowerCase();
    var code = (cols[iCode]||'').trim();
    if (!code) continue;
    var qty = parseFloat(cols[iQty]) || 0;

    if (type === 'beginning') {
      var item = STATE.items.find(function(it){ return it.code === code; }) || {};
      newBeginning[code] = {
        qty: qty,
        remarks: iRem >= 0 ? (cols[iRem]||'').trim() : '',
        desc: iDesc >= 0 ? (cols[iDesc]||'').trim() : (item.desc||''),
        unit: iUnit >= 0 ? (cols[iUnit]||'').trim() : (item.unit||'')
      };
    } else if (type === 'received') {
      manualReceived.push({
        id: iId >= 0 ? (cols[iId]||'').trim() : '',
        date: iDate >= 0 ? formatRawDate((cols[iDate]||'').trim()) : '',
        itemCode: code,
        desc: iDesc >= 0 ? (cols[iDesc]||'').trim() : '',
        size: iSize >= 0 ? (cols[iSize]||'').trim() : '',
        qty: qty,
        mrrNo: iMRR >= 0 ? (cols[iMRR]||'').trim() : '',
        supplier: iSup >= 0 ? (cols[iSup]||'').trim() : '',
        remarks: iRem >= 0 ? (cols[iRem]||'').trim() : '',
        source: 'manual'
      });
    } else if (type === 'return') {
      manualReturns.push({
        id: iId >= 0 ? (cols[iId]||'').trim() : '',
        date: iDate >= 0 ? formatRawDate((cols[iDate]||'').trim()) : '',
        itemCode: code,
        desc: iDesc >= 0 ? (cols[iDesc]||'').trim() : '',
        unit: iUnit >= 0 ? (cols[iUnit]||'').trim() : '',
        size: iSize >= 0 ? (cols[iSize]||'').trim() : '',
        qty: qty,
        customer: iCust >= 0 ? (cols[iCust]||'').trim() : '',
        whdlNo: iWhdl >= 0 ? (cols[iWhdl]||'').trim() : '',
        remarks: iRem >= 0 ? (cols[iRem]||'').trim() : '',
        source: 'manual'
      });
    }
  }

  STATE.beginning = newBeginning;
  var gsheetReceived = STATE.received.filter(function(r){ return r.source === 'gsheet'; });
  STATE.received = manualReceived.concat(gsheetReceived);
  var gsheetReturns = STATE.returns.filter(function(r){ return r.source === 'gsheet'; });
  STATE.returns = manualReturns.concat(gsheetReturns);
}

function parseWithdrawalCSV(csvText) {
  // Column mapping (0-indexed) — WITHDRAWAL / W1_Stock_Monitoring tab layout:
  // A=0   date
  // B=1   withdrawal no
  // E=4   shipment no (Invoice No)
  // G=6   width
  // H=7   length
  // J=9   qty withdrawn
  // K=10  available balance (Avail Bal — already computed by the sheet)
  // L=11  sales order no
  // N=13  customer
  // O=14  item code  ← PRIMARY source
  //
  // Description is resolved from the ITEMCODES tab via STATE.items (col J = desc),
  // keyed by the item code from col O.
  var lines = csvText.split('\n');
  if (lines.length < 2) return;

  // --- Header-based column detection (handles sheet re-ordering) ---
  var headerCols = parseCSVLine(lines[0]);
  var hLow = headerCols.map(function(h){ return (h||'').trim().toLowerCase(); });
  function hIdx(names) {
    for (var ni = 0; ni < names.length; ni++) {
      var idx = hLow.indexOf(names[ni]);
      if (idx !== -1) return idx;
    }
    return -1;
  }
  // Detect columns by header name first, fall back to hard-coded positions
  var iDate    = hIdx(['date','transaction date'])                              !== -1 ? hIdx(['date','transaction date'])                              : 0;
  var iWhdlNo  = hIdx(['withdrawal no','whdl no','withdrawal no.','whdlno','w/d no','wd no','wd no.','w/d','withdrawal','wdno','wd#','w/d#','withdrawal #','withdrawal#']) !== -1 ? hIdx(['withdrawal no','whdl no','withdrawal no.','whdlno','w/d no','wd no','wd no.','w/d','withdrawal','wdno','wd#','w/d#','withdrawal #','withdrawal#']) : 1;
  var iShipNo  = hIdx(['shipment no','invoice no','invoice no.','shipment no.']) !== -1 ? hIdx(['shipment no','invoice no','invoice no.','shipment no.']) : 4;
  var iWidth   = hIdx(['width','w'])                                             !== -1 ? hIdx(['width','w'])                                             : 6;
  var iLength  = hIdx(['length','l'])                                            !== -1 ? hIdx(['length','l'])                                            : 7;
  var iQty     = hIdx(['qty','quantity','qty withdrawn'])                        !== -1 ? hIdx(['qty','quantity','qty withdrawn'])                        : 9;
  var iBalance = hIdx(['avail bal','available balance','balance','bal'])         !== -1 ? hIdx(['avail bal','available balance','balance','bal'])         : 10;
  var iSoNo    = hIdx(['sales order no','so no','so no.','sales order','sales orde','sales ord']) !== -1 ? hIdx(['sales order no','so no','so no.','sales order','sales orde','sales ord']) : 11;
  var iCust    = hIdx(['customer','client','customer name'])                     !== -1 ? hIdx(['customer','client','customer name'])                     : 13;
  var iCode    = hIdx(['item code','itemcode','family_code','family code','code']) !== -1 ? hIdx(['item code','itemcode','family_code','family code','code']) : 14;

  var results = [];
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var cols = parseCSVLine(lines[i]);
    var qty = parseFloat(cols[iQty]) || 0;

    // Item code — detected column, primary source
    var itemCode = (cols[iCode] || '').trim();

    // Width-based sub-code remapping for items that share a base code
    if (itemCode === 'VG' || itemCode === 'VC40YB' || itemCode === 'SPYB' || itemCode === 'LAMFILM_GLOS') {
      var rawWidth = parseFloat((cols[iWidth] || '').trim());
      var rawLength = parseFloat((cols[iLength] || '').trim());
      if (itemCode === 'VG') {
        if (rawWidth == 0.915) itemCode = 'VG36';
        else if (rawWidth == 1.07) itemCode = 'VG42';
      } else if (itemCode === 'VC40YB') {
        if (rawWidth == 0.915) itemCode = 'VC40YB_36';
        else if (rawWidth == 1.07) itemCode = 'VC40YB_42';
      } else if (itemCode === 'SPYB') {
        if (rawWidth == 0.915) itemCode = 'SPYB_36';
        else if (rawWidth == 1.22) itemCode = 'SPYB_48';
      } else if (itemCode === 'LAMFILM_GLOS') {
        // width/length-based remap to LAMFILM_GLOS sub-codes
        if (rawWidth == 1000 && rawLength == 500) itemCode = 'LAMFILM_GLOS_39x500';
        else if (rawWidth == 0.99 && rawLength == 1000) itemCode = 'LAMFILM_GLOS_39x1000';
        else if (rawWidth == 0.61 && rawLength == 400) itemCode = 'LAMFILM_GLOS_24x400';
      }
    }

    if (!itemCode && !qty) continue;

    // Description from ITEMCODES tab (STATE.items), keyed by item code
    var item = STATE.items.find(function(it) { return it.code === itemCode; }) || {};

    // Balance — read directly from detected balance column; sheet already computes it
    var sheetBalance = (cols[iBalance] || '').trim();
    var balance = sheetBalance !== '' ? parseFloat(sheetBalance) : null;

    var rawDate = (cols[iDate] || '').trim();
    results.push({
      rawDate: rawDate,
      date: formatRawDate(rawDate),
      itemCode: itemCode,
      desc: item.desc || '',
      withdrawalNo: (cols[iWhdlNo]  || '').trim(),
      shipmentNo:   (cols[iShipNo]  || '').trim(),
      width:        (cols[iWidth]   || '').trim(),
      length:       (cols[iLength]  || '').trim(),
      qty: qty,
      balance: balance,
      salesOrderNo: (cols[iSoNo]    || '').trim(),
      customer:     (cols[iCust]    || '').trim()
    });
  }
  // Sort latest first; for same-date rows preserve sheet order (last row = highest index = shown first)
  results.forEach(function(r, i){ r._idx = i; });
  results.sort(function(a, b) {
    var da = new Date(a.rawDate), db = new Date(b.rawDate);
    if (isNaN(da)) return 1;
    if (isNaN(db)) return -1;
    if (db - da !== 0) return db - da;
    return b._idx - a._idx;  // same date: last row in sheet shown first
  });
  if (results.length) STATE.withdrawal = results;
}
