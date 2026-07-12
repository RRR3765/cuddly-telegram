import { getRoutes, getPasses, savePasses, parsePayload, formatDate, importBundle, escapeHtml } from './data.js';

const routeSelect = document.querySelector('#scanRoute');
const scannerShell = document.querySelector('#scannerShell');
const scanResult = document.querySelector('#scanResult');
const manualCode = document.querySelector('#manualCode');
const toggleCamera = document.querySelector('#toggleCamera');
const logList = document.querySelector('#logList');
const toast = document.querySelector('#toast');
let scanner = null;
let cameraRunning = false;
let scanLockedUntil = 0;
let scanLog = [];

routeSelect.addEventListener('change', resetResult);
document.querySelector('#checkCode').addEventListener('click', () => validateCode(manualCode.value));
manualCode.addEventListener('keydown', event => {
  if (event.key === 'Enter') validateCode(manualCode.value);
});
toggleCamera.addEventListener('click', toggleScanner);
document.querySelector('#clearLog').addEventListener('click', () => { scanLog = []; renderLog(); });
document.querySelector('#importData').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const result = await importBundle(file);
    renderRoutes();
    showToast(`Imported ${result.routes} routes and ${result.passes} passes.`, 'success');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    event.target.value = '';
  }
});

window.addEventListener('boarding-data-change', renderRoutes);
try {
  const channel = new BroadcastChannel('boarding-pass-system');
  channel.onmessage = renderRoutes;
} catch {}

function renderRoutes() {
  const routes = getRoutes();
  const current = routeSelect.value;
  routeSelect.innerHTML = routes.length
    ? `<option value="">Choose a route</option>${routes.map(route => `<option value="${route.id}">${escapeHtml(route.routeCode)} · ${escapeHtml(route.origin)} → ${escapeHtml(route.destination)} · ${formatDate(route.flightDate)}</option>`).join('')}`
    : '<option value="">No routes found — import data first</option>';
  if (routes.some(route => route.id === current)) routeSelect.value = current;
  else if (routes.length === 1) routeSelect.value = routes[0].id;
  toggleCamera.disabled = routes.length === 0;
}

async function toggleScanner() {
  if (cameraRunning) return stopScanner();
  if (!routeSelect.value) return showToast('Select the route being boarded first.', 'error');
  if (!window.Html5Qrcode) return showToast('The camera scanner library did not load.', 'error');

  scanner = scanner || new Html5Qrcode('reader');
  try {
    await scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: (viewfinderWidth, viewfinderHeight) => ({ width: Math.min(280, viewfinderWidth - 40), height: Math.min(280, viewfinderHeight - 40) }), aspectRatio: 1.333 },
      decodedText => {
        if (Date.now() < scanLockedUntil) return;
        scanLockedUntil = Date.now() + 1800;
        validateCode(decodedText);
      },
      () => {}
    );
    cameraRunning = true;
    toggleCamera.textContent = 'Stop camera';
  } catch (error) {
    showToast('Camera access failed. Use HTTPS and allow camera permission.', 'error');
  }
}

async function stopScanner() {
  if (!scanner || !cameraRunning) return;
  try { await scanner.stop(); } catch {}
  cameraRunning = false;
  toggleCamera.textContent = 'Start camera';
}

function validateCode(raw) {
  const selectedRouteId = routeSelect.value;
  if (!selectedRouteId) return showToast('Select a route first.', 'error');
  const input = String(raw || '').trim();
  if (!input) return showToast('Scan or enter a boarding-pass code.', 'error');

  const payload = parsePayload(input);
  const passes = getPasses();
  const pass = passes.find(item => {
    if (payload.passId) return item.id === payload.passId && item.token === payload.token;
    return item.token === payload.token || item.id === payload.token;
  });
  const routes = getRoutes();
  const selectedRoute = routes.find(item => item.id === selectedRouteId);

  if (!pass) return reject('Unknown boarding pass', 'This code is not in the current boarding-pass database.', input);
  const actualRoute = routes.find(item => item.id === pass.routeId);
  if (payload.routeId && payload.routeId !== pass.routeId) return reject('Damaged or altered code', 'The route data inside this code does not match the pass record.', pass.token);
  if (pass.routeId !== selectedRouteId) {
    return reject('Wrong route', `${pass.passengerName} is booked on ${actualRoute?.routeCode || 'another route'}, not ${selectedRoute?.routeCode || 'the selected route'}.`, pass.token);
  }
  if (pass.scannedAt) {
    return reject('Already boarded', `${pass.passengerName}, seat ${pass.seat}, was scanned at ${new Date(pass.scannedAt).toLocaleString()}.`, pass.token);
  }

  const scannedAt = new Date().toISOString();
  savePasses(passes.map(item => item.id === pass.id ? { ...item, scannedAt } : item));
  approve('Boarding approved', `${pass.passengerName} · Seat ${pass.seat} · ${selectedRoute.routeCode} · ${selectedRoute.origin} → ${selectedRoute.destination}`, pass.token);
  manualCode.value = '';
}

function approve(title, message, code) {
  scannerShell.classList.remove('invalid');
  scannerShell.classList.add('valid');
  scanResult.className = 'scan-result valid';
  scanResult.innerHTML = `<div><h2>✓ ${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p></div>`;
  addLog(true, title, message, code);
  pulseReset();
}

function reject(title, message, code) {
  scannerShell.classList.remove('valid');
  scannerShell.classList.add('invalid');
  scanResult.className = 'scan-result invalid';
  scanResult.innerHTML = `<div><h2>✕ ${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p></div>`;
  addLog(false, title, message, code);
  pulseReset();
}

function resetResult() {
  scannerShell.classList.remove('valid', 'invalid');
  scanResult.className = 'scan-result';
  scanResult.innerHTML = '<div><h2>Ready to scan</h2><p>Start the camera or enter a boarding-pass code manually.</p></div>';
}

function pulseReset() {
  clearTimeout(pulseReset.timer);
  pulseReset.timer = setTimeout(() => scannerShell.classList.remove('valid', 'invalid'), 2600);
}

function addLog(valid, title, message, code) {
  scanLog.unshift({ valid, title, message, code, at: new Date().toISOString() });
  scanLog = scanLog.slice(0, 30);
  renderLog();
}

function renderLog() {
  logList.innerHTML = scanLog.length ? scanLog.map(item => `<article class="log-item">
    <div><strong class="${item.valid ? 'valid' : 'invalid'}">${item.valid ? 'APPROVED' : 'REJECTED'}</strong><div>${escapeHtml(item.title)} · ${escapeHtml(item.message)}</div></div>
    <div class="route-meta">${new Date(item.at).toLocaleTimeString()}</div>
  </article>`).join('') : '<div class="empty-state">No scans yet.</div>';
}

function showToast(message, type = '') {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.className = 'toast', 2600);
}

renderRoutes();
renderLog();
