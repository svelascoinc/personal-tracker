// Pruebas de la mejora 1 (fecha local, hábitos fuera del tablero, fecha límite opcional).
// Carga la app en un DOM falso con la hora fija a las 23:30 del 18-dic en Santiago.
// Uso: node tests/tracker.test.js   (no necesita instalar nada)
process.env.TZ = 'America/Santiago';
const vm = require('vm'), fs = require('fs'), path = require('path');
const repo = process.argv[2] || path.join(__dirname, '..');
const FIXED = Date.parse('2026-12-19T02:30:00Z'); // 23:30 del 18-dic en Santiago (UTC-3)
function makeCtx(seed) {
  const els = {};
  const el = id => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', className: '',
    classList: { add(){}, remove(){}, toggle(){}, contains(){return false;} }, dataset: {},
    addEventListener(){}, querySelectorAll(){ return []; }, appendChild(){}, click(){} });
  const store = new Map(seed ? [['tracker-v1', JSON.stringify(seed)]] : []);
  const ctx = {
    console, JSON, Math, Promise, Set, Map, Intl, URL: { createObjectURL(){ return ''; } }, Blob: function(){},
    setTimeout, clearTimeout, setInterval, clearInterval,
    document: { getElementById: el, querySelectorAll: () => [], querySelector: () => null, addEventListener(){},
      createElement: () => el('tmp'), documentElement: { dataset: {} }, hidden: false, activeElement: null },
    window: { matchMedia: () => ({ matches: false }) },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    confirm: () => true, alert(){}, fetch: async () => ({}),
    CONFIG: { GOOGLE_CLIENT_ID: 'TU_CLIENT_ID_AQUI' },
  };
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(FIXED); } static now() { return FIXED; } }
  ctx.Date = FakeDate;
  vm.createContext(ctx);
  // const/let de nivel superior quedan en el ámbito del script, así que todo se evalúa en un solo script.
  const code = ['js/utils.js','js/drive.js','js/calendar.js','js/app.js'].map(f => fs.readFileSync(path.join(repo, f), 'utf8')).join('\n;\n')
    + '\n;globalThis.__t = { state: () => state, today, getStreak, getLast14, addTask, openAddTask, render, moveTask, checkHabit, setHabitStatus };';
  vm.runInContext(code, ctx, { filename: 'app-bundle.js' });
  return { ctx, els, T: ctx.__t, store };
}
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASA ' : 'FALLA') + '  ' + msg); if (!cond) fails++; };

// 1) Fecha de noche
{
  const { T } = makeCtx();
  ok(T.today() === '2026-12-18', `today() a las 23:30 en Santiago = ${T.today()} (esperado 2026-12-18)`);
}
// 2) Datos antiguos (schema 3) con tareas diarias de hábitos acumuladas
{
  const seed = { schemaVersion: 3, updatedAt: '2026-12-18T10:00:00Z', currentSprintId: null, sprints: [], epics: [],
    habits: [{ id: 'h1', name: 'Leer 20 min', status: 'active', log: ['2026-12-17', '2026-12-18'] }],
    tasks: [
      ...['2026-12-15','2026-12-16','2026-12-17'].map((d,i) => ({ id: 'ht'+i, title: 'Leer 20 min', habitId: 'h1', status: 'todo', due: d, createdAt: d, category: 'hábito', priority: 'medium' })),
      { id: 'hdone', title: 'Leer 20 min', habitId: 'h1', status: 'done', due: '2026-12-14', createdAt: '2026-12-14', category: 'hábito', priority: 'medium' },
      { id: 'n1', title: 'Terminar CV DevOps', habitId: null, status: 'todo', due: '', createdAt: '2026-12-16', category: 'trabajo', priority: 'high' },
    ] };
  const { T, els } = makeCtx(seed);
  const st = T.state();
  // las tareas normales viven en el sprint actual (lo crea load)
  ok(st.schemaVersion === 4, `migración a schema 4 (quedó ${st.schemaVersion})`);
  ok(['ht0','ht1','ht2'].every(id => st.tasks.find(t => t.id === id).status === 'deleted'), 'tareas diarias de hábitos pendientes quedan archivadas');
  ok(st.tasks.find(t => t.id === 'hdone').status === 'done', 'tarea de hábito ya completada se conserva en el JSON');
  ok(!st.tasks.some(t => t.habitId && t.createdAt === '2026-12-18'), 'ya no se crea una tarea nueva de hábito hoy');
  // forzar la tarea normal al sprint actual y renderizar
  st.tasks.find(t => t.id === 'n1').sprintId = st.currentSprintId;
  st.tasks.filter(t => t.habitId).forEach(t => t.sprintId = st.currentSprintId);
  T.render();
  ok(els['col-todo'].innerHTML.includes('Terminar CV DevOps'), 'el tablero muestra la tarea normal');
  ok(!els['col-todo'].innerHTML.includes('Leer 20 min') && !els['col-done'].innerHTML.includes('Leer 20 min'), 'el tablero no muestra tareas de hábitos');
  ok(((els['overdue-text']||{}).textContent||'') === '', `sin aviso de vencidas (texto: "${((els['overdue-text']||{}).textContent||'')}")`);
  ok(T.getStreak(st.habits[0]) === 2, `racha del hábito con fechas locales = ${T.getStreak(st.habits[0])} (esperado 2)`);
  ok(T.getLast14(st.habits[0]).slice(-2).every(Boolean), 'los últimos 2 días del historial de 14 días salen marcados');
  // marcar y desmarcar el hábito no crea tareas
  const before = st.tasks.length; T.checkHabit('h1'); T.checkHabit('h1'); T.setHabitStatus('h1', 'inactive'); T.setHabitStatus('h1', 'active');
  ok(st.tasks.length === before, 'marcar hábito y reactivarlo no crea tareas');
}
// 3) Fecha límite opcional al crear
{
  const { T, els, ctx } = makeCtx();
  const g = ctx.document.getElementById;
  T.openAddTask('todo');
  ok(els['modal-content'].innerHTML.includes('id="f-due" value=""'), 'el formulario abre con la fecha vacía');
  g('f-title').value = 'Llamar al banco'; g('f-step').value = ''; g('f-cat').value = 'personal'; g('f-pri').value = 'medium'; g('f-due').value = '';
  T.addTask('todo');
  const t = T.state().tasks.find(t => t.title === 'Llamar al banco');
  ok(t && t.due === '' && t.calendarEventId === null, 'se guarda sin fecha y sin evento en Calendar');
  T.render();
  ok(((els['overdue-text']||{}).textContent||'') === '', 'una tarea sin fecha nunca aparece como vencida');
}
console.log(fails ? `\n${fails} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fails ? 1 : 0);
