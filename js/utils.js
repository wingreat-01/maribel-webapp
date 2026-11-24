function parseCSVLine(line) {
  var result = [], current = '', inQuotes = false;
  for (var i=0;i<line.length;i++) {
    var ch = line[i];
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (ch === ',' && !inQuotes) { result.push(current); current = ''; continue; }
    current += ch;
  }
  result.push(current);
  return result;
}

function formatRawDate(raw) {
  if (!raw) return '—';
  raw = raw.trim();
  if (!raw) return '—';
  try {
    var d = new Date(raw);
    if (!isNaN(d)) return d.toLocaleDateString('en-PH', {year:'numeric',month:'short',day:'numeric'});
  } catch(e) {}
  return raw;
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    var d = new Date(iso);
    return d.toLocaleString('en-PH', {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  } catch(e) { return iso; }
}
