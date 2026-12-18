function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
// Fecha en formato YYYY-MM-DD según la hora LOCAL del equipo.
// Antes se usaba toISOString(), que devuelve la fecha en UTC: en Chile (UTC-3)
// después de las 21:00 marcaba el día siguiente.
function localDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function today() { return localDate(); }
function nowISO() { return new Date().toISOString(); }

function getWeekId(d = new Date()) {
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const week = Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(week).padStart(2,'0')}`;
}

function getWeekRange(weekId) {
  const [y, w] = weekId.split('-W').map(Number);
  const jan1 = new Date(y, 0, 1);
  const days = (w - 1) * 7;
  const start = new Date(jan1.getTime() + days * 86400000);
  start.setDate(start.getDate() - start.getDay() + 1);
  const end = new Date(start); end.setDate(start.getDate() + 6);
  const fmt = d => d.toLocaleDateString('es', {day:'numeric',month:'short'});
  return `${fmt(start)} — ${fmt(end)}`;
}
