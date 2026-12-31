# CLAUDE.md — Meu Ponto | Minha Jornada

PWA pessoal em JavaScript puro (ES modules), sem build e sem dependências. Veja `PROJETO.md` para telas, tabelas, regras e pendências.

## Comandos
- `npm test` — testes da lógica (`tests/core.test.js`). Rodar antes e depois de mexer em `js/core/`.
- `node serve.js 8765` + `node tools/e2e.mjs` — ponta a ponta no Chrome (precisa do Chrome em `C:/Program Files/Google/Chrome`).
- `node tools/make-icons.mjs` — regenera ícones.

## Regras do projeto
- Lógica de cálculo só em `js/core/` (sem DOM, sem IndexedDB), sempre com teste. Telas em `js/views/`.
- Dinheiro em **centavos inteiros**. Nunca misturar **produzido / bruto / líquido / recebido**.
- Só registros efetivos de ponto geram valores. Não inventar descontos, adicionais, horas extras (padrão 100 %), datas ou regras: tudo configurável pelo usuário.
- Ponto = lista de marcações (`punch.marks`); os campos in/lunchOut/lunchIn/out são só resumo derivado (`summaryFields`). Nunca apagar/zerar registros da usuária; excluir o dia inteiro só com o Modo teste.
- Repo é público: nenhum dado pessoal (saldos, horários, nome) no código; commits com e-mail noreply.
- Jornada de trabalho **nunca** muda automaticamente: escala nova = rascunho + confirmação explícita.
- Datas oficiais da UFES exigem `resolution` + `source`; eventos manuais ficam `official:false`.
- Todo texto vindo do usuário entra em HTML via `esc()`. CSP estrita no `index.html` (sem scripts/estilos inline: larguras de barra via `data-w` + `applyBars`).
- Privacidade: nenhum dado do usuário sai do aparelho; não adicionar chamadas de rede, analytics ou CDNs.
- Ao criar arquivo novo em `js/`, incluí-lo na lista `FILES` do `sw.js` e subir a versão de `CACHE`.
- Mobile-first (iPhone): alvos de toque ≥ 48 px, sem rolagem horizontal.
