import {
  getRoutes, getPasses, saveRoutes, savePasses, uid, createToken, makePayload,
  formatDate, formatTime, buildSeats, exportBundle, importBundle, escapeHtml
} from './data.js';

const routeForm = document.querySelector('#routeForm');
const passForm = document.querySelector('#passForm');
const routeList = document.querySelector('#routeList');
const passList = document.querySelector('#passList');
const passRoute = document.querySelector('#passRoute');
const seatSelect = document.querySelector('#seat');
const passPreview = document.querySelector('#passPreview');
const printPassButton = document.querySelector('#printPass');
const issueButton = document.querySelector('#issueButton');
const toast = document.querySelector('#toast');
let selectedPassId = null;

routeForm.addEventListener('submit', event => {
  event.preventDefault();
  const route = {
    id: uid('route'),
    routeCode: value('#routeCode').toUpperCase(),
    gate: value('#gate').toUpperCase(),
    origin: value('#origin').toUpperCase(),
    destination: value('#destination').toUpperCase(),
    originName: value('#originName'),
    destinationName: value('#destinationName'),
    flightDate: value('#flightDate'),
    boardingTime: value('#boardingTime'),
    departureTime: value('#departureTime'),
    seatRows: Number(value('#seatRows')),
    seatsPerRow: Number(value('#seatsPerRow')),
    createdAt: new Date().toISOString()
  };

  const routes = getRoutes();
  routes.unshift(route);
  saveRoutes(routes);
  routeForm.reset();
  document.querySelector('#seatRows').value = 10;
  document.querySelector('#seatsPerRow').value = 6;
  render();
  passRoute.value = route.id;
  updateSeatOptions();
  showToast('Route created.', 'success');
});

passForm.addEventListener('submit', event => {
  event.preventDefault();
  const routeId = passRoute.value;
  const seat = seatSelect.value;
  const passengerName = value('#passengerName');
  if (!routeId || !seat) return showToast('Choose a route and an available seat.', 'error');

  const passes = getPasses();
  if (passes.some(item => item.routeId === routeId && item.seat === seat)) {
    return showToast('That seat has already been issued.', 'error');
  }

  const pass = {
    id: uid('pass'),
    routeId,
    passengerName,
    seat,
    token: createToken(),
    createdAt: new Date().toISOString(),
    scannedAt: null
  };
  passes.unshift(pass);
  savePasses(passes);
  selectedPassId = pass.id;
  document.querySelector('#passengerName').value = '';
  render();
  showToast(`Boarding pass created for seat ${seat}.`, 'success');
});

passRoute.addEventListener('change', () => {
  updateSeatOptions();
  renderPassList();
});

document.querySelector('#exportData').addEventListener('click', exportBundle);
document.querySelector('#importData').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const result = await importBundle(file);
    selectedPassId = getPasses()[0]?.id || null;
    render();
    showToast(`Imported ${result.routes} routes and ${result.passes} passes.`, 'success');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    event.target.value = '';
  }
});

printPassButton.addEventListener('click', () => {
  const pass = getPasses().find(item => item.id === selectedPassId);
  const route = getRoutes().find(item => item.id === pass?.routeId);
  if (!pass || !route) return;
  printPass(pass, route);
});

routeList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.action === 'select-route') {
    passRoute.value = id;
    updateSeatOptions();
    passRoute.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (button.dataset.action === 'delete-route') {
    const route = getRoutes().find(item => item.id === id);
    if (!route || !confirm(`Delete ${route.routeCode} and all of its boarding passes?`)) return;
    saveRoutes(getRoutes().filter(item => item.id !== id));
    savePasses(getPasses().filter(item => item.routeId !== id));
    if (getPasses().every(item => item.id !== selectedPassId)) selectedPassId = null;
    render();
    showToast('Route deleted.', 'success');
  }
});

passList.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.action === 'preview-pass') {
    selectedPassId = id;
    renderPreview();
    passPreview.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  if (button.dataset.action === 'delete-pass') {
    const pass = getPasses().find(item => item.id === id);
    if (!pass || !confirm(`Delete the boarding pass for ${pass.passengerName}, seat ${pass.seat}?`)) return;
    savePasses(getPasses().filter(item => item.id !== id));
    if (selectedPassId === id) selectedPassId = getPasses()[0]?.id || null;
    render();
    showToast('Boarding pass deleted.', 'success');
  }
  if (button.dataset.action === 'reset-scan') {
    const passes = getPasses().map(item => item.id === id ? { ...item, scannedAt: null } : item);
    savePasses(passes);
    render();
    showToast('Boarding status reset.', 'success');
  }
});

window.addEventListener('boarding-data-change', render);
try {
  const channel = new BroadcastChannel('boarding-pass-system');
  channel.onmessage = render;
} catch {}

function render() {
  renderRouteOptions();
  renderRoutes();
  updateSeatOptions();
  renderPassList();
  renderPreview();
  updateStats();
}

function renderRouteOptions() {
  const routes = getRoutes();
  const current = passRoute.value;
  passRoute.innerHTML = routes.length
    ? `<option value="">Choose a route</option>${routes.map(route => `<option value="${route.id}">${escapeHtml(route.routeCode)} · ${escapeHtml(route.origin)} → ${escapeHtml(route.destination)} · ${formatDate(route.flightDate)}</option>`).join('')}`
    : '<option value="">Create a route first</option>';
  if (routes.some(route => route.id === current)) passRoute.value = current;
  else if (routes.length === 1) passRoute.value = routes[0].id;
  issueButton.disabled = routes.length === 0;
}

function renderRoutes() {
  const routes = getRoutes();
  const passes = getPasses();
  routeList.innerHTML = routes.length ? routes.map(route => {
    const issued = passes.filter(pass => pass.routeId === route.id).length;
    const capacity = route.seatRows * route.seatsPerRow;
    return `<article class="route-card">
      <div class="route-main">
        <div class="route-code">${escapeHtml(route.routeCode)}</div>
        <div class="route-title">${escapeHtml(route.origin)} → ${escapeHtml(route.destination)}</div>
        <div class="route-meta">${formatDate(route.flightDate)} · Boards ${formatTime(route.boardingTime)} · Gate ${escapeHtml(route.gate)}<br>${issued} of ${capacity} seats issued</div>
      </div>
      <div class="route-actions">
        <button class="button secondary small" data-action="select-route" data-id="${route.id}">Issue pass</button>
        <button class="button danger small" data-action="delete-route" data-id="${route.id}">Delete</button>
      </div>
    </article>`;
  }).join('') : '<div class="empty-state">No routes yet.</div>';
}

function updateSeatOptions() {
  const route = getRoutes().find(item => item.id === passRoute.value);
  if (!route) {
    seatSelect.innerHTML = '<option value="">Select a route first</option>';
    seatSelect.disabled = true;
    return;
  }
  const issuedSeats = new Set(getPasses().filter(pass => pass.routeId === route.id).map(pass => pass.seat));
  const available = buildSeats(route.seatRows, route.seatsPerRow).filter(seat => !issuedSeats.has(seat));
  seatSelect.disabled = available.length === 0;
  seatSelect.innerHTML = available.length
    ? `<option value="">Choose a seat</option>${available.map(seat => `<option value="${seat}">${seat}</option>`).join('')}`
    : '<option value="">Route is fully issued</option>';
}

function renderPassList() {
  const routeId = passRoute.value;
  let passes = getPasses();
  if (routeId) passes = passes.filter(pass => pass.routeId === routeId);
  const routes = getRoutes();
  passList.innerHTML = passes.length ? passes.map(pass => {
    const route = routes.find(item => item.id === pass.routeId);
    return `<article class="pass-row">
      <div class="pass-main">
        <div class="route-code">SEAT ${escapeHtml(pass.seat)} · ${escapeHtml(route?.routeCode || 'UNKNOWN')}</div>
        <div class="route-title">${escapeHtml(pass.passengerName)}</div>
        <div class="pass-meta">${escapeHtml(route?.origin || '—')} → ${escapeHtml(route?.destination || '—')} · ${pass.scannedAt ? `Boarded ${new Date(pass.scannedAt).toLocaleString()}` : 'Not scanned'}</div>
      </div>
      <div class="pass-actions">
        <button class="button secondary small" data-action="preview-pass" data-id="${pass.id}">Preview</button>
        ${pass.scannedAt ? `<button class="button success small" data-action="reset-scan" data-id="${pass.id}">Reset scan</button>` : ''}
        <button class="button danger small" data-action="delete-pass" data-id="${pass.id}">Delete</button>
      </div>
    </article>`;
  }).join('') : '<div class="empty-state">No boarding passes for this view.</div>';
}

function renderPreview() {
  const passes = getPasses();
  if (!selectedPassId && passes.length) selectedPassId = passes[0].id;
  const pass = passes.find(item => item.id === selectedPassId);
  const route = getRoutes().find(item => item.id === pass?.routeId);
  if (!pass || !route) {
    passPreview.innerHTML = '<div class="empty-state">Create a route and issue a pass to see the preview.</div>';
    printPassButton.disabled = true;
    return;
  }
  passPreview.innerHTML = boardingPassMarkup(pass, route, 'preview');
  drawCodes(pass, 'preview');
  printPassButton.disabled = false;
}

function updateStats() {
  document.querySelector('#routeCount').textContent = `${getRoutes().length} route${getRoutes().length === 1 ? '' : 's'}`;
  document.querySelector('#passCount').textContent = `${getPasses().length} pass${getPasses().length === 1 ? '' : 'es'}`;
}

function boardingPassMarkup(pass, route, prefix) {
  return `<article class="boarding-pass">
    <section class="pass-main-panel">
      <div class="pass-brand-row"><div class="pass-brand">BOARDING PASS STUDIO</div><div class="pass-type">Boarding pass</div></div>
      <div class="pass-route">
        <div><div class="airport-code">${escapeHtml(route.origin)}</div><div class="airport-name">${escapeHtml(route.originName || 'Origin')}</div></div>
        <div class="route-arrow">✈</div>
        <div style="text-align:right"><div class="airport-code">${escapeHtml(route.destination)}</div><div class="airport-name">${escapeHtml(route.destinationName || 'Destination')}</div></div>
      </div>
      <div class="pass-details">
        <div class="pass-detail"><span>Passenger</span><strong>${escapeHtml(pass.passengerName)}</strong></div>
        <div class="pass-detail"><span>Route</span><strong>${escapeHtml(route.routeCode)}</strong></div>
        <div class="pass-detail"><span>Date</span><strong>${formatDate(route.flightDate)}</strong></div>
        <div class="pass-detail"><span>Gate</span><strong>${escapeHtml(route.gate)}</strong></div>
        <div class="pass-detail"><span>Boards</span><strong>${formatTime(route.boardingTime)}</strong></div>
        <div class="pass-detail"><span>Departs</span><strong>${formatTime(route.departureTime)}</strong></div>
        <div class="pass-detail"><span>Seat</span><strong>${escapeHtml(pass.seat)}</strong></div>
        <div class="pass-detail"><span>Status</span><strong>${pass.scannedAt ? 'BOARDED' : 'VALID'}</strong></div>
      </div>
      <div class="pass-codes">
        <div class="qr-box" id="${prefix}-qr"></div>
        <div class="barcode-box"><svg id="${prefix}-barcode"></svg></div>
      </div>
    </section>
    <aside class="pass-side-panel">
      <div>
        <div class="pass-type">Seat</div>
        <div class="side-seat">${escapeHtml(pass.seat)}</div>
        <div class="side-details">
          <div class="side-detail"><span>Passenger</span><strong>${escapeHtml(pass.passengerName)}</strong></div>
          <div class="side-detail"><span>Route</span><strong>${escapeHtml(route.routeCode)}</strong></div>
          <div class="side-detail"><span>Gate</span><strong>${escapeHtml(route.gate)}</strong></div>
        </div>
      </div>
      <div class="side-qr" id="${prefix}-side-qr"></div>
    </aside>
  </article>`;
}

function drawCodes(pass, prefix) {
  const payload = makePayload(pass);
  requestAnimationFrame(() => {
    if (window.QRCode) {
      new QRCode(document.getElementById(`${prefix}-qr`), { text: payload, width: 100, height: 100, correctLevel: QRCode.CorrectLevel.M });
      new QRCode(document.getElementById(`${prefix}-side-qr`), { text: payload, width: 100, height: 100, correctLevel: QRCode.CorrectLevel.M });
    }
    if (window.JsBarcode) {
      JsBarcode(`#${prefix}-barcode`, pass.token, { format: 'CODE128', displayValue: true, fontSize: 12, height: 45, margin: 0, background: '#f7f8fb', lineColor: '#101526' });
    }
  });
}

function printPass(pass, route) {
  const popup = window.open('', '_blank', 'width=980,height=680');
  if (!popup) return showToast('Pop-up blocked. Allow pop-ups to print.', 'error');
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Boarding Pass ${escapeHtml(pass.seat)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="${new URL('styles.css', location.href).href}">
    <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\/script>
    <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
    <style>body{background:white;display:grid;place-items:center;padding:30px}.boarding-pass{width:900px;min-width:0;box-shadow:none}.pass-side-panel::before,.pass-side-panel::after{background:white}@media print{body{padding:0}.boarding-pass{width:100%}}</style>
    </head><body>${boardingPassMarkup(pass, route, 'print')}<script>
      window.onload=()=>{const payload=${JSON.stringify(makePayload(pass))};new QRCode(document.getElementById('print-qr'),{text:payload,width:100,height:100});new QRCode(document.getElementById('print-side-qr'),{text:payload,width:100,height:100});JsBarcode('#print-barcode',${JSON.stringify(pass.token)},{format:'CODE128',displayValue:true,fontSize:12,height:45,margin:0,background:'#f7f8fb',lineColor:'#101526'});setTimeout(()=>window.print(),250)};
    <\/script></body></html>`);
  popup.document.close();
}

function value(selector) { return document.querySelector(selector).value.trim(); }
function showToast(message, type = '') {
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.className = 'toast', 2600);
}

window.addEventListener('load', renderPreview);
render();
