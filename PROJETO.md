# Meu Ponto | Minha Jornada

PWA pessoal (HTML + JavaScript puro, sem build e sem dependências) para registrar o ponto, acompanhar quanto o trabalho produz por dia/semana/mês e organizar trabalho × faculdade (UFES, Ciências Contábeis). Pensado para uso principal no **iPhone**; funciona também no computador.

## Como usar

| Objetivo | Comando |
|---|---|
| Abrir no PC | `iniciar.bat` (ou `node serve.js 8080`) → http://localhost:8080 |
| Testes dos cálculos | `npm test` (40 testes, Node ≥ 20) |
| Teste ponta a ponta no Chrome | `node serve.js 8765` e, em outro terminal, `node tools/e2e.mjs` |
| Regerar ícones | `node tools/make-icons.mjs` |

**Publicado em:** <https://gabivianac-dot.github.io/meu-ponto/> (GitHub Pages, repositório público `gabivianac-dot/meu-ponto`, branch `main`). Para atualizar: `git push` e aguardar ~1 min; ao mexer em `js/`, suba a versão de `CACHE` no `sw.js`.

**No iPhone:** o app precisa ser servido por **HTTPS** para instalar na tela de início e funcionar offline (Service Worker exige HTTPS). Abrir por `http://IP-do-PC:8080` (`node serve.js --lan`) funciona só para testar, sem offline. Hospedagem estática gratuita (GitHub Pages, Netlify, Cloudflare Pages) serve; o site contém só o código, nunca os seus dados. Depois: Safari → Compartilhar → *Adicionar à Tela de Início*.

**Dados ficam somente no aparelho** (IndexedDB). PC e celular **não sincronizam**. Use Ajustes → *Baixar backup* com frequência (o iOS pode apagar dados de sites que ficam sem uso; app instalado na tela de início é mais protegido).

## Telas

- **Telas enxutas**: na frente só o número/lista principal; o detalhe fica em seções recolhidas (`<details class="fold">`, helper `fold()` em `js/ui.js`): cálculo do mês, pagamentos, adicionais/descontos, comparativos, formulários de cadastro, fechamentos.
- **Modo teste** (Ajustes, desligado por padrão): alavanca LIGADO/DESLIGADO (role=switch) e selo vermelho "MODO TESTE" no cabeçalho de todas as telas. Ligado, libera `removePunch` (excluir o DIA inteiro) no Ponto; a exclusão fica no histórico. Editar/excluir uma marcação isolada é sempre permitido (com confirmação e log).
- **Banco de horas**: saldo inicial informado em Ajustes (setting `bank`: minutos com sinal + data). Total = saldo + diferença (trabalhado − previsto) dos dias COM ponto depois da data; dias sem ponto não entram. Sem valores embutidos no código (repo público).
- **Tutorial**: tela `#/tutorial` (Mais → Como usar); aviso no Painel na primeira vez.
- **Navegação**: barra de abas inferior (Painel · Ponto · Dinheiro · Faculdade · Mais); “Mais” abre Trabalho × Aulas, Simulador e Ajustes. Visual estilo iOS, claro/escuro automático, ícones SVG (`js/icons.js`).
- **Painel (início)** — saudação por horário + data; card azul com **ganho de hoje em tempo real** (cronômetro 1 s), barra de progresso da jornada, saída prevista (`predictedExit`) e contagem regressiva; quadro Semana/Mês/Previsão do mês (`projectMonth`, estimativa pela escala); **Total de horas** (hoje, semana, mês, desde o início); barra da **meta mensal**; botões de ponto conforme a situação; Meu ponto, banco de horas, Meu dinheiro, Minha faculdade, Próximos eventos e Respostas rápidas. Confete/fogos (`js/fx.js`, canvas, respeita reduzir movimento) ao finalizar a jornada prevista; selo animado a cada marcação.
- **Ponto** — **registro flexível**: `punch.marks = [{t:'HH:MM', k:'in'|'pause'|'lunch'|'back'|'out'}]`, quantas forem necessárias, inclusive nova entrada depois de sair. Botões: Iniciar trabalho / Registrar pausa / Saída para almoço / Retornar / Finalizar (horário do aparelho). `nextKinds` define o que cabe; `validateMarks` recusa duas entradas seguidas, retorno sem pausa, ordem errada e minuto duplicado. Horas = soma só dos trechos trabalhados (pausas não contam). Registros antigos (in/lunchOut/lunchIn/out) são lidos por `marksOf`; os campos antigos são mantidos como resumo (`summaryFields`) para backup, Excel e relatórios. Lista "Registros do dia" com **editar** e **excluir** (confirmação) e "Adicionar registro" (horário esquecido); tudo entra no histórico de alterações (`saveMarks`). **Fim de semana/folga fechado** (só abre como hora extra, de propósito). Horário programado só serve de referência (previsão, saída prevista, atrasos), nunca de bloqueio.
- **Dinheiro** — Dia · Semana (seg–dom, clique no dia, comparativo com 4 semanas) · Mês (produzido → estimado → recebido, pagamentos, adicionais/descontos, **meta do mês** com barra, comparação com o mês anterior, **atrasos de entrada**, **total do mês sem ponto dia a dia** em `settings.monthTotals`) · **Gráficos** (ganhos por mês/semana, horas normais × extras, totais, tabela; 6/12 meses; SVG em `js/charts.js` + geometria testada em `js/core/chart.js`) · Histórico (fechamentos, valor da hora por vigência, Excel/PDF).
- **Faculdade** — calendário, grade semanal, disciplinas (professor, sala, horários, situação), provas e trabalhos, atividades complementares, alterações de matrícula, semestres/fontes (importar/atualizar calendário).
- **Trabalho × Aulas** — escalas (rascunho → confirmação), conflitos, disponibilidade semanal, simulação do mês.
- **Simulador** — horas/dia, meta mensal, aumento do valor da hora.
- **Ajustes** — dados do estudante, % de hora extra, backup/restauração, apagar tudo.

## Arquitetura

```
index.html · manifest.webmanifest · sw.js · css/style.css
js/core/   lógica pura, sem DOM (é o que os testes cobrem)
  time.js      datas ('AAAA-MM-DD', em UTC) e horas ('HH:MM')
  money.js     centavos, vigência do valor da hora, formatação/parse
  day.js       escala vigente, horas trabalhadas, calcDay
  period.js    semana, mês, fechamento financeiro
  academic.js  calendário UFES, alertas, fase do semestre, validação de import
  planner.js   conflitos trabalho×aulas, disponibilidade, simulação mensal
  simulator.js cenários hipotéticos
  xlsx.js      gerador de .xlsx (zip sem compressão)
js/db.js       IndexedDB (stores, backup, restore)
js/store.js    estado em memória + operações (savePunch, fechamentos)
js/ui.js       helpers de interface (esc() em todo texto do usuário)
js/views/      uma tela por arquivo
serve.js       servidor estático local · tools/ (ícones, e2e)
```

## Tabelas (IndexedDB `meu-ponto`)

| Store | Chave | Conteúdo |
|---|---|---|
| `settings` | `key` | `student`, `overtimePct`, `divNotes` |
| `rates` | `from` | valor da hora (`cents`) com data de vigência |
| `schedules` | `id` | escalas: `kind`, `days[]`, 4 horários, `effectiveFrom`, `confirmed` |
| `punches` | `date` | ponto do dia: `in`, `lunchOut`, `lunchIn`, `out`, `note` |
| `punchLog` | `id` | histórico de alterações (`date`, `before`, `after`, `reason`, `source`) → `punches.date` |
| `payments` | `id` | pagamento recebido: `month` (referência), `date`, `cents`, `note` |
| `adjustments` | `id` | adicionais/descontos: `month` ou `*`, `kind`, `mode`, `value` |
| `closings` | `key` (`W:data` / `M:AAAA-MM`) | snapshots de fechamento semanal/mensal |
| `calendars` | `id` | semestre: `semester`, `year`, `resolution`, `source`, `verified`, `events[]`, `versions[]` |
| `courses` | `id` | disciplina: professor, sala, `status`, `meetings[]` → `calendars.semester` |
| `assessments` | `id` | provas/trabalhos → `courses.id` |
| `activities` | `id` | atividades complementares |
| `enrollChanges` | `id` | alterações de matrícula → `courses.id` |

## Regras financeiras

1. Dinheiro em **centavos inteiros**; arredondamento uma única vez por dia (8 h × R$ 11,92 = R$ 95,36).
2. Quatro valores **nunca se misturam**: **produzido** (horas registradas × valor da hora) · **bruto estimado** (produzido + adicionais) · **líquido estimado** (bruto − descontos; só existe se houver descontos cadastrados, senão aparece “—”) · **recebido** (pagamentos que você registrou).
3. Só se usam registros **efetivos** de ponto. Dia sem registro vale R$ 0,00; nada é estimado como ganho.
4. Valor da hora tem **vigência**: dia anterior à data nova mantém o valor antigo.
5. Excedente = horas além da jornada prevista (dia fora da escala: tudo é excedente). Vale a hora normal (**100 %**) a menos que você configure outro percentual em Ajustes. Adicionais e descontos só existem se cadastrados (fixo ou %; adicional incide sobre o produzido, desconto sobre o bruto).
6. Previstas “até hoje” contam só de **hoje para trás e a partir do primeiro dia registrado** (não cobra horas de antes de usar o app nem de dias futuros).
7. Divergência = recebido − estimado (líquido se houver, senão bruto). Só existe se houver pagamento registrado.
8. Jornada de referência: seg–sex, 07:00–12:00 e 13:00–16:00 (8 h efetivas). Intervalo não é contado como trabalho.
9. **Regras do ponto:** dia fora da escala (sáb/dom) só aceita registro marcado como hora extra (`overtime`), validado também no `store.savePunch`; horário já salvo só muda com motivo (`needsReason`) e a alteração fica em `punchLog`; não existe exclusão de ponto.
10. Sequência de batidas aceita: entrada → saída almoço → retorno → saída (ou só entrada → saída). Dia em andamento conta o trecho aberto até “agora”, apenas para hoje.
11. Fechamentos semanais/mensais são guardados automaticamente ao abrir o app depois do fim do período; se os registros mudarem depois, aparece “alterado após o fechamento” e é possível refechar.

## Regras do calendário acadêmico

- Toda data oficial tem **semestre, ano, resolução e fonte**. Importação (JSON) rejeita calendário sem resolução/fonte e datas inválidas.
- **Não se inventam datas.** Eventos que você mesmo cria ficam marcados “manual — não oficial”.
- Atualizar um semestre existente **guarda a versão anterior** (`versions[]`); disciplinas, provas e demais registros nunca são apagados.
- **Cancelamento de disciplina ≠ trancamento de curso** (aviso exibido no evento e na aba Matrícula).
- Alertas (Painel e Calendário): matrícula, resultado, cancelamento, ajuste, início das aulas e fim do semestre — “em N dias”, “≤ 7 dias” em destaque, “em andamento”.
- A **jornada de trabalho nunca muda sozinha**: escalas novas nascem como rascunho e só valem após “Confirmar e ativar”, a partir da data de vigência. Escalas confirmadas não são editadas (preserva horas previstas do passado); use “usar como base”.
- Alerta de mudança de período: aparece quando faltam ≤ 60 dias para o início das aulas e não há escala de aulas confirmada.
- Conflito = sobreposição entre aula e horas de trabalho (o almoço livre não conflita). Disponibilidade = trabalho previsto − conflitos. A simulação mensal é uma **projeção** (sem feriados/faltas/deslocamento).

## Datas oficiais UFES — semestre 2027/1

Fonte: <https://prograd.ufes.br/calendario> · **Resolução CEPE/UFES nº 173/2026**

| Evento | Data |
|---|---|
| Solicitação de matrícula | 22 a 26/02/2027 |
| Processamento das solicitações | 01 a 04/03/2027 |
| Resultado provisório da matrícula | 05/03/2027 |
| Recesso acadêmico | 01 a 07/03/2027 |
| Início das aulas | 08/03/2027 |
| Cancelamento de disciplinas | 08 a 11/03/2027 |
| Ajuste de matrícula | 25 a 29/03/2027 |
| Término do semestre letivo | 13/07/2027 |

> **Origem das datas:** foram informadas por você no pedido; **eu não consegui conferi-las no site oficial**. O semestre está marcado **“a conferir com a fonte”** em Faculdade → Semestres / fontes. Confira e marque “conferido”. Observação: recesso (01–07/03) e processamento (01–04/03) se sobrepõem, como informado.

## Testes realizados

- `npm test`: **40 testes** em `tests/core.test.js` — horas e intervalos, 8 h × R$ 11,92 = R$ 95,36, semana R$ 476,80, excedente/pendente, hora extra configurada, dia incompleto/em andamento, ordem inválida, vigência do valor da hora, escala só confirmada, mês (produzido/bruto/líquido/recebido/divergência), datas UFES, alertas e fase, validação de importação, conflitos, disponibilidade, simulação, simulador, xlsx.
- `tools/e2e.mjs`: ~60 verificações no Chrome real (390 px): registro e correção com histórico, validação, semana R$ 476,80, pagamento e divergência (−R$ 26,80), vigência (R$ 502,72), disciplina × conflito (1h40), rascunho de escala sem ativação automática, calendário/fonte, simulador, exportação Excel, backup, ausência de rolagem horizontal e de erros de JavaScript.
- `.xlsx` gerado foi aberto como zip e cada XML validado como bem formado.

## Pendências

- **Datas UFES 2027/1 não confirmadas**: a página prograd.ufes.br/calendario indica a Res. CEPE 173/2026 (PDF principal ilegível no meu ambiente); as alterações 179/2026 e Decisão Ad Referendum 10/2026 mudam só o fim de 2026/2 (término 16/12, provas finais 17–21/12). Aguardando as datas pela usuária.
- Desconto de minutos/horas direto no Ponto e relatórios de PDF próprios não feitos.
- O app já é PWA instalável (GitHub Pages, HTTPS); testes no iPhone real feitos pela usuária no dia a dia.

- **Não testado em iPhone real** (testado em Chrome emulando 390 px). Instalação offline exige hospedar em HTTPS.
- **Conferir as datas da UFES** com o site oficial (ver acima).
- **Sem sincronização** entre aparelhos; só backup manual em JSON.
- **PDF** é feito pelo diálogo de impressão do navegador (“Salvar como PDF”); não há gerador próprio.
- Sem feriados/faltas/atestados no cálculo da jornada prevista; sem horas noturnas, banco de horas ou DSR (só se você cadastrar como adicional/desconto).
- Jornadas que viram a meia-noite não são suportadas (saída deve ser no mesmo dia).
- Conferir regras do contrato (hora extra, descontos) antes de usar o “líquido estimado”.
- Mensagem original de requisitos chegou cortada no trecho do simulador (“Quanto ganho se aumentar minha…”); implementado como aumento do valor da hora (% ou novo valor).
