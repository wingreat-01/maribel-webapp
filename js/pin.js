// ── PIN Modal Functions ──
function _updatePinDots() {
  for (var i = 0; i < 4; i++) {
    var dot = document.getElementById('pind' + i);
    if (dot) dot.classList.toggle('filled', i < _pinInput.length);
  }
}

function pinKey(digit) {
  if (_pinInput.length >= 4) return;
  document.getElementById('pinError').textContent = '';
  _pinInput += digit;
  _updatePinDots();
  if (_pinInput.length === 4) setTimeout(_verifyPin, 220);
}

function pinBackspace() {
  _pinInput = _pinInput.slice(0, -1);
  _updatePinDots();
  document.getElementById('pinError').textContent = '';
}

function _verifyPin() {
  if (_pinInput === PIN_CODE) {
    _pinUnlocked = true;
    document.getElementById('pinOverlay').classList.remove('show');
    document.getElementById('pinError').textContent = '';
    _pinInput = '';
    _updatePinDots();
    if (_pinTargetTab) {
      var t = _pinTargetTab;
      _pinTargetTab = null;
      _doSwitchTab(t);
    }
  } else {
    document.getElementById('pinError').textContent = 'Incorrect PIN. Please try again.';
    _pinInput = '';
    _updatePinDots();
  }
}

function pinCancel() {
  document.getElementById('pinOverlay').classList.remove('show');
  _pinInput = '';
  _pinTargetTab = null;
  _updatePinDots();
  document.getElementById('pinError').textContent = '';
}

// Allow keyboard entry in the PIN modal
document.addEventListener('keydown', function(e) {
  var overlay = document.getElementById('pinOverlay');
  if (!overlay || !overlay.classList.contains('show')) return;
  if (e.key >= '0' && e.key <= '9') { pinKey(e.key); e.preventDefault(); }
  else if (e.key === 'Backspace') { pinBackspace(); e.preventDefault(); }
  else if (e.key === 'Escape') { pinCancel(); e.preventDefault(); }
});
