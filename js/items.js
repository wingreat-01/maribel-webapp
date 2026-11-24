function getDefaultItems() {
  return [
    {code:'DIRECT-THML FH',desc:'Direct Thermal FH 70gsm Blue Glassine Hotmelt',unit:'42 X 1200M'},
    {code:'LUMP-YEL',desc:'Luminous Paper Yellow',unit:'42 X 500M'},
    {code:'PP-60 FH',desc:'PP White Sticker #60 FH WATERBASE',unit:'42 X 1200M'},
    {code:'SPWB-RUB-BASE',desc:'Satin Paper WB Kraft Rubberbase',unit:'42 X 500M'},
    {code:'SPBB-165 HOTMELT FH',desc:'Satin Paper BB Glsn #165 MD FH',unit:'42 X 1200M'},
    {code:'SPYB',desc:'Satin Paper YB',unit:'42 X 500M'},
    {code:'SPYB-24X36',desc:'Satin Paper YB 24 X 36',unit:'24 X36'},
    {code:'SR-57',desc:'SR 1-1/2 X 400m',unit:'ROLL'},
    {code:'ACP3-15',desc:'ACP 3mm 0.15',unit:'PC'},
    {code:'ACP4-15',desc:'ACP 4mm 0.15',unit:'PC'},
    {code:'ACP4-20',desc:'ACP 4mm 0.20',unit:'PC'},
    {code:'APPTAPE',desc:'Application Tape',unit:'48 X 100M'},
    {code:'BPBB .297 X.210',desc:'BPBB A4 297 X 210',unit:'.297 X .210'},
    {code:'SINTRA-1.5MM NEW',desc:'Sintra Board 1.5MM',unit:'PC'},
    {code:'VOIDWHT',desc:'Void White',unit:'21 X 500M'}
  ];
}

function loadItemCodeSheet(callback) {
  // Use the shared robust fetchCSV function
  fetchCSV(ITEMCODE_CSV_URL, function(text) {
    var parsed = parseItemCodeCSV(text);
    if (parsed.length) {
      STATE.items = parsed;
      STATE.itemCodeData = parsed;
      saveState();
    } else {
      if (!STATE.items.length) STATE.items = getDefaultItems();
      saveState();
    }
    if (callback) callback();
  }, function() {
    // All proxies failed — fall back to defaults
    if (!STATE.items.length) STATE.items = getDefaultItems();
    saveState();
    if (callback) callback();
  });
}

function parseItemCodeCSV(csvText) {
  // ── ITEMCODES tab column layout (MARIBEL-BACKEND-DEV sheet, May 2026) ──
  // Columns A-H = raw/native data. Columns I-P = frontend display values.
  // We read the FRONTEND columns:
  //   Index 8  = Column I  = frontend family_code          → ITEM CODE
  //   Index 9  = Column J  = frontend canonical_description → DESCRIPTION
  //   Index 10 = Column K  = frontend width
  //   Index 11 = Column L  = frontend width_uo (unit)
  //   Index 12 = Column M  = frontend length
  //   Index 13 = Column N  = frontend length_u (unit)
  //   Index 14 = Column O  = frontend form
  //   Index 15 = Column P  = frontend stocking_uom
  // Header name matching is attempted first; hard-coded indices are the fallback.

  var lines = csvText.split('\n');
  if (lines.length < 2) return [];

  var header = parseCSVLine(lines[0]);
  var codeIdx = -1, descIdx = -1;
  var fWidthIdx = -1, fWidthUomIdx = -1, fLengthIdx = -1, fLengthUomIdx = -1, fFormIdx = -1, fUomIdx = -1;

  header.forEach(function(h, i) {
    var hl = h.trim().toLowerCase().replace(/\s+/g, ' ');
    // Item code
    if (hl === 'frontend family_code' || hl === 'frontend family code') codeIdx = i;
    else if (codeIdx === -1 && (hl === 'item code' || hl === 'itemcode' || hl === 'code' || hl === 'family_code' || hl === 'family code')) codeIdx = i;
    // Description
    if (hl === 'frontend canonical_description' || hl === 'frontend canonical description') descIdx = i;
    else if (descIdx === -1 && (hl === 'item description' || hl === 'description' || hl === 'desc' || hl === 'canonical_description')) descIdx = i;
    // Size / dimension columns
    if (hl === 'frontend width')                                        fWidthIdx    = i;
    if (hl === 'frontend width_uo'  || hl === 'frontend width uo')     fWidthUomIdx = i;
    if (hl === 'frontend length')                                       fLengthIdx   = i;
    if (hl === 'frontend length_u'  || hl === 'frontend length u')     fLengthUomIdx= i;
    if (hl === 'frontend form')                                         fFormIdx     = i;
    if (hl === 'frontend stocking_uom' || hl === 'frontend stocking uom') fUomIdx   = i;
  });

  // Hard-coded fallback positions — matches ITEMCODES tab as of May 2026
  // I=8  J=9  K=10  L=11  M=12  N=13  O=14  P=15
  if (codeIdx       === -1) codeIdx       = 8;
  if (descIdx       === -1) descIdx       = 9;
  if (fWidthIdx     === -1) fWidthIdx     = 10;
  if (fWidthUomIdx  === -1) fWidthUomIdx  = 11;
  if (fLengthIdx    === -1) fLengthIdx    = 12;
  if (fLengthUomIdx === -1) fLengthUomIdx = 13;
  if (fFormIdx      === -1) fFormIdx      = 14;
  if (fUomIdx       === -1) fUomIdx       = 15;

  var results = [];
  var seen = {};

  for (var i = 1; i < lines.length; i++) {
    var l = lines[i].trim();
    if (!l) continue;
    var cols = parseCSVLine(l);
    var code = (cols[codeIdx]    || '').trim();
    var desc = (cols[descIdx]    || '').trim();
    if (!code) continue;

    // ── Smart size derivation from backend columns K–P ──────────────────────
    // K = frontend width (numeric)       L = frontend width_uo  (unit: in/m/…)
    // M = frontend length (numeric)      N = frontend length_u  (unit: m/yds/…)
    // O = frontend form  (ROLL/LOT/PC/…) P = frontend stocking_uom (ROLL/SQM/SQFT/A4/…)
    //
    // Display rules:
    //   SQM / SQFT stocking_uom  → sheet dimensions:  "width x length"  e.g. "24 x 36"
    //   ROLL stocking_uom        → compact roll spec:  "widthUnit x lengthVal lengthUnit"
    //                              e.g. "42 in x 500 yds"
    //   LOT / PC / SET form      → no size (too varied to show meaningfully)
    //   width empty, uom present → fall back to stocking_uom pill  e.g. "A4", "SQM"
    //   everything empty         → blank (no pill shown)
    // ────────────────────────────────────────────────────────────────────────
    var fW    = (cols[fWidthIdx]      || '').trim();
    var fWu   = (cols[fWidthUomIdx]   || '').trim();
    var fL    = (cols[fLengthIdx]     || '').trim();
    var fLu   = (cols[fLengthUomIdx]  || '').trim();
    var fForm = (cols[fFormIdx]       || '').trim().toUpperCase();
    var fUom  = (cols[fUomIdx]        || '').trim().toUpperCase();
    var size  = '';

    var isSheet = (fUom === 'SQM' || fUom === 'SQFT');
    var isRoll  = (fUom === 'ROLL' || fForm === 'ROLL');
    var isUnit  = (fForm === 'LOT' || fForm === 'PC' || fForm === 'SET' || fForm === 'EA');

    if (isUnit) {
      // discrete unit items — no meaningful size to show
      size = '';
    } else if (isSheet && fW && fL) {
      // Sheet items: show clean "width x length" (no units, keeps pill compact)
      // Convert to integer if whole number for cleaner display e.g. "24" not "24.0"
      var wNum = parseFloat(fW);
      var lNum = parseFloat(fL);
      var wStr = (wNum === Math.floor(wNum)) ? String(Math.floor(wNum)) : String(wNum);
      var lStr = (lNum === Math.floor(lNum)) ? String(Math.floor(lNum)) : String(lNum);
      size = wStr + ' x ' + lStr;
    } else if (isRoll && fW && fL) {
      // Roll items: show "width unit x length unit" e.g. "42 in x 500 yds"
      var wNum = parseFloat(fW);
      var lNum = parseFloat(fL);
      var wStr = (wNum === Math.floor(wNum)) ? String(Math.floor(wNum)) : String(wNum);
      var lStr = (lNum === Math.floor(lNum)) ? String(Math.floor(lNum)) : String(lNum);
      var wPart = wStr + (fWu ? ' ' + fWu : '');
      var lPart = lStr + (fLu ? ' ' + fLu : '');
      size = wPart + ' x ' + lPart;
    } else if (fW && fL) {
      // Fallback for other form types that have dimensions
      var wNum = parseFloat(fW);
      var lNum = parseFloat(fL);
      var wStr = (wNum === Math.floor(wNum)) ? String(Math.floor(wNum)) : String(wNum);
      var lStr = (lNum === Math.floor(lNum)) ? String(Math.floor(lNum)) : String(lNum);
      size = wStr + (fWu ? ' ' + fWu : '') + ' x ' + lStr + (fLu ? ' ' + fLu : '');
    } else if (!fW && fUom) {
      // No numeric dimensions available — use stocking_uom as label (e.g. "A4", "SQM")
      // Capitalize first letter, lowercase the rest for cleaner display
      size = fUom.charAt(0).toUpperCase() + fUom.slice(1).toLowerCase();
    }

    // Deduplicate by code — first occurrence with a non-empty description wins;
    // if we already have this code but with no description, upgrade it.
    if (seen[code] !== undefined) {
      if (!results[seen[code]].desc && desc) {
        results[seen[code]].desc = desc;
      }
      continue;
    }
    seen[code] = results.length;

    results.push({code: code, desc: desc, unit: size, size: size,
      width: fW, widthUm: fWu, length: fL, lengthUm: fLu});
  }

  return results;
}
function populateItemSelects() {
  var selects = ['recItem','retItem'];
  // Use only the pure ITEMCODES Column I (frontend family_code) data when available;
  // fall back to STATE.items if the CSV hasn't loaded yet.
  var source = (STATE.itemCodeData && STATE.itemCodeData.length) ? STATE.itemCodeData : STATE.items;
  selects.forEach(function(id) {
    var sel = document.getElementById(id);
    if (!sel) return;
    var cur = sel.value;
    sel.innerHTML = '<option value="">Select item...</option>';
    source.forEach(function(item) {
      var opt = document.createElement('option');
      opt.value = item.code;
      opt.textContent = item.code + ' — ' + item.desc;
      sel.appendChild(opt);
    });
    if (cur) sel.value = cur;
  });


  var recSel = document.getElementById('recItem');
  if (recSel) recSel.onchange = function() { fillRecItemDetails(this.value); };

  var retSel = document.getElementById('retItem');
  if (retSel) retSel.onchange = function() { fillItemDetails(this.value, 'ret'); };
}

function fillRecItemDetails(code) {
  var item = STATE.items.find(function(i){ return i.code === code; });
  if (!item) return;
  var wEl = document.getElementById('recWidth');
  var lEl = document.getElementById('recLength');
  if (wEl) wEl.value = item.width || '';
  if (lEl) lEl.value = item.length || '';
}

function fillItemDetails(code, prefix) {
  var item = STATE.items.find(function(i){ return i.code === code; });
  if (!item) return;
  var descEl = document.getElementById(prefix+'Description') || document.getElementById(prefix+'Desc');
  var unitEl = document.getElementById(prefix+'Units');
  if (descEl) descEl.value = item.desc;
  if (unitEl) unitEl.value = item.unit;
}
