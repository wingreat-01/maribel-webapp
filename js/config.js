// ITEMCODES tab — col I = frontend family_code (item code), col J = frontend canonical_description
// gid=541485346 is the ITEMCODES tab (visible in the Google Sheet URL bar)
var ITEMCODE_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSzQDca-tpfhqLkePumDjV1IrY0Z2YXXJI9EwZtXOuuUORjpG2-Fg-Ro5uqn6csb4IT7-MAM2GSzAIH/pub?gid=541485346&single=true&output=csv';

// ── Item code allowlist for this coworker's view ──
// These codes correspond to the following item descriptions in the Sales Order sheet (column S):
//   PP GLOSS A4 Size        → A4_BPBB
//   PP MATTE A4 Size        → A4_BPYB
//   Bookpaper YB A4 Size    → A4_HGYB  (was A4_BPYB — updated)
//   Hi-Gloss YB A4 Size     → A4_HGYB
//   Book Paper WB Kraft 24x36 → HGWB_24X36
//   Book Paper YB Kraft 24x36 → HGYB_24X36
//   High Gloss WB 24 X 36   → HGWB_24X36
//   High Gloss YB 24 X 36   → HGYB_24X36
//   SP-WB 24 X 36 Kraft     → SPWB_24X36
//   Satin Paper YB 24 X 36  → SPYB_24X36
//   Satin Paper YB 36 X 24  → SPYB_36X24
var ALLOWED_CODES = ['A4_BPBB','A4_BPYB','A4_HGYB','BPYB_24X36','HGWB_24X36','HGYB_24X36','SPWB_24X36','SPYB_24X36','BPYB_36X24','HGYB_36X24','SPYB_36X24'];

// ── Description → Item Code lookup (used when GSheet provides descriptions instead of codes) ──
// Keys are lowercased & trimmed for robust matching against column S of the Sales Order tab.
var DESC_TO_CODE = {
  'pp gloss a4 size':               'A4_BPBB',
  'pp matte a4 size':               'A4_BPYB',
  'bookpaper yb a4 size':           'A4_HGYB',
  'book paper yb a4 size':          'A4_HGYB',
  'hi-gloss yb a4 size':            'A4_HGYB',
  'hi gloss yb a4 size':            'A4_HGYB',
  'book paper wb kraft 24 x 36':    'HGWB_24X36',
  'book paper wb kraft 24x36':      'HGWB_24X36',
  'high gloss wb 24 x 36':          'HGWB_24X36',
  'high gloss wb 24x36':            'HGWB_24X36',
  'book paper yb kraft 24 x 36':    'HGYB_24X36',
  'book paper yb kraft 24x36':      'HGYB_24X36',
  'high gloss yb 24 x 36':          'HGYB_24X36',
  'high gloss yb 24x36':            'HGYB_24X36',
  'sp-wb 24 x 36 kraft':            'SPWB_24X36',
  'sp-wb 24x36 kraft':              'SPWB_24X36',
  'sp wb 24 x 36 kraft':            'SPWB_24X36',
  'satin paper yb 24 x 36':         'SPYB_24X36',
  'satin paper yb 24x36':           'SPYB_24X36',
  'satin paper yb 36 x 24':         'SPYB_36X24',
  'satin paper yb 36x24':           'SPYB_36X24'
};

// ── PIN protection for Beginning and Received tabs ──
// Change PIN_CODE below to your desired 4-digit PIN.
var PIN_CODE = '1234';
var _pinUnlocked = false;
var _pinTargetTab = null;
var _pinInput = '';
