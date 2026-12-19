/* Personal Manager — gestão pessoal de tarefas (100% no navegador, dados em localStorage) */
'use strict';

const STORAGE_KEY = 'gestperson:v1'; // chave mantida do nome antigo para não perder dados salvos

const STATUSES = [
  { id: 'todo',    label: 'A fazer',      color: '#94a3b8' },
  { id: 'doing',   label: 'Em andamento', color: '#f59e0b' },
  { id: 'waiting', label: 'Aguardando',   color: '#8b5cf6' },
  { id: 'stuck',   label: 'Travado',      color: '#ef4444' },
  { id: 'done',    label: 'Concluído',    color: '#10b981' },
];
const PRIORITIES = [
  { id: 'none',     label: '—',       color: '#cbd5e1' },
  { id: 'low',      label: 'Baixa',   color: '#60a5fa' },
  { id: 'medium',   label: 'Média',   color: '#6366f1' },
  { id: 'high',     label: 'Alta',    color: '#f97316' },
  { id: 'critical', label: 'Crítica', color: '#be123c' },
];
const PALETTE = ['#0f766e', '#2563eb', '#db2777', '#ea580c', '#7c3aed', '#16a34a', '#0891b2', '#ca8a04'];
const statusOf = id => STATUSES.find(s => s.id === id) || STATUSES[0];
const prioOf = id => PRIORITIES.find(p => p.id === id) || PRIORITIES[0];

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtDate = s => s ? parseISO(s).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '';
const money = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const isOverdue = t => t.due && t.status !== 'done' && t.due < todayISO();

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2400);
}


/* diálogo próprio (substitui confirm/prompt, que alguns ambientes bloqueiam) */
function ask(msg, { input = false, value = '' } = {}) {
  return new Promise(resolve => {
    const dlg = $('#askDlg'), inp = $('#askInput');
    $('#askMsg').textContent = msg;
    inp.hidden = !input; inp.value = value;
    dlg.onclose = () => resolve(dlg.returnValue === 'ok' ? (input ? inp.value.trim() : true) : (input ? '' : false));
    dlg.returnValue = '';
    dlg.showModal();
    if (input) inp.focus();
  });
}

/* ---------- estado ---------- */
let state = load();
let ui = { nav: 'today', boardId: null, search: '', fStatus: '', fPriority: '', calMonth: new Date(), editing: null };

function seed() {
  const t = new Date();
  const d = n => iso(addDays(t, n));
  const b1 = { id: uid(), name: 'Casa', color: '#0f766e', icon: '🏠', view: 'table', groups: [], automations: [] };
  const b2 = { id: uid(), name: 'Trabalho', color: '#2563eb', icon: '💼', view: 'kanban', groups: [], automations: [] };
  const b3 = { id: uid(), name: 'Saúde & Bem-estar', color: '#db2777', icon: '💪', view: 'calendar', groups: [], automations: [] };
  const g = (b, name, color) => { const x = { id: uid(), name, color, collapsed: false }; b.groups.push(x); return x.id; };
  const g1 = g(b1, 'Esta semana', '#0f766e'), g2 = g(b1, 'Próximas', '#94a3b8'), g1d = g(b1, 'Finalizadas', '#10b981');
  const g3 = g(b2, 'Projetos', '#2563eb'), g4 = g(b2, 'Rotina', '#0891b2');
  const g5 = g(b3, 'Hábitos', '#db2777');
  b1.automations.push({ id: uid(), on: 'status', value: 'done', action: 'move', arg: g1d, enabled: true });
  b2.automations.push({ id: uid(), on: 'overdue', value: '', action: 'priority', arg: 'high', enabled: true });
  const mk = (b, gid, title, o = {}) => newTask({ boardId: b.id, groupId: gid, title, ...o });
  const tasks = [
    mk(b1, g1, 'Pagar conta de luz', { due: d(1), priority: 'high', tags: ['contas'], cost: 180 }),
    mk(b1, g1, 'Fazer compras do mês', { due: d(2), status: 'doing', cost: 650, subtasks: [{ id: uid(), text: 'Hortifruti', done: true }, { id: uid(), text: 'Limpeza', done: false }, { id: uid(), text: 'Padaria', done: false }] }),
    mk(b1, g2, 'Revisão do carro', { start: d(5), due: d(8), priority: 'medium', cost: 400 }),
    mk(b2, g3, 'Preparar apresentação trimestral', { start: d(-2), due: d(4), status: 'doing', priority: 'critical', estimate: 240 }),
    mk(b2, g3, 'Atualizar currículo', { due: d(10), priority: 'low' }),
    mk(b2, g4, 'Responder e-mails', { due: d(0), repeat: 'daily', estimate: 30 }),
    mk(b3, g5, 'Academia', { due: d(0), time: '07:00', repeat: 'daily', tags: ['hábito'] }),
    mk(b3, g5, 'Consulta médica', { due: d(6), time: '14:30', priority: 'medium' }),
    mk(b3, g5, 'Beber 2L de água', { due: d(0), repeat: 'daily', status: 'done' }),
  ];
  return { boards: [b1, b2, b3], tasks, theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', history: {} };
}

function newTask(o) {
  return {
    id: uid(), title: 'Nova tarefa', status: 'todo', priority: 'none', start: '', due: '', time: '', repeat: '',
    tags: [], estimate: 0, cost: 0, notes: '', subtasks: [], spent: 0,
    created: new Date().toISOString(), completedAt: o.status === 'done' ? new Date().toISOString() : null,
    log: [{ at: new Date().toISOString(), msg: 'Tarefa criada' }], ...o,
  };
}

function load() {
  try { const s = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (s && s.boards) return s; } catch (e) { /* ignora */ }
  return seed();
}
function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function commit() { save(); render(); }

const board = () => state.boards.find(b => b.id === ui.boardId);
const boardOf = t => state.boards.find(b => b.id === t.boardId);
const taskById = id => state.tasks.find(t => t.id === id);
const logTask = (t, msg) => { t.log = t.log || []; t.log.unshift({ at: new Date().toISOString(), msg }); t.log.length = Math.min(t.log.length, 30); };

/* ---------- regras de negócio + automações ---------- */
function setStatus(t, status) {
  if (t.status === status) return;
  const prev = t.status;
  t.status = status;
  logTask(t, `Status: ${statusOf(prev).label} → ${statusOf(status).label}`);
  if (status === 'done') {
    t.completedAt = new Date().toISOString();
    const k = todayISO();
    state.history[k] = (state.history[k] || 0) + 1;
    if (t.repeat) spawnNext(t);
  } else if (prev === 'done') {
    t.completedAt = null;
  }
  runAutomations('status', t, status);
}

function spawnNext(t) {
  const base = t.due ? parseISO(t.due) : new Date();
  const next = new Date(base);
  if (t.repeat === 'daily') next.setDate(next.getDate() + 1);
  if (t.repeat === 'weekly') next.setDate(next.getDate() + 7);
  if (t.repeat === 'monthly') next.setMonth(next.getMonth() + 1);
  const shift = t.start && t.due ? (parseISO(t.due) - parseISO(t.start)) / 864e5 : null;
  const copy = newTask({
    ...structuredClone(t), id: uid(), status: 'todo', due: iso(next), completedAt: null, spent: 0,
    start: shift != null ? iso(addDays(next, -shift)) : '',
    subtasks: t.subtasks.map(s => ({ ...s, id: uid(), done: false })),
    log: [{ at: new Date().toISOString(), msg: 'Criada pela recorrência' }],
  });
  t.repeat = '';
  state.tasks.push(copy);
  toast(`🔁 Próxima ocorrência criada para ${fmtDate(copy.due)}`);
}

function runAutomations(on, t, value) {
  const b = boardOf(t);
  if (!b) return;
  for (const r of b.automations || []) {
    if (!r.enabled || r.on !== on) continue;
    if (on === 'status' && r.value !== value) continue;
    applyAction(r, t);
  }
}
function applyAction(r, t) {
  if (r.action === 'move' && b_hasGroup(t.boardId, r.arg)) { t.groupId = r.arg; logTask(t, '⚡ Movida por automação'); }
  if (r.action === 'priority') { t.priority = r.arg; logTask(t, `⚡ Prioridade → ${prioOf(r.arg).label}`); }
  if (r.action === 'status' && t.status !== r.arg) { t.status = r.arg; logTask(t, `⚡ Status → ${statusOf(r.arg).label}`); }
  if (r.action === 'notify') notify(`⚡ ${t.title}`, r.arg || 'Automação disparada');
}
const b_hasGroup = (bid, gid) => state.boards.find(b => b.id === bid)?.groups.some(g => g.id === gid);

function checkOverdueAutomations() {
  let changed = false;
  for (const t of state.tasks) {
    if (isOverdue(t) && !t._overdueFired) {
      t._overdueFired = true; changed = true;
      runAutomations('overdue', t);
    }
  }
  return changed;
}

function notify(title, body) {
  toast(`${title} — ${body}`);
  if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: 'icon.svg' });
}

/* ---------- assistente (linguagem natural) ---------- */
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function parseLine(line, defaultBoardId) {
  let text = ' ' + line.trim() + ' ';
  const r = { title: '', priority: 'none', due: '', time: '', repeat: '', tags: [], cost: 0, estimate: 0, boardId: defaultBoardId };
  const take = (re, fn) => { text = text.replace(re, (...m) => { fn(m); return ' '; }); };
  const now = new Date();

  take(/\s!(cr[ií]tica|urgente|alta|m[eé]dia|baixa)(?=\s)/i, m => {
    const k = norm(m[1]);
    r.priority = k === 'critica' || k === 'urgente' ? 'critical' : k === 'alta' ? 'high' : k === 'media' ? 'medium' : 'low';
  });
  take(/\s(?:urgente)\s/i, () => { r.priority = 'critical'; });
  take(/\sR\$\s?(\d+(?:[.,]\d{1,2})?)/i, m => { r.cost = parseFloat(m[1].replace(',', '.')); });
  take(/\s~(\d+)\s?(min|h)(?=\s)/i, m => { r.estimate = +m[1] * (m[2].toLowerCase() === 'h' ? 60 : 1); });
  take(/\s(?:às|as)?\s?(\d{1,2})(?::|h)(\d{2})?\s?(?:h)?(?=\s)/i, m => {
    const h = +m[1]; if (h < 24) r.time = `${pad(h)}:${m[2] || '00'}`;
  });
  take(/\s(todo dia|todos os dias|diariamente)(?=\s)/i, () => { r.repeat = 'daily'; if (!r.due) r.due = iso(now); });
  take(/\s(todo m[eê]s|mensalmente)(?=\s)/i, () => { r.repeat = 'monthly'; });
  take(/\s(toda semana|semanalmente)(?=\s)/i, () => { r.repeat = 'weekly'; });
  take(/\stod[ao]s?\s(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)s?(?:-feira)?(?=\s)/i, m => {
    r.repeat = 'weekly'; r.due = iso(nextWeekday(norm(m[1]), true));
  });
  take(/\sdepois de amanh[ãa](?=\s)/i, () => { r.due = iso(addDays(now, 2)); });
  take(/\samanh[ãa](?=\s)/i, () => { r.due = iso(addDays(now, 1)); });
  take(/\shoje(?=\s)/i, () => { r.due = iso(now); });
  take(/\s(?:na\s)?pr[oó]xima semana(?=\s)/i, () => { r.due = iso(nextWeekday('segunda', false)); });
  take(/\sem (\d+) dias?(?=\s)/i, m => { r.due = iso(addDays(now, +m[1])); });
  take(/\s(?:dia\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, m => {
    let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
    let d = new Date(y, +m[2] - 1, +m[1]);
    if (!m[3] && d < addDays(now, -1)) d.setFullYear(y + 1);
    r.due = iso(d);
  });
  take(/\s(?:na\s|no\s|nesta\s|neste\s)?(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)(?:-feira)?(?=\s)/i, m => {
    r.due = iso(nextWeekday(norm(m[1]), false));
  });
  take(/\s#([\p{L}\p{N}_-]+)/u, function tag(m) {
    const b = state.boards.find(b => norm(b.name).startsWith(norm(m[1])));
    if (b) r.boardId = b.id; else r.tags.push(m[1]);
  });
  // várias tags
  while (/\s#[\p{L}\p{N}_-]+/u.test(text)) take(/\s#([\p{L}\p{N}_-]+)/u, m => r.tags.push(m[1]));

  r.title = text.replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
  return r;
}
function nextWeekday(name, allowToday) {
  const target = WEEKDAYS.map(norm).indexOf(name.replace('-feira', ''));
  const d = new Date();
  let diff = (target - d.getDay() + 7) % 7;
  if (diff === 0 && !allowToday) diff = 7;
  return addDays(d, diff);
}

const TEMPLATES = [
  { name: '🚚 Mudança de casa', tasks: [['Pesquisar empresas de mudança', 0, 'high'], ['Separar e doar o que não usa', 3], ['Comprar caixas e fita', 5], ['Transferir contas de luz, água e internet', 10, 'high'], ['Atualizar endereço nos bancos', 14], ['Embalar cômodo por cômodo', 18], ['Dia da mudança', 21, 'critical'], ['Limpeza do imóvel antigo', 22]] },
  { name: '✈️ Planejar viagem', tasks: [['Definir destino e orçamento', 0, 'high'], ['Comprar passagens', 3, 'high'], ['Reservar hospedagem', 4], ['Verificar documentos / passaporte', 5, 'critical'], ['Montar roteiro', 10], ['Contratar seguro viagem', 12], ['Fazer as malas', 20]] },
  { name: '💰 Organizar finanças', tasks: [['Listar todas as receitas', 0], ['Listar despesas fixas', 1], ['Categorizar gastos do último mês', 2], ['Definir meta de economia', 3, 'high'], ['Montar reserva de emergência', 30, 'medium'], ['Revisar assinaturas e cancelar não usadas', 4]] },
  { name: '📚 Projeto de estudos', tasks: [['Definir objetivo e prazo', 0, 'high'], ['Escolher materiais / curso', 2], ['Montar cronograma semanal', 3], ['Estudar módulo 1', 7], ['Revisão + exercícios', 10], ['Estudar módulo 2', 14], ['Simulado final', 28, 'high']] },
  { name: '🥗 Rotina saudável', tasks: [['Caminhada 30 min', 0, 'medium', 'daily'], ['Beber 2L de água', 0, 'none', 'daily'], ['Preparar marmitas da semana', 0, 'none', 'weekly'], ['Dormir antes das 23h', 0, 'none', 'daily'], ['Agendar check-up', 7, 'high']] },
  { name: '🎉 Organizar evento', tasks: [['Definir data e lista de convidados', 0, 'high'], ['Reservar local', 3, 'high'], ['Enviar convites', 7], ['Contratar buffet / comprar comida', 14], ['Decoração', 20], ['Confirmar presenças', 25], ['Dia do evento', 30, 'critical']] },
];

/* ---------- render principal ---------- */
function render() {
  document.documentElement.dataset.theme = state.theme;
  renderSidebar();
  const b = board();
  $('#boardToolbar').hidden = !b;
  const h1 = $('#viewTitle');
  h1.contentEditable = b ? 'true' : 'false';
  if (ui.nav === 'today') { h1.textContent = '☀️ Meu Dia'; $('#viewSubtitle').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); renderToday(); return; }
  if (ui.nav === 'dashboard') { h1.textContent = '📊 Painel geral'; $('#viewSubtitle').textContent = 'Visão consolidada de todas as áreas'; renderDashboard(state.tasks); return; }
  if (!b) { ui.nav = 'today'; return render(); }
  if (document.activeElement !== h1) h1.textContent = `${b.icon || ''} ${b.name}`.trim();
  const ts = state.tasks.filter(t => t.boardId === b.id);
  const done = ts.filter(t => t.status === 'done').length;
  $('#viewSubtitle').textContent = `${ts.length} tarefas · ${done} concluídas · ${ts.length ? Math.round(done / ts.length * 100) : 0}% de progresso`;
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x.dataset.view === b.view));
  ({ table: renderTable, kanban: renderKanban, calendar: renderCalendar, timeline: renderTimeline, automations: renderAutomations }[b.view] || renderTable)(b);
}

function renderSidebar() {
  document.querySelectorAll('.nav-main .nav-item').forEach(x => x.classList.toggle('active', x.dataset.nav === ui.nav));
  $('#boardList').innerHTML = state.boards.map(b => {
    const open = state.tasks.filter(t => t.boardId === b.id && t.status !== 'done').length;
    return `<button class="nav-item ${ui.nav === 'board' && ui.boardId === b.id ? 'active' : ''}" data-board="${b.id}">
      <span class="dot" style="background:${b.color}"></span>${esc(b.icon || '')} ${esc(b.name)}<span class="count">${open}</span></button>`;
  }).join('');
}

function visibleTasks(list) {
  const q = norm(ui.search);
  return list.filter(t =>
    (!q || norm(t.title + ' ' + t.tags.join(' ') + ' ' + t.notes).includes(q)) &&
    (!ui.fStatus || t.status === ui.fStatus) &&
    (!ui.fPriority || t.priority === ui.fPriority));
}

const statusSelect = t => `<select class="pill-select" data-act="status" data-id="${t.id}" style="background:${statusOf(t.status).color}">
  ${STATUSES.map(s => `<option value="${s.id}" ${s.id === t.status ? 'selected' : ''}>${s.label}</option>`).join('')}</select>`;
const prioSelect = t => `<select class="pill-select" data-act="priority" data-id="${t.id}" style="background:${prioOf(t.priority).color}">
  ${PRIORITIES.map(p => `<option value="${p.id}" ${p.id === t.priority ? 'selected' : ''}>${p.label}</option>`).join('')}</select>`;
const subProgress = t => t.subtasks.length ? Math.round(t.subtasks.filter(s => s.done).length / t.subtasks.length * 100) : (t.status === 'done' ? 100 : 0);
const metaLine = t => [
  t.subtasks.length ? `☑ ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : '',
  t.repeat ? '🔁' : '', t.time ? `🕒 ${t.time}` : '', t.notes ? '📝' : '',
  t.tags.map(x => `<span class="tag">${esc(x)}</span>`).join(''),
].filter(Boolean).join(' ');

/* Tabela */
function renderTable(b) {
  const html = b.groups.map(g => {
    const ts = visibleTasks(state.tasks.filter(t => t.boardId === b.id && t.groupId === g.id));
    const cost = ts.reduce((a, t) => a + (+t.cost || 0), 0);
    return `<div class="group" data-group="${g.id}">
      <div class="group-head">
        <button class="collapse" data-act="collapse" data-group="${g.id}">${g.collapsed ? '▸' : '▾'}</button>
        <span class="bar" style="background:${g.color}"></span>
        <h3 contenteditable="true" data-act="rename-group" data-group="${g.id}" style="color:${g.color}">${esc(g.name)}</h3>
        <span class="muted">${ts.length} itens${cost ? ' · ' + money(cost) : ''}</span>
        <span class="spacer"></span>
        <button class="icon-btn" data-act="del-group" data-group="${g.id}" title="Excluir grupo">🗑</button>
      </div>
      ${g.collapsed ? '' : `<table class="table">
        <thead><tr><th></th><th>Tarefa</th><th>Status</th><th>Prioridade</th><th>Prazo</th><th>Progresso</th><th>Custo</th><th></th></tr></thead>
        <tbody>
        ${ts.map(t => `<tr class="task-row ${t.status === 'done' ? 'done' : ''}" style="box-shadow: inset 4px 0 ${g.color}">
          <td style="width:30px"><input type="checkbox" class="check" data-act="toggle" data-id="${t.id}" ${t.status === 'done' ? 'checked' : ''}></td>
          <td class="title-cell" data-act="open" data-id="${t.id}"><div class="t">${esc(t.title)}</div><div class="meta">${metaLine(t)}</div></td>
          <td>${statusSelect(t)}</td>
          <td>${prioSelect(t)}</td>
          <td class="date-cell ${isOverdue(t) ? 'overdue' : ''}"><input type="date" data-act="due" data-id="${t.id}" value="${t.due}"></td>
          <td><div class="progress" title="${subProgress(t)}%"><span style="width:${subProgress(t)}%"></span></div></td>
          <td class="muted">${t.cost ? money(t.cost) : ''}</td>
          <td class="row-actions"><button class="icon-btn" data-act="focus" data-id="${t.id}" title="Iniciar foco (25 min)">▶</button><button class="icon-btn" data-act="delete" data-id="${t.id}" title="Excluir">🗑</button></td>
        </tr>`).join('')}
        <tr class="add-row"><td colspan="8"><input placeholder="＋ Adicionar tarefa (aceita linguagem natural: 'ligar pro dentista amanhã 10h !alta')" data-act="add" data-group="${g.id}"></td></tr>
        </tbody></table>`}
    </div>`;
  }).join('');
  $('#content').innerHTML = html || `<div class="empty">Nenhum grupo ainda. Clique em “＋ Grupo”.</div>`;
}

/* Kanban */
function renderKanban(b) {
  const ts = visibleTasks(state.tasks.filter(t => t.boardId === b.id));
  $('#content').innerHTML = `<div class="kanban">${STATUSES.map(s => {
    const col = ts.filter(t => t.status === s.id);
    return `<div class="column" data-drop-status="${s.id}">
      <div class="column-head"><span class="dot" style="background:${s.color}"></span>${s.label}<span class="count">${col.length}</span></div>
      ${col.map(t => `<div class="card" draggable="true" data-drag="${t.id}" data-act="open" data-id="${t.id}" style="border-left-color:${prioOf(t.priority).color}">
        <div class="t">${esc(t.title)}</div>
        <div class="meta">${t.due ? `<span class="${isOverdue(t) ? 'danger' : ''}">📅 ${fmtDate(t.due)}</span>` : ''}
          ${t.priority !== 'none' ? `<span>⚑ ${prioOf(t.priority).label}</span>` : ''} ${metaLine(t)}</div>
      </div>`).join('')}
      <button class="add-card" data-act="add-in-status" data-status="${s.id}">＋ Adicionar</button>
    </div>`;
  }).join('')}</div>`;
}

/* Calendário */
function renderCalendar(b, allTasks) {
  const m = ui.calMonth;
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  const ts = visibleTasks(allTasks || state.tasks.filter(t => t.boardId === b.id)).filter(t => t.due);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i), k = iso(d);
    const items = ts.filter(t => t.due === k);
    cells += `<div class="day ${d.getMonth() !== m.getMonth() ? 'other' : ''} ${k === todayISO() ? 'today' : ''}" data-drop-date="${k}">
      <div class="num">${d.getDate()}</div>
      ${items.map(t => `<div class="cal-item" draggable="true" data-drag="${t.id}" data-act="open" data-id="${t.id}" style="background:${statusOf(t.status).color}">${t.time ? t.time + ' ' : ''}${esc(t.title)}</div>`).join('')}
    </div>`;
  }
  $('#content').innerHTML = `<div class="cal-head">
      <button class="ghost" data-act="cal-prev">‹</button>
      <h3>${m.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h3>
      <button class="ghost" data-act="cal-next">›</button>
      <button class="ghost" data-act="cal-today">Hoje</button>
      <span class="muted">Arraste tarefas entre os dias para reagendar.</span>
    </div>
    <div class="calendar">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<div class="dow">${d}</div>`).join('')}${cells}</div>`;
}

/* Linha do tempo */
function renderTimeline(b) {
  const days = 28, start = addDays(new Date(), -3);
  const startK = iso(start);
  const ts = visibleTasks(state.tasks.filter(t => t.boardId === b.id && (t.due || t.start)))
    .sort((a, c) => (a.start || a.due).localeCompare(c.start || c.due));
  const dayIdx = k => Math.round((parseISO(k) - parseISO(startK)) / 864e5);
  const head = Array.from({ length: days }, (_, i) => { const d = addDays(start, i); return `<div class="${iso(d) === todayISO() ? 'today' : ''}">${d.getDate()}<br>${'DSTQQSS'[d.getDay()]}</div>`; }).join('');
  const rows = ts.map(t => {
    const s = dayIdx(t.start || t.due), e = dayIdx(t.due || t.start);
    const l = Math.max(0, s), r = Math.min(days - 1, e);
    const bar = r < 0 || l > days - 1 ? '' :
      `<div class="tl-bar" data-act="open" data-id="${t.id}" style="left:${l / days * 100}%;width:${(r - l + 1) / days * 100}%;background:${statusOf(t.status).color}">${esc(t.title)}</div>`;
    return `<div class="tl-label" data-act="open" data-id="${t.id}">${esc(t.title)}</div><div class="tl-track">${bar}</div>`;
  }).join('');
  $('#content').innerHTML = `<p class="muted">Próximas 4 semanas · defina “Início” e “Prazo” nas tarefas para ver barras de duração.</p>
    <div class="timeline"><div class="tl-grid" style="grid-template-columns:220px 1fr">
      <div class="tl-label"><b>Tarefa</b></div><div class="tl-days">${head}</div>${rows || '<div class="tl-label muted">Nenhuma tarefa com data.</div><div></div>'}
    </div></div>`;
}

/* Automações */
function renderAutomations(b) {
  const opt = (arr, v) => arr.map(x => `<option value="${x.id}" ${x.id === v ? 'selected' : ''}>${esc(x.label || x.name)}</option>`).join('');
  const argField = r => r.action === 'move' ? `<select data-auto="arg" data-rid="${r.id}">${opt(b.groups, r.arg)}</select>`
    : r.action === 'priority' ? `<select data-auto="arg" data-rid="${r.id}">${opt(PRIORITIES, r.arg)}</select>`
    : r.action === 'status' ? `<select data-auto="arg" data-rid="${r.id}">${opt(STATUSES, r.arg)}</select>`
    : `<input data-auto="arg" data-rid="${r.id}" value="${esc(r.arg)}" placeholder="mensagem">`;
  $('#content').innerHTML = `<p class="muted">Receitas “Quando… então…” que trabalham por você nesta área.</p>
  <div class="auto-list">${(b.automations || []).map(r => `<div class="auto">
    ⚡ Quando
    <select data-auto="on" data-rid="${r.id}">
      <option value="status" ${r.on === 'status' ? 'selected' : ''}>o status mudar para</option>
      <option value="created" ${r.on === 'created' ? 'selected' : ''}>uma tarefa for criada</option>
      <option value="overdue" ${r.on === 'overdue' ? 'selected' : ''}>o prazo vencer</option>
    </select>
    ${r.on === 'status' ? `<select data-auto="value" data-rid="${r.id}">${opt(STATUSES, r.value)}</select>` : ''}
    então
    <select data-auto="action" data-rid="${r.id}">
      <option value="move" ${r.action === 'move' ? 'selected' : ''}>mover para o grupo</option>
      <option value="priority" ${r.action === 'priority' ? 'selected' : ''}>definir prioridade</option>
      <option value="status" ${r.action === 'status' ? 'selected' : ''}>definir status</option>
      <option value="notify" ${r.action === 'notify' ? 'selected' : ''}>me notificar</option>
    </select>
    ${argField(r)}
    <label class="switch"><input type="checkbox" data-auto="enabled" data-rid="${r.id}" ${r.enabled ? 'checked' : ''}> ativa</label>
    <button class="icon-btn" data-auto="delete" data-rid="${r.id}">🗑</button>
  </div>`).join('') || '<div class="empty">Nenhuma automação ainda.</div>'}
  <button class="primary" data-act="add-auto" style="align-self:flex-start">＋ Nova automação</button></div>`;
}

/* Painel */
function renderDashboard(list) {
  const ts = visibleTasks(list);
  const done = ts.filter(t => t.status === 'done');
  const open = ts.filter(t => t.status !== 'done');
  const overdue = ts.filter(isOverdue);
  const cost = open.reduce((a, t) => a + (+t.cost || 0), 0);
  const est = open.reduce((a, t) => a + (+t.estimate || 0), 0);
  const focus = ts.reduce((a, t) => a + (+t.spent || 0), 0);
  const pct = ts.length ? Math.round(done.length / ts.length * 100) : 0;
  const bars = (items, total) => items.map(i => `<div class="hbar"><span>${esc(i.label)}</span><div class="track"><span style="width:${total ? i.n / total * 100 : 0}%;background:${i.color}"></span></div><b>${i.n}</b></div>`).join('');
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(new Date(), i - 6); return { d, n: state.history[iso(d)] || 0 }; });
  const maxW = Math.max(1, ...week.map(w => w.n));
  const upcoming = open.filter(t => t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 7);
  $('#content').innerHTML = `
  <div class="stats">
    <div class="stat"><div class="v">${ts.length}</div><div class="l">Tarefas</div></div>
    <div class="stat"><div class="v" style="color:#10b981">${pct}%</div><div class="l">Concluídas</div></div>
    <div class="stat"><div class="v" style="color:var(--danger)">${overdue.length}</div><div class="l">Atrasadas</div></div>
    <div class="stat"><div class="v">${money(cost)}</div><div class="l">Custo previsto em aberto</div></div>
    <div class="stat"><div class="v">${Math.round(est / 60 * 10) / 10}h</div><div class="l">Tempo estimado restante</div></div>
    <div class="stat"><div class="v">${focus} min</div><div class="l">Tempo em foco</div></div>
  </div>
  <div class="panels">
    <div class="panel"><h3>Por status</h3>${bars(STATUSES.map(s => ({ label: s.label, color: s.color, n: ts.filter(t => t.status === s.id).length })), ts.length)}</div>
    <div class="panel"><h3>Por prioridade (em aberto)</h3>${bars(PRIORITIES.slice(1).map(p => ({ label: p.label, color: p.color, n: open.filter(t => t.priority === p.id).length })), open.length)}</div>
    <div class="panel"><h3>Por área</h3>${bars(state.boards.map(b => ({ label: b.name, color: b.color, n: ts.filter(t => t.boardId === b.id).length })), ts.length)}</div>
    <div class="panel"><h3>Concluídas nos últimos 7 dias</h3><div class="week-chart">${week.map(w => `<div class="col"><b>${w.n || ''}</b><span style="height:${w.n / maxW * 100}%"></span>${'DSTQQSS'[w.d.getDay()]}</div>`).join('')}</div></div>
    <div class="panel"><h3>Próximos prazos</h3>${upcoming.map(t => `<div class="hbar" style="grid-template-columns:70px 1fr auto;cursor:pointer" data-act="open" data-id="${t.id}"><span class="${isOverdue(t) ? 'danger' : 'muted'}">${fmtDate(t.due)}</span><span>${esc(t.title)}</span><span class="tag">${esc(boardOf(t)?.name || '')}</span></div>`).join('') || '<p class="muted">Nada pendente 🎉</p>'}</div>
  </div>`;
}

/* Meu Dia */
function renderToday() {
  const t0 = todayISO(), wk = iso(addDays(new Date(), 7));
  const all = visibleTasks(state.tasks);
  const overdue = all.filter(isOverdue);
  const today = all.filter(t => t.due === t0).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const week = all.filter(t => t.due > t0 && t.due <= wk && t.status !== 'done').sort((a, b) => a.due.localeCompare(b.due));
  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const pending = today.filter(t => t.status !== 'done').length;
  const item = t => `<div class="today-item ${t.status === 'done' ? 'done' : ''}">
    <input type="checkbox" class="check" data-act="toggle" data-id="${t.id}" ${t.status === 'done' ? 'checked' : ''}>
    <div class="t" data-act="open" data-id="${t.id}"><span>${t.time ? `<b>${t.time}</b> · ` : ''}${esc(t.title)}</span>
      <small><span style="color:${boardOf(t)?.color}">●</span> ${esc(boardOf(t)?.name || '')} ${t.due && t.due !== t0 ? '· ' + fmtDate(t.due) : ''} ${metaLine(t)}</small></div>
    ${prioSelect(t)} ${statusSelect(t)}
    <button class="icon-btn" data-act="focus" data-id="${t.id}" title="Iniciar foco">▶</button>
  </div>`;
  $('#content').innerHTML = `<div class="today-list">
    <div class="greeting">${hello}! ${pending ? `Você tem <b>${pending}</b> tarefa(s) para hoje${overdue.length ? ` e <b class="danger">${overdue.length}</b> atrasada(s)` : ''}.` : 'Tudo em dia por hoje. ✨'}</div>
    <input placeholder="＋ O que você precisa fazer hoje? (Enter)" data-act="add-today">
    ${overdue.length ? `<div class="section-title danger">Atrasadas</div>${overdue.map(item).join('')}` : ''}
    <div class="section-title">Hoje</div>${today.map(item).join('') || '<p class="muted">Nada agendado para hoje.</p>'}
    <div class="section-title">Próximos 7 dias</div>${week.map(item).join('') || '<p class="muted">Semana livre.</p>'}
  </div>`;
}

/* ---------- criação ---------- */
function createFromText(text, defaults) {
  const p = parseLine(text, defaults.boardId);
  if (!p.title) return null;
  const b = state.boards.find(x => x.id === p.boardId) || state.boards[0];
  if (!b) { toast('Crie uma área primeiro'); return null; }
  let gid = defaults.groupId && p.boardId === defaults.boardId ? defaults.groupId : b.groups[0]?.id;
  if (!gid) { const g = { id: uid(), name: 'Tarefas', color: b.color, collapsed: false }; b.groups.push(g); gid = g.id; }
  const t = newTask({ ...defaults, ...p, boardId: b.id, groupId: gid, due: p.due || defaults.due || '', status: defaults.status || 'todo' });
  state.tasks.push(t);
  runAutomations('created', t);
  return t;
}

/* ---------- diálogo da tarefa ---------- */
function openTask(id, nonModal) {
  const t = taskById(id); if (!t) return;
  ui.editing = structuredClone(t);
  const b = boardOf(t);
  $('#tTitle').value = t.title;
  $('#tStatus').innerHTML = STATUSES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
  $('#tPriority').innerHTML = PRIORITIES.map(p => `<option value="${p.id}">${p.label === '—' ? 'Sem prioridade' : p.label}</option>`).join('');
  $('#tGroup').innerHTML = state.boards.map(bb => `<optgroup label="${esc(bb.name)}">${bb.groups.map(g => `<option value="${bb.id}|${g.id}">${esc(g.name)}</option>`).join('')}</optgroup>`).join('');
  $('#tStatus').value = t.status; $('#tPriority').value = t.priority;
  $('#tStart').value = t.start; $('#tDue').value = t.due; $('#tTime').value = t.time; $('#tRepeat').value = t.repeat;
  $('#tGroup').value = `${b.id}|${t.groupId}`;
  $('#tTags').value = t.tags.join(', '); $('#tEstimate').value = t.estimate || ''; $('#tCost').value = t.cost || '';
  $('#tNotes').value = t.notes;
  renderSubtasks();
  $('#tActivity').innerHTML = (t.log || []).map(l => `<div>${new Date(l.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} — ${esc(l.msg)}</div>`).join('') + (t.spent ? `<div>⏱ ${t.spent} min em foco</div>` : '');
  nonModal ? $('#taskDlg').show() : $('#taskDlg').showModal();
}
function renderSubtasks() {
  const e = ui.editing;
  $('#tSubList').innerHTML = e.subtasks.map(s => `<li class="${s.done ? 'done' : ''}"><input type="checkbox" class="check" data-sub="${s.id}" ${s.done ? 'checked' : ''}><span>${esc(s.text)}</span><button type="button" data-subdel="${s.id}">✕</button></li>`).join('');
  $('#tSubProgress').textContent = e.subtasks.length ? `${e.subtasks.filter(s => s.done).length}/${e.subtasks.length}` : '';
}
function saveTask() {
  const t = taskById(ui.editing.id); if (!t) return;
  const [bid, gid] = $('#tGroup').value.split('|');
  if (t.boardId !== bid) logTask(t, `Movida para ${state.boards.find(b => b.id === bid)?.name}`);
  Object.assign(t, {
    title: $('#tTitle').value.trim() || t.title, priority: $('#tPriority').value,
    start: $('#tStart').value, due: $('#tDue').value, time: $('#tTime').value, repeat: $('#tRepeat').value,
    boardId: bid, groupId: gid, tags: $('#tTags').value.split(',').map(s => s.trim()).filter(Boolean),
    estimate: +$('#tEstimate').value || 0, cost: +$('#tCost').value || 0, notes: $('#tNotes').value,
    subtasks: ui.editing.subtasks,
  });
  if (t.due >= todayISO()) delete t._overdueFired;
  setStatus(t, $('#tStatus').value);
  commit();
}

/* ---------- foco (pomodoro) ---------- */
let focus = null;
function startFocus(id) {
  const t = taskById(id); if (!t) return;
  stopFocus(true);
  focus = { id, left: 25 * 60, paused: false, startedLeft: 25 * 60 };
  if (t.status === 'todo') { setStatus(t, 'doing'); commit(); }
  $('#focusTask').textContent = t.title;
  $('#focusTimer').hidden = false;
  tickFocus();
  focus.timer = setInterval(tickFocus, 1000);
}
function tickFocus() {
  if (!focus) return;
  if (!focus.paused) focus.left--;
  $('#focusClock').textContent = `${pad(Math.floor(focus.left / 60))}:${pad(focus.left % 60)}`;
  $('#focusPause').textContent = focus.paused ? '▶' : '⏸';
  if (focus.left <= 0) { notify('⏰ Foco concluído!', 'Hora de uma pausa de 5 minutos.'); stopFocus(); }
}
function stopFocus(silent) {
  if (!focus) return;
  clearInterval(focus.timer);
  const mins = Math.round((focus.startedLeft - focus.left) / 60);
  const t = taskById(focus.id);
  if (t && mins > 0) { t.spent = (t.spent || 0) + mins; logTask(t, `⏱ ${mins} min de foco`); save(); if (!silent) render(); }
  focus = null;
  $('#focusTimer').hidden = true;
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { ui.nav = nav.dataset.nav; ui.boardId = null; $('#sidebar').classList.remove('open'); return render(); }
  const bb = e.target.closest('[data-board]');
  if (bb) { ui.nav = 'board'; ui.boardId = bb.dataset.board; $('#sidebar').classList.remove('open'); return render(); }
  const tab = e.target.closest('.tab');
  if (tab) { board().view = tab.dataset.view; return commit(); }

  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, t = el.dataset.id && taskById(el.dataset.id);
  if (['status', 'priority', 'due', 'add', 'add-today', 'rename-group'].includes(act)) return;
  if (act === 'open' && !e.target.closest('input,select,button')) openTask(el.dataset.id);
  if (act === 'toggle') { setStatus(t, el.checked ? 'done' : 'todo'); commit(); }
  if (act === 'delete') ask(`Excluir "${t.title}"?`).then(ok => { if (ok) { state.tasks = state.tasks.filter(x => x !== t); commit(); } });
  if (act === 'focus') startFocus(t.id);
  if (act === 'collapse') { const g = board().groups.find(g => g.id === el.dataset.group); g.collapsed = !g.collapsed; commit(); }
  if (act === 'del-group') {
    const b = board(); if (b.groups.length <= 1) return toast('A área precisa de pelo menos um grupo');
    const g = b.groups.find(g => g.id === el.dataset.group);
    ask(`Excluir o grupo "${g.name}" e suas tarefas?`).then(ok => {
      if (!ok) return;
      b.groups = b.groups.filter(x => x !== g);
      state.tasks = state.tasks.filter(x => x.groupId !== g.id);
      commit();
    });
  }
  if (act === 'add-in-status') {
    const bid = board().id, st = el.dataset.status;
    ask('Nova tarefa:', { input: true }).then(title => { if (title && createFromText(title, { boardId: bid, status: st })) commit(); });
  }
  if (act === 'cal-prev') { ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() - 1, 1); render(); }
  if (act === 'cal-next') { ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + 1, 1); render(); }
  if (act === 'cal-today') { ui.calMonth = new Date(); render(); }
  if (act === 'add-auto') { board().automations.push({ id: uid(), on: 'status', value: 'done', action: 'notify', arg: 'Parabéns! 🎉', enabled: true }); commit(); }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'status') { setStatus(taskById(el.dataset.id), el.value); commit(); }
  if (el.dataset.act === 'priority') { const t = taskById(el.dataset.id); t.priority = el.value; logTask(t, `Prioridade → ${prioOf(el.value).label}`); commit(); }
  if (el.dataset.act === 'due') { const t = taskById(el.dataset.id); t.due = el.value; delete t._overdueFired; logTask(t, `Prazo → ${fmtDate(el.value) || 'sem prazo'}`); commit(); }
  if (el.dataset.auto) {
    const r = board().automations.find(r => r.id === el.dataset.rid);
    const k = el.dataset.auto;
    r[k] = k === 'enabled' ? el.checked : el.value;
    if (k === 'action') r.arg = r.action === 'move' ? board().groups[0]?.id : r.action === 'priority' ? 'high' : r.action === 'status' ? 'doing' : 'Automação disparada';
    if (k === 'on' && r.on === 'status') r.value = 'done';
    commit();
  }
});
document.addEventListener('click', e => {
  const d = e.target.closest('[data-auto="delete"]');
  if (d) { const b = board(); b.automations = b.automations.filter(r => r.id !== d.dataset.rid); commit(); }
});

document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && (el.dataset.act === 'add' || el.dataset.act === 'add-today') && el.value.trim()) {
    const defaults = el.dataset.act === 'add' ? { boardId: board().id, groupId: el.dataset.group } : { boardId: state.boards[0]?.id, due: todayISO() };
    const t = createFromText(el.value, defaults);
    if (t) { commit(); toast(`✅ "${t.title}" criada`); }
    const sel = el.dataset.act === 'add' ? `[data-act="add"][data-group="${el.dataset.group}"]` : '[data-act="add-today"]';
    $(sel)?.focus();
  }
  if (e.key === 'Enter' && el.isContentEditable) { e.preventDefault(); el.blur(); }
  if (e.key === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openAssistant(); }
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) && !el.isContentEditable) { e.preventDefault(); $('#searchInput').focus(); }
});

document.addEventListener('focusout', e => {
  const el = e.target;
  if (el.dataset?.act === 'rename-group') {
    const g = board()?.groups.find(g => g.id === el.dataset.group);
    if (g && el.textContent.trim()) { g.name = el.textContent.trim(); save(); }
  }
  if (el.id === 'viewTitle' && board()) {
    const txt = el.textContent.trim();
    const m = txt.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
    const b = board();
    if (m) { b.icon = m[1]; b.name = m[2] || b.name; } else if (txt) { b.icon = ''; b.name = txt; }
    commit();
  }
});

/* arrastar e soltar (kanban + calendário) */
document.addEventListener('dragstart', e => {
  const c = e.target.closest('[data-drag]'); if (!c) return;
  e.dataTransfer.setData('text/plain', c.dataset.drag); c.classList.add('dragging');
});
document.addEventListener('dragend', e => e.target.classList?.remove('dragging'));
document.addEventListener('dragover', e => {
  const z = e.target.closest('[data-drop-status],[data-drop-date]'); if (!z) return;
  e.preventDefault(); document.querySelectorAll('.drag-over').forEach(x => x !== z && x.classList.remove('drag-over')); z.classList.add('drag-over');
});
document.addEventListener('drop', e => {
  const z = e.target.closest('[data-drop-status],[data-drop-date]'); if (!z) return;
  e.preventDefault();
  const t = taskById(e.dataTransfer.getData('text/plain')); if (!t) return;
  if (z.dataset.dropStatus) setStatus(t, z.dataset.dropStatus);
  if (z.dataset.dropDate) { t.due = z.dataset.dropDate; delete t._overdueFired; logTask(t, `Reagendada para ${fmtDate(t.due)}`); }
  commit();
});

/* diálogo tarefa */
$('#taskForm').addEventListener('submit', e => { if (e.submitter?.value === 'save') saveTask(); });
$('#tDelete').onclick = () => {
  const t = taskById(ui.editing.id);
  $('#taskDlg').close();
  ask(`Excluir "${t.title}"?`).then(ok => { if (ok) { state.tasks = state.tasks.filter(x => x !== t); commit(); } else openTask(t.id); });
};
$('#tDuplicate').onclick = () => {
  const t = taskById(ui.editing.id);
  const c = newTask({ ...structuredClone(t), id: uid(), title: t.title + ' (cópia)', log: [{ at: new Date().toISOString(), msg: 'Duplicada' }] });
  state.tasks.push(c); $('#taskDlg').close(); commit(); toast('Tarefa duplicada');
};
$('#tSubNew').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const v = e.target.value.trim(); if (!v) return;
  ui.editing.subtasks.push({ id: uid(), text: v, done: false }); e.target.value = ''; renderSubtasks();
});
$('#tSubList').addEventListener('click', e => {
  const s = e.target.dataset.sub, d = e.target.dataset.subdel;
  if (s) { const x = ui.editing.subtasks.find(x => x.id === s); x.done = e.target.checked; renderSubtasks(); }
  if (d) { ui.editing.subtasks = ui.editing.subtasks.filter(x => x.id !== d); renderSubtasks(); }
});

/* assistente */
function openAssistant(nonModal) {
  const sel = $('#assistantBoard');
  sel.innerHTML = state.boards.map(b => `<option value="${b.id}">${esc(b.icon || '')} ${esc(b.name)}</option>`).join('');
  sel.value = ui.boardId || state.boards[0]?.id;
  $('#assistantText').value = '';
  $('#assistantPreview').innerHTML = '';
  $('#templateList').innerHTML = TEMPLATES.map((t, i) => `<button type="button" data-tpl="${i}">${t.name}<br><small class="muted">${t.tasks.length} tarefas</small></button>`).join('');
  nonModal ? $('#assistantDlg').show() : $('#assistantDlg').showModal();
  $('#assistantText').focus();
}
function previewAssistant() {
  const lines = $('#assistantText').value.split('\n').filter(l => l.trim());
  $('#assistantPreview').innerHTML = lines.map(l => {
    const p = parseLine(l, $('#assistantBoard').value);
    const b = state.boards.find(b => b.id === p.boardId);
    return `<div class="p"><b>${esc(p.title)}</b>
      ${p.due ? `<span class="tag">📅 ${fmtDate(p.due)}</span>` : ''}${p.time ? `<span class="tag">🕒 ${p.time}</span>` : ''}
      ${p.priority !== 'none' ? `<span class="tag">⚑ ${prioOf(p.priority).label}</span>` : ''}${p.repeat ? `<span class="tag">🔁 ${{ daily: 'diária', weekly: 'semanal', monthly: 'mensal' }[p.repeat]}</span>` : ''}
      ${p.cost ? `<span class="tag">${money(p.cost)}</span>` : ''}${p.estimate ? `<span class="tag">~${p.estimate} min</span>` : ''}
      ${p.tags.map(x => `<span class="tag">#${esc(x)}</span>`).join('')}<span class="muted">→ ${esc(b?.name || '')}</span></div>`;
  }).join('');
}
$('#quickAddBtn').onclick = () => openAssistant();
$('#assistantText').addEventListener('input', previewAssistant);
$('#assistantBoard').addEventListener('change', previewAssistant);
$('#assistantOk').onclick = e => {
  const lines = $('#assistantText').value.split('\n').filter(l => l.trim());
  if (!lines.length) { e.preventDefault(); return; }
  lines.forEach(l => createFromText(l, { boardId: $('#assistantBoard').value }));
  commit(); toast(`✨ ${lines.length} tarefa(s) criada(s)`);
};
$('#templateList').addEventListener('click', e => {
  const btn = e.target.closest('[data-tpl]'); if (!btn) return;
  const tpl = TEMPLATES[+btn.dataset.tpl];
  const name = tpl.name.replace(/^\S+\s/, '');
  const b = { id: uid(), name, color: PALETTE[state.boards.length % PALETTE.length], icon: tpl.name.split(' ')[0], view: 'table', groups: [], automations: [] };
  const gTodo = { id: uid(), name: 'Plano', color: b.color, collapsed: false };
  const gDone = { id: uid(), name: 'Concluído', color: '#10b981', collapsed: true };
  b.groups.push(gTodo, gDone);
  b.automations.push({ id: uid(), on: 'status', value: 'done', action: 'move', arg: gDone.id, enabled: true });
  state.boards.push(b);
  tpl.tasks.forEach(([title, off, prio = 'none', repeat = '']) =>
    state.tasks.push(newTask({ boardId: b.id, groupId: gTodo.id, title, due: iso(addDays(new Date(), off)), priority: prio, repeat })));
  $('#assistantDlg').close();
  ui.nav = 'board'; ui.boardId = b.id;
  commit(); toast(`📦 Plano "${name}" criado com ${tpl.tasks.length} tarefas`);
});

/* barra lateral e toolbar */
$('#addBoardBtn').onclick = async () => {
  const name = await ask('Nome da nova área (ex.: 🎓 Estudos):', { input: true }); if (!name) return;
  const m = name.trim().match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  const color = PALETTE[state.boards.length % PALETTE.length];
  const b = { id: uid(), name: m ? m[2] : name.trim(), icon: m ? m[1] : '📁', color, view: 'table', groups: [{ id: uid(), name: 'Tarefas', color, collapsed: false }], automations: [] };
  state.boards.push(b); ui.nav = 'board'; ui.boardId = b.id; commit();
};
$('#addGroupBtn').onclick = async () => {
  const name = await ask('Nome do grupo:', { input: true }); if (!name) return;
  const b = board(); b.groups.push({ id: uid(), name, color: PALETTE[b.groups.length % PALETTE.length], collapsed: false }); b.view = 'table'; commit();
};
$('#deleteBoardBtn').onclick = async () => {
  const b = board();
  if (!await ask(`Excluir a área "${b.name}" e todas as suas tarefas?`)) return;
  state.boards = state.boards.filter(x => x !== b);
  state.tasks = state.tasks.filter(t => t.boardId !== b.id);
  ui.nav = 'today'; ui.boardId = null; commit();
};
$('#filterStatus').innerHTML += STATUSES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
$('#filterPriority').innerHTML += PRIORITIES.slice(1).map(p => `<option value="${p.id}">${p.label}</option>`).join('');
$('#filterStatus').onchange = e => { ui.fStatus = e.target.value; render(); };
$('#filterPriority').onchange = e => { ui.fPriority = e.target.value; render(); };
$('#searchInput').oninput = e => { ui.search = e.target.value; render(); };
$('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
$('#themeBtn').onclick = () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; commit(); };
$('#exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `personal-manager-backup-${todayISO()}.json` });
  try { a.click(); } catch (err) { /* download bloqueado */ }
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  navigator.clipboard?.writeText(JSON.stringify(state)).then(() => toast('Backup exportado e copiado'), () => toast('Backup exportado'));
};
$('#importInput').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.boards) || !Array.isArray(data.tasks)) throw new Error('formato');
    if (!await ask('Substituir todos os dados atuais pelo backup?')) return;
    state = { history: {}, ...data }; ui.nav = 'today'; ui.boardId = null; commit(); toast('Backup importado');
  } catch { toast('Arquivo inválido'); }
  e.target.value = '';
};
$('#focusPause').onclick = () => { if (focus) { focus.paused = !focus.paused; tickFocus(); focus.left++; } };
$('#focusStop').onclick = () => stopFocus();

/* lembretes por horário */
const reminded = new Set();
function checkReminders() {
  const now = new Date(), k = todayISO(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  for (const t of state.tasks) {
    if (t.due === k && t.time && t.time <= hm && t.status !== 'done' && !reminded.has(t.id + k)) {
      reminded.add(t.id + k);
      if (t.time >= `${pad(now.getHours() - 1)}:00`) notify(`🔔 ${t.title}`, `Agendado para ${t.time}`);
    }
  }
  if (checkOverdueAutomations()) commit();
}

/* iniciar */
if ('Notification' in window && Notification.permission === 'default') {
  document.addEventListener('click', () => Notification.requestPermission(), { once: true });
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
checkOverdueAutomations();
save();
render();
setInterval(checkReminders, 30000);
checkReminders();
