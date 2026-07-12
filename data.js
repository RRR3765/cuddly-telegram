const STORAGE_KEYS = {
  routes: 'boarding_routes_v1',
  passes: 'boarding_passes_v1'
};

export function getRoutes() {
  return safeParse(localStorage.getItem(STORAGE_KEYS.routes), []);
}

export function getPasses() {
  return safeParse(localStorage.getItem(STORAGE_KEYS.passes), []);
}

export function saveRoutes(routes) {
  localStorage.setItem(STORAGE_KEYS.routes, JSON.stringify(routes));
  announceChange();
}

export function savePasses(passes) {
  localStorage.setItem(STORAGE_KEYS.passes, JSON.stringify(passes));
  announceChange();
}

export function uid(prefix = 'id') {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${Date.now().toString(36)}_${random[0].toString(36)}${random[1].toString(36)}`;
}

export function createToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function makePayload(pass) {
  return `BPASS|${pass.routeId}|${pass.id}|${pass.token}`;
}

export function parsePayload(raw) {
  const value = String(raw || '').trim();
  const parts = value.split('|');
  if (parts.length === 4 && parts[0] === 'BPASS') {
    return { routeId: parts[1], passId: parts[2], token: parts[3] };
  }
  return { token: value };
}

export function formatDate(dateValue) {
  if (!dateValue) return '—';
  const date = new Date(`${dateValue}T12:00:00`);
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export function formatTime(timeValue) {
  if (!timeValue) return '—';
  const [hour, minute] = timeValue.split(':').map(Number);
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function buildSeats(rows, seatsPerRow) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const output = [];
  for (let row = 1; row <= Number(rows); row++) {
    for (let seat = 0; seat < Number(seatsPerRow); seat++) {
      output.push(`${row}${letters[seat]}`);
    }
  }
  return output;
}

export function exportBundle() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    routes: getRoutes(),
    passes: getPasses()
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `boarding-system-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function importBundle(file) {
  const text = await file.text();
  const payload = JSON.parse(text);
  if (!payload || !Array.isArray(payload.routes) || !Array.isArray(payload.passes)) {
    throw new Error('That file is not a valid boarding-system export.');
  }
  saveRoutes(payload.routes);
  savePasses(payload.passes);
  return { routes: payload.routes.length, passes: payload.passes.length };
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[char]));
}

function safeParse(value, fallback) {
  try { return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}

function announceChange() {
  window.dispatchEvent(new CustomEvent('boarding-data-change'));
  try {
    const channel = new BroadcastChannel('boarding-pass-system');
    channel.postMessage({ type: 'data-change', at: Date.now() });
    channel.close();
  } catch {}
}
