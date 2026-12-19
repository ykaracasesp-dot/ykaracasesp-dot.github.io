# Personal Manager

<img src="icons/icon-192.png" alt="Ícone do Personal Manager" width="96">

![Personal Manager no computador: quadro Kanban](tela-computador.jpg)

<img src="tela-celular.jpg" alt="Personal Manager no celular: tela Meu Dia" width="300">

Gestão pessoal de tarefas inspirada em ferramentas de gestão de equipes, mas pensada para **uma pessoa**: organize as áreas da sua vida (casa, trabalho, saúde, estudos…) em quadros visuais.

Funciona 100% no navegador: sem cadastro e sem servidor. Os dados ficam no `localStorage` do seu dispositivo.

## Funcionalidades

- **☀️ Meu Dia**: tarefas atrasadas, de hoje e dos próximos 7 dias.
- **Áreas da vida** (quadros) com **grupos**, status coloridos, prioridades, prazos, etiquetas, custo (R$), tempo estimado, notas e subtarefas com barra de progresso.
- **5 visualizações por área**: Tabela, Kanban (arrastar e soltar), Calendário (arraste para reagendar), Linha do tempo e Automações.
- **⚡ Automações** do tipo "quando… então…": mover de grupo, mudar prioridade ou status, ou notificar quando o status mudar, quando a tarefa for criada ou quando o prazo vencer.
- **✨ Assistente em linguagem natural**: `Pagar conta de luz amanhã 10h !alta #casa R$180 ~15min`
  - Datas: `hoje`, `amanhã`, `depois de amanhã`, `sexta`, `15/03`, `em 3 dias`, `próxima semana`
  - Horário: `14h`, `14:30`, `às 9h`
  - Prioridade: `!baixa`, `!média`, `!alta`, `!crítica` ou `urgente`
  - Recorrência: `todo dia`, `toda segunda`, `toda semana`, `todo mês`
  - `#nome-da-área` envia para a área; outras `#tags` viram etiquetas
- **📦 Modelos de plano**: mudança, viagem, finanças, estudos, rotina saudável e evento.
- **🔁 Tarefas recorrentes**: ao concluir uma, a próxima é criada automaticamente.
- **⏱ Modo foco (Pomodoro de 25 min)** por tarefa, com registro do tempo gasto.
- **📊 Painel geral**: progresso, atrasos, custos, horas estimadas, gráficos por status, prioridade e área, e produtividade semanal.
- Lembretes por horário (notificações do navegador), tema claro e escuro, busca (`/`), assistente (`Ctrl+K`), exportar e importar backup em JSON, PWA instalável que funciona offline e layout responsivo para celular.

## Como usar

Acesse https://ykaracasesp-dot.github.io/personal-manager/ ou abra o `index.html` no navegador.

## Tecnologias

HTML, CSS e JavaScript puros, sem dependências.
