/* Personal Manager — apresentação guiada e interativa */
'use strict';
{
  const tourEl = $('#tour'), spot = $('#tourSpot'), card = $('#tourCard');
  let i = 0, savedView = null;
  const narrow = () => innerWidth <= 860;
  const firstBoard = () => state.boards[0];
  const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
  const sidebar = open => $('#sidebar').classList.toggle('open', open && narrow());
  const goBoard = view => {
    const b = firstBoard(); if (!b) return;
    if (savedView === null) savedView = b.view;
    ui.nav = 'board'; ui.boardId = b.id; b.view = view; render();
  };
  const goNav = nav => { ui.nav = nav; ui.boardId = null; render(); };

  const steps = [
    { title: 'Bem-vindo ao Personal Manager 👋', text: 'Em poucos passos você vai ver como organizar a sua vida pessoal: áreas, tarefas, visões, automações e o assistente. Durante a apresentação a tela continua clicável, então experimente à vontade. Use as setas ← → do teclado ou os botões abaixo.',
      before: () => { closeDialogs(); goNav('today'); } },
    { target: '.today-list', title: '☀️ Meu Dia', text: 'É a sua tela inicial: tarefas atrasadas, as de hoje (por horário) e as dos próximos 7 dias. Marque a caixinha para concluir. Experimente digitar no campo “O que você precisa fazer hoje?” e apertar Enter.',
      before: () => { sidebar(false); goNav('today'); } },
    { target: '#boardList', title: '🗂️ Áreas da vida', text: 'Cada área (Casa, Trabalho, Saúde…) é um quadro próprio. O número mostra as tarefas em aberto. Use o ＋ para criar uma nova área. Começar o nome com um emoji (ex.: 🎓 Estudos) define o ícone.',
      before: () => sidebar(true) },
    { target: '.group', title: '▦ Tabela com grupos', text: 'Dentro da área, as tarefas ficam em grupos (ex.: “Esta semana”, “Próximas”). Clique no nome do grupo para renomear e no ▾ para recolher. O cabeçalho mostra o total de itens e o custo.',
      before: () => { sidebar(false); goBoard('table'); } },
    { target: '.task-row .pill-select', title: '🎨 Status e prioridade', text: 'As pílulas coloridas são clicáveis: troque o status (A fazer, Em andamento, Aguardando, Travado, Concluído) ou a prioridade sem abrir a tarefa. O prazo também é editável direto na linha e fica vermelho quando atrasa.' },
    { target: '.add-row input', title: '⌨️ Adicionar escrevendo naturalmente', text: 'Deixei uma frase de exemplo aqui. Clique no campo e aperte Enter: a data, o horário e a prioridade são entendidos automaticamente.',
      before: () => { const inp = $('.add-row input'); if (inp) inp.value = 'Ligar para o dentista amanhã 9h !alta'; } },
    { target: '.kanban', title: '▤ Kanban', text: 'A mesma área vista em colunas por status. Arraste um cartão de uma coluna para outra para mudar o status. A borda colorida do cartão indica a prioridade.',
      before: () => goBoard('kanban') },
    { target: '.calendar', title: '📅 Calendário', text: 'Veja os prazos do mês. Arraste uma tarefa para outro dia para reagendá-la. Use ‹ › para navegar entre os meses.',
      before: () => goBoard('calendar') },
    { target: '.timeline', title: '⏱ Linha do tempo', text: 'As próximas 4 semanas em barras: cada tarefa vai do “Início” ao “Prazo”. É ideal para enxergar o que se sobrepõe.',
      before: () => goBoard('timeline') },
    { target: '.auto-list', title: '⚡ Automações', text: 'Regras “quando… então…” que trabalham por você. Ex.: quando o status mudar para Concluído, mover para o grupo “Finalizadas”, ou quando o prazo vencer, subir a prioridade para Alta. Crie, edite ou desative cada regra.',
      before: () => { closeDialogs(); goBoard('automations'); } },
    { target: '#assistantDlg .dlg', title: '✨ Assistente inteligente', text: 'Escreva várias tarefas, uma por linha. A prévia mostra o que foi entendido: datas (hoje, amanhã, sexta, 15/03, em 3 dias), horário (14h), prioridade (!alta), repetição (toda segunda), custo (R$ 50), tempo (~30min) e área (#casa). Atalho: Ctrl+K.',
      before: () => {
        closeDialogs(); goBoard('table'); openAssistant(true);
        $('#assistantText').value = 'Pagar conta de luz amanhã 10h !alta #casa R$180\nEstudar inglês toda segunda ~45min\nAniversário da Ana 20/12 #presente';
        $('#assistantText').dispatchEvent(new Event('input'));
      } },
    { target: '#templateList', title: '📦 Planos prontos', text: 'Sem saber por onde começar? Escolha um modelo (mudança, viagem, finanças, estudos, rotina saudável ou evento) e uma área completa é criada com tarefas, prazos e uma automação.',
      before: () => { if (!$('#assistantDlg').open) openAssistant(true); $('#assistantDlg details').open = true; } },
    { target: '#taskDlg .dlg', title: '📝 Detalhes da tarefa', text: 'Clicar numa tarefa abre os detalhes: datas, horário, repetição, etiquetas, custo, tempo estimado, notas, subtarefas com progresso e o histórico de tudo que mudou. Tarefas repetidas geram a próxima ocorrência ao serem concluídas.',
      before: () => { closeDialogs(); goBoard('table'); const t = state.tasks.find(t => t.boardId === firstBoard()?.id && t.subtasks.length) || state.tasks[0]; if (t) openTask(t.id, true); } },
    { target: '#tourFocusBtn', title: '▶ Modo foco', text: 'O botão ▶ de cada tarefa inicia um Pomodoro de 25 minutos. O tempo focado fica registrado na tarefa e aparece no painel. Uma notificação avisa quando é hora da pausa.',
      before: () => { closeDialogs(); goNav('today'); const b = document.querySelector('.today-item [data-act="focus"]'); if (b) b.id = 'tourFocusBtn'; } },
    { target: '.stats', title: '📊 Painel geral', text: 'Os números de todas as áreas: % concluído, atrasadas, custo previsto, horas estimadas e tempo em foco. Os gráficos mostram a divisão por status, prioridade e área, e a sua produtividade nos últimos 7 dias.',
      before: () => goNav('dashboard') },
    { target: '.sidebar-footer', title: '🌓 Tema e backup', text: 'Alterne entre tema claro e escuro. Seus dados ficam só no seu navegador: use Exportar para salvar uma cópia em JSON e Importar para restaurar em outro aparelho.',
      before: () => sidebar(true) },
    { title: 'Pronto! 🎉', text: 'Agora é com você. Crie a sua primeira área, use o ✨ Assistente e deixe as automações trabalharem. Você pode rever esta apresentação a qualquer momento no botão 🎓 da barra lateral.',
      before: () => { sidebar(false); goNav('today'); } },
  ];

  function place() {
    const s = steps[i];
    const el = s.target && document.querySelector(s.target);
    const pad = 8, vw = innerWidth, vh = innerHeight;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (!el) {
      spot.classList.add('center');
      card.style.left = (vw - cw) / 2 + 'px';
      card.style.top = Math.max(12, (vh - ch) / 2) + 'px';
      return;
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    const top = Math.max(4, r.top - pad), left = Math.max(4, r.left - pad);
    const w = Math.min(vw - 8, r.right + pad) - left, h = Math.min(vh - 8, r.bottom + pad) - top;
    spot.classList.remove('center');
    Object.assign(spot.style, { top: top + 'px', left: left + 'px', width: w + 'px', height: h + 'px' });
    let cx, cy;
    if (top + h + 12 + ch < vh) { cy = top + h + 12; cx = left; }
    else if (top - 12 - ch > 0) { cy = top - 12 - ch; cx = left; }
    else if (left + w + 12 + cw < vw) { cx = left + w + 12; cy = top; }
    else if (left - 12 - cw > 0) { cx = left - 12 - cw; cy = top; }
    else { cx = (vw - cw) / 2; cy = vh - ch - 12; }
    card.style.left = Math.min(Math.max(12, cx), vw - cw - 12) + 'px';
    card.style.top = Math.min(Math.max(12, cy), vh - ch - 12) + 'px';
  }

  function show(n) {
    i = Math.max(0, Math.min(steps.length - 1, n));
    const s = steps[i];
    try { s.before?.(); } catch (e) { console.warn(e); }
    $('#tourStep').textContent = `Passo ${i + 1} de ${steps.length}`;
    $('#tourTitle').textContent = s.title;
    $('#tourText').textContent = s.text;
    $('#tourDots').innerHTML = steps.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('');
    $('#tourPrev').disabled = i === 0;
    $('#tourNext').textContent = i === steps.length - 1 ? 'Começar a usar ✓' : 'Próximo ›';
    requestAnimationFrame(() => requestAnimationFrame(place));
  }

  function start() { savedView = null; tourEl.hidden = false; show(0); $('#tourNext').focus(); }
  function end() {
    tourEl.hidden = true;
    closeDialogs(); sidebar(false);
    const b = firstBoard(); if (b && savedView !== null) { b.view = savedView; save(); }
    savedView = null;
    try { localStorage.setItem('gestperson:tour', '1'); } catch (e) { /* ignora */ }
    goNav('today');
  }

  $('#tourBtn').onclick = () => { sidebar(false); start(); };
  $('#tourNext').onclick = () => (i === steps.length - 1 ? end() : show(i + 1));
  $('#tourPrev').onclick = () => show(i - 1);
  $('#tourSkip').onclick = end;
  document.addEventListener('keydown', e => {
    if (tourEl.hidden || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); $('#tourNext').click(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    if (e.key === 'Escape') end();
  });
  addEventListener('resize', () => { if (!tourEl.hidden) place(); });
  new ResizeObserver(() => { if (!tourEl.hidden) place(); }).observe(card);

  let seen = false;
  try { seen = localStorage.getItem('gestperson:tour') === '1'; } catch (e) { /* ignora */ }
  if (!seen) setTimeout(start, 400);
}
