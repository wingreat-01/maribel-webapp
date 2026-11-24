// ─── TOTAL AREA CALCULATOR ────────────────────
function toMeters(value, um) {
  if (value === null || value === undefined || isNaN(value)) return null;
  var v = parseFloat(value);
  if (isNaN(v)) return null;
  switch (String(um || '').toUpperCase()) {
    case 'M': return v;
    case 'CM': return v * 0.01;
    case 'MM': return v * 0.001;
    case 'IN': return v * 0.0254;
    case 'FT': return v * 0.3048;
    case 'YARDS':
    case 'YDS':
    case 'YARD': return v * 0.9144;
    default: return null;
  }
}

// Compute total area based on units. Returns null if cannot be computed.
//  - SQM: convert width & length to meters, multiply, then × qty
//  - SQFT: convert width & length to meters, get m², convert to ft² (×10.7639), then × qty
function computeTotalArea(width, w_um, length, l_um, qty, units) {
  if (!units) return null;
  var u = String(units).toUpperCase();
  if (u !== 'SQM' && u !== 'SQFT') return null;
  var wm = toMeters(width, w_um);
  var lm = toMeters(length, l_um);
  var q = parseFloat(qty);
  if (wm === null || lm === null || isNaN(q)) return null;
  if (u === 'SQM') {
    var area = wm * lm * q;
    return Math.round(area * 10000) / 10000;
  } else {
    var areaM2 = wm * lm;
    var areaFt2 = areaM2 * 10.7639;
    var total = areaFt2 * q;
    return Math.round(total * 10000) / 10000;
  }
}

var calcOutputUnit = 'SQM';

function setCalcUnit(unit) {
  calcOutputUnit = unit;
  document.querySelectorAll('.unit-toggle-btn').forEach(function(b) {
    b.classList.toggle('active', b.dataset.unit === unit);
  });
  computeCalc();
}

function computeCalc() {
  var w = parseFloat(document.getElementById('calcWidth').value);
  var wu = document.getElementById('calcWidthUM').value;
  var l = parseFloat(document.getElementById('calcLength').value);
  var lu = document.getElementById('calcLengthUM').value;
  var qRaw = document.getElementById('calcQty').value;
  var q = qRaw === '' ? 1 : parseFloat(qRaw);

  var result = document.getElementById('calcResult');
  var unitLbl = document.getElementById('calcResultUnit');
  var formula = document.getElementById('calcFormula');
  var secondary = document.getElementById('calcSecondary');

  if (isNaN(w) || isNaN(l) || isNaN(q) || w <= 0 || l <= 0 || q <= 0) {
    result.innerHTML = '&mdash;';
    unitLbl.textContent = calcOutputUnit;
    formula.textContent = 'Enter width and length to compute';
    secondary.textContent = '';
    return;
  }

  var area = computeTotalArea(w, wu, l, lu, q, calcOutputUnit);
  if (area === null) {
    result.innerHTML = '&mdash;';
    unitLbl.textContent = calcOutputUnit;
    formula.textContent = 'Invalid input';
    secondary.textContent = '';
    return;
  }

  result.textContent = area.toLocaleString('en-US', { maximumFractionDigits: 4 });
  unitLbl.textContent = calcOutputUnit;

  var wm = toMeters(w, wu);
  var lm = toMeters(l, lu);
  if (calcOutputUnit === 'SQM') {
    formula.innerHTML = w + ' ' + wu + ' (= ' + wm.toFixed(4) + ' m) \u00d7 ' + l + ' ' + lu + ' (= ' + lm.toFixed(4) + ' m) \u00d7 ' + q + ' = <b>' + area.toLocaleString('en-US',{maximumFractionDigits:4}) + ' m\u00b2</b>';
    var sqft = area * 10.7639;
    secondary.textContent = '\u2248 ' + sqft.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' SQFT';
  } else {
    formula.innerHTML = w + ' ' + wu + ' \u00d7 ' + l + ' ' + lu + ' \u2192 ' + (wm*lm).toFixed(4) + ' m\u00b2 \u00d7 10.7639 \u00d7 ' + q + ' = <b>' + area.toLocaleString('en-US',{maximumFractionDigits:4}) + ' ft\u00b2</b>';
    var sqm = area / 10.7639;
    secondary.textContent = '\u2248 ' + sqm.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' SQM';
  }
}

function resetCalc() {
  document.getElementById('calcWidth').value = '';
  document.getElementById('calcLength').value = '';
  document.getElementById('calcQty').value = '';
  document.getElementById('calcWidthUM').value = 'IN';
  document.getElementById('calcLengthUM').value = 'M';
  setCalcUnit('SQM');
  computeCalc();
}
