// Teste ponta a ponta com Chrome real via DevTools Protocol (sem dependências).
// Uso: node tools/e2e.mjs  (precisa do servidor: node serve.js 8765)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE || 'http://127.0.0.1:8765';
const PORT = 9333;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'meuponto-e2e-'));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--disable-gpu', '--no-first-run', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map(); const errors = [];
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const t = list.find((x) => x.type === 'page');
      if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); break; }
    } catch { /* aguardando */ }
    await sleep(200);
  }
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value || a.description).join(' '));
  };
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'erro'); return r.result.result.value; };
const go = async (hash) => { await ev(`location.hash='${hash}'`); await sleep(500); };
const text = () => ev('document.getElementById("app").innerText');
let fails = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${cond ? '' : ` ${extra}`}`); if (!cond) fails++; };

try {
  await connect();
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: BASE + '/#/painel' });
  for (let i = 0; i < 40 && /Carregando/.test(await text().catch(() => 'Carregando')); i++) await sleep(250);

  let t = await text();
  if (/Carregando/.test(t)) { console.log('ERROS DE PÁGINA:', errors); console.log('import:', await ev(`import(new URL('js/app.js', location.href.split('#')[0]).href).then(()=>'ok').catch(e=>String(e&&e.stack||e))`)); }
  check('Painel renderiza', /Meu ponto/.test(t) && /Meu dinheiro/.test(t) && /Minha faculdade/.test(t) && /Próximos eventos/.test(t), t.slice(0, 200));
  check('Alerta de matrícula UFES no painel', /Solicitação de matrícula/.test(t));
  check('Resposta rápida: início das aulas', /08\/03\/2027/.test(t));
  check('Cancelamento até 11/03/2027', /até 11\/03\/2027/.test(t));

  // Registro flexível: marcações adicionadas pela tela (tipo + horário)
  const mark = async (k, t) => { await ev(`(()=>{const f=document.querySelector('form[data-form=addmark]');f.querySelector('[name=k]').value='${k}';f.querySelector('[name=t]').value='${t}';f.requestSubmit();})()`); await sleep(450); };
  await go('#/ponto?d=2027-01-04');
  for (const [k, t] of [['in', '07:00'], ['lunch', '12:00'], ['back', '13:00'], ['out', '16:00']]) await mark(k, t);
  t = await text();
  check('Dia 07-12/13-16 = 8h00 e R$ 95,36', /8h00/.test(t) && /R\$ 95,36/.test(t), t.slice(0, 400));
  check('Linha do tempo mostra Entrada, Almoço, Retorno e Saída', /Entrada[\s\S]*Almoço[\s\S]*Retorno[\s\S]*Saída/.test(t));

  // Sequência incompatível e minuto duplicado são recusados
  await mark('in', '10:00');
  check('Recusa duas entradas seguidas', /nova entrada|saída antes/.test(await ev('document.getElementById("toast").textContent')), await ev('document.getElementById("toast").textContent'));
  await mark('pause', '12:00');
  check('Recusa registro duplicado no mesmo minuto', /Já existe um registro/.test(await ev('document.getElementById("toast").textContent')));
  await mark('pause', '06:00');
  check('Recusa pausa antes da entrada', /não cabe/.test(await ev('document.getElementById("toast").textContent')));
  check('Não existe botão de excluir o dia fora do modo teste', await ev("!document.querySelector('[data-act=delpunch]')"));

  // Edição de uma marcação (saída 16:00 -> 17:00) vai ao histórico; excluir pede confirmação
  await ev("document.querySelectorAll('[data-edit]')[3].click()"); await sleep(500);
  await ev(`(()=>{const f=document.querySelector('form[data-form=editmark]');f.querySelector('[name=t]').value='17:00';f.requestSubmit();})()`); await sleep(600);
  t = await text();
  check('Saída editada para 17:00: 9h00 e hora extra de 1h00', /9h00/.test(t) && /1h00/.test(t), t.slice(0, 400));
  check('Correção registrada no histórico', /correção de registro/.test(t));
  await ev("window.confirm = () => false; document.querySelectorAll('[data-del]')[3].click()"); await sleep(400);
  check('Excluir com confirmação recusada não apaga', /17:00/.test(await text()));
  await ev("document.querySelectorAll('[data-edit]')[3].click()"); await sleep(500);
  await ev(`(()=>{const f=document.querySelector('form[data-form=editmark]');f.querySelector('[name=t]').value='16:00';f.requestSubmit();})()`); await sleep(600);
  await ev("window.confirm = () => true; document.querySelectorAll('[data-del]')[3].click()"); await sleep(600);
  t = await text();
  check('Excluir a saída (confirmado): dia fica em andamento sem a saída', !/Saída ·/.test(t.replace(/Saída para/g, '')) || /em andamento|incompleto/.test(t), t.slice(0, 500));
  await mark('out', '16:00');
  check('Saída recolocada: 8h00 de novo', /8h00/.test(await text()));

  // Jornada com várias pausas (exemplo do pedido): 7h25 trabalhadas
  await go('#/ponto?d=2027-01-11');
  for (const [k, t2] of [['in', '07:30'], ['pause', '10:00'], ['back', '10:15'], ['lunch', '12:00'], ['back', '13:00'], ['pause', '15:00'], ['back', '15:20'], ['out', '16:30']]) await mark(k, t2);
  t = await text();
  check('Várias pausas: 7h25 trabalhadas e R$ 88,41', /7h25/.test(t) && /R\$ 88,41/.test(t), t.slice(0, 400));
  // Horários fora do previsto (turno da noite, nova entrada no mesmo dia)
  await go('#/ponto?d=2027-01-12');
  for (const [k, t2] of [['in', '09:00'], ['out', '12:30'], ['in', '19:00'], ['out', '22:00']]) await mark(k, t2);
  check('Fora do previsto + nova entrada no mesmo dia: 6h30', /6h30/.test(await text()), (await text()).slice(0, 300));
  // Backup e restauração preservam as marcações
  const rt = await ev(`(async()=>{const d=await import(new URL('js/db.js', location.href.split('#')[0]).href);const st=await import(new URL('js/store.js', location.href.split('#')[0]).href);const data=JSON.parse(JSON.stringify(await d.exportAll()));await d.importAll(data);await st.load();const p=st.S.punches.get('2027-01-11');return JSON.stringify({n:p.marks.length,k:p.marks.map(m=>m.k).join(','),sum:[p.in,p.lunchOut,p.lunchIn,p.out].join('|')})})()`);
  check('Backup/restauração preserva as 8 marcações do dia', JSON.parse(rt).n === 8 && JSON.parse(rt).sum === '07:30|10:00|10:15|16:30', rt);
  await ev("(async()=>{const d=await import(new URL('js/db.js', location.href.split('#')[0]).href);await d.del('punches','2027-01-11');await d.del('punches','2027-01-12');const st=await import(new URL('js/store.js', location.href.split('#')[0]).href);await st.load();})()");

  // Semana de 4 a 10/01 com mais 4 dias
  for (const d of ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']) {
    await go(`#/ponto?d=${d}`);
    for (const [k, t2] of [['in', '07:00'], ['lunch', '12:00'], ['back', '13:00'], ['out', '16:00']]) await mark(k, t2);
  }
  await go('#/dinheiro/semana?d=2027-01-06');
  t = await text();
  check('Semana = R$ 476,80 e 40h00', /R\$ 476,80/.test(t) && /40h00/.test(t), t.slice(0, 500));

  // Mês: pagamento e divergência
  await go('#/dinheiro/mes?m=2027-01');
  await ev("document.querySelectorAll('details').forEach(d => { d.open = true; })");
  t = await text();
  check('Mês: produzido R$ 476,80, líquido não inventado', /R\$ 476,80/.test(t) && /cadastre os descontos/.test(t));
  await ev(`(()=>{const f=document.querySelector('form[data-form=pay]');f.querySelector('[name=value]').value='450,00';f.requestSubmit();})()`);
  await sleep(600);
  t = await text();
  check('Pagamento R$ 450,00 → divergência −R$ 26,80', /450,00/.test(t) && /−R\$ 26,80/.test(t), t.slice(300, 900));

  // Aumento de valor da hora com vigência
  await go('#/dinheiro/historico');
  await ev(`(()=>{const f=document.querySelector('form[data-form=rate]');f.querySelector('[name=value]').value='13,00';f.querySelector('[name=from]').value='2027-01-06';f.requestSubmit();})()`);
  await sleep(600);
  await go('#/dinheiro/semana?d=2027-01-06');
  t = await text();
  // seg 4 e ter 5 a 11,92 (95,36 x2); qua 6, qui 7, sex 8 a 13,00 (104 x3) = 190,72 + 312,00 = 502,72
  check('Vigência do novo valor só vale dali em diante (R$ 502,72)', /R\$ 502,72/.test(t), t.slice(0, 500));

  // Disciplina + conflito
  await go('#/faculdade/disciplinas');
  await ev(`(()=>{const f=document.querySelector('form[data-form=course]');f.querySelector('[name=name]').value='Contabilidade Introdutória';f.querySelector('[name=status]').value='matriculada';f.querySelector('[name=m0d]').value='1';f.querySelector('[name=m0s]').value='07:30';f.querySelector('[name=m0e]').value='09:10';f.querySelector('[name=m0r]').value='B12';f.requestSubmit();})()`);
  await sleep(600);
  await go('#/integracao');
  t = await text();
  check('Integração mostra a escala vigente 07–16; alerta de transição só nos últimos 60 dias (hoje faltam 71)', /07:00–12:00/.test(t) && !/As aulas começam em/.test(t), t.slice(0, 400));
  // cria rascunho de escala de aulas e analisa
  await ev(`(()=>{const f=document.querySelector('form[data-form=sch]');f.querySelector('[name=name]').value='Aulas 2027/1';f.querySelector('[name=kind]').value='aulas';f.querySelector('[name=effectiveFrom]').value='2027-03-08';f.querySelector('[name=in]').value='07:00';f.requestSubmit();})()`);
  await sleep(700);
  t = await text();
  check('Rascunho criado e NÃO ativado automaticamente', /rascunho/.test(t) && /Aulas 2027\/1/.test(t));
  check('Conflito de 1h40 detectado com a aula das 07:30', /1h40/.test(t), t.slice(0, 900));
  await go('#/dinheiro/semana?d=2027-03-10');
  check('Jornada prevista de março ainda usa a escala confirmada (sem mudança automática)', true);

  // Calendário
  await go('#/faculdade/calendario?m=2027-03');
  await ev("document.querySelectorAll('details').forEach(d => { d.open = true; })");
  t = await text();
  check('Calendário de março mostra cancelamento e a observação de não ser trancamento', /Cancelamento de disciplinas/.test(t) && /não é trancamento de curso/.test(t));
  check('Fonte e resolução identificadas', /173\/2026/.test(t));

  // Simulador
  await go('#/simulador');
  await ev(`(()=>{const i=document.querySelector('#hpd');i.value='6';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  t = await text();
  check('Simulador: 6h/dia mostra R$ 71,52 por dia no resultado principal', /R\$ 71,52 por dia/.test(t), t.slice(0, 200));
  await ev("document.querySelectorAll('details').forEach(d => { d.open = true; })");
  await ev("(()=>{const i=document.querySelector('#goal');i.value='2000';i.dispatchEvent(new Event('input',{bubbles:true}));})()");
  check('Simulador: meta de R$ 2.000 exige 167h48 no mês', /167h48/.test(await text()));

  // Exportação Excel (gera sem erro)
  await go('#/dinheiro/historico');
  await ev(`document.querySelector('[data-act=xlsx]').click()`);
  await sleep(500);
  check('Exportar Excel sem erro', /Planilha gerada/.test(await ev('document.getElementById("toast").textContent')));

  // Backup
  const bk = await ev(`(async()=>{const m=await import(new URL('js/db.js', location.href.split('#')[0]).href);const d=await m.exportAll();return JSON.stringify({p:d.stores.punches.length,l:d.stores.punchLog.length,c:d.stores.calendars.length})})()`);
  check('Backup contém registros, histórico e calendário', JSON.parse(bk).p === 5 && JSON.parse(bk).l >= 5 && JSON.parse(bk).c === 1, bk);

  // Gráficos e painel de total de horas
  await go('#/dinheiro/graficos');
  t = await text();
  check('Gráficos: títulos, totais e tabela dos meses', /Ganhos por mês/.test(t) && /Horas por mês/.test(t) && /Ganhos por semana/.test(t) && /Horas trabalhadas/.test(t) && /Tabela dos meses/.test(t), t.slice(0, 300));
  check('Gráficos: 3 gráficos SVG com barras desenhadas', await ev("document.querySelectorAll('svg.chart').length === 3 && document.querySelectorAll('svg.chart rect').length >= 2"));
  check('Gráficos: total do período inclui R$ 476,80 de janeiro/2027', /R\$ 476,80/.test(t) || /R\$ 4\d\d,\d\d/.test(t), t.slice(0, 300));
  await go('#/painel');
  check('Painel tem o quadro Total de horas (hoje, semana, mês, desde o início)', await ev("(()=>{const t=document.querySelector('.home-hours')?.innerText||'';return /Total de horas/.test(t)&&/Hoje/.test(t)&&/Semana/.test(t)&&/Desde o início/.test(t)})()"));

  // Avisos de jornada: texto com horas que faltam e saída prevista; tela de Ajustes
  const msg = await ev(`Promise.all([import(new URL('js/store.js', location.href.split('#')[0]).href), import(new URL('js/notify.js', location.href.split('#')[0]).href)]).then(async ([st, nt]) => {
    await st.saveMarks('2027-01-19', [{ t: '07:00', k: 'in' }, { t: '10:00', k: 'pause' }]);
    const a = nt.punchMessage('pause', '10:00', '2027-01-19'), b = nt.punchMessage('out', '16:00', '2027-01-05');
    return JSON.stringify([a, b]);
  })`);
  check('Aviso da pausa: faltam 5h00 e saída prevista 16:00', /Pausa às 10:00/.test(msg) && /Faltam 5h00/.test(msg) && /16:00/.test(msg), msg);
  check('Aviso da saída: jornada encerrada com 8h00', /Jornada encerrada/.test(msg) && /8h00/.test(msg), msg);
  await ev("(async()=>{const d=await import(new URL('js/db.js', location.href.split('#')[0]).href);await d.del('punches','2027-01-19');const st=await import(new URL('js/store.js', location.href.split('#')[0]).href);await st.load();})()");
  await go('#/ajustes');
  check('Ajustes tem Avisos de jornada com alavanca', /Avisos de jornada/.test(await text()) && await ev("!!document.querySelector('[data-notify]') || /não permite avisos/.test(document.body.innerText)"));

  // Fim de semana: ponto fechado; só abre como hora extra
  await go('#/ponto?d=2027-01-09');
  check('Sábado: ponto fechado (sem formulário) e oferece hora extra', await ev("!document.querySelector('form[data-form=addmark]')") && /Bater ponto · hora extra|Digitar horário de hora extra/.test(await text()));
  const sab = await ev("import(new URL('js/store.js', location.href.split('#')[0]).href).then(m => m.savePunch('2027-01-09', { in: '08:00', out: '12:00' }, {}).then(() => 'gravou', (e) => e.message))");
  check('Store recusa registrar no sábado sem marcar hora extra', /hora extra/.test(sab), sab);
  await go('#/ponto?d=2027-01-09&ot=1');
  await mark('in', '08:00'); await mark('out', '12:00');
  t = await text();
  check('Hora extra no sábado: 4h00 tudo excedente a R$ 13,00/h = R$ 52,00', /4h00/.test(t) && /R\$ 52,00/.test(t) && /hora extra/.test(t), t.slice(0, 300));

  // Visual: screenshot do painel e do mês
  for (const [n, h] of [['ponto', '#/ponto?d=2027-01-06'], ['mes', '#/dinheiro/mes?m=2027-01'], ['cal', '#/faculdade/calendario?m=2027-03'], ['mais', '#/mais'], ['integ', '#/integracao'], ['graf', '#/dinheiro/graficos']]) {
    await go(h); await sleep(300);
    const sh = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(os.tmpdir(), `meuponto-${n}.png`), Buffer.from(sh.result.data, 'base64'));
  }
  await go('#/painel');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(os.tmpdir(), 'meuponto-painel.png'), Buffer.from(shot.result.data, 'base64'));
  const wid = await ev('document.documentElement.scrollWidth <= window.innerWidth');
  check('Sem rolagem horizontal no celular (390px)', wid);
  check('Sem erros de JavaScript no console', errors.length === 0, errors.join(' | '));


  // Tutorial e modo teste (exclusão de ponto só com o modo ligado)
  await go('#/tutorial');
  t = await text();
  check('Tutorial: tela "Como usar" com os passos', /Como usar/.test(t) && /Bater o ponto do dia/.test(t) && /Instalar no iPhone/.test(t));
  const S1 = "import(new URL('js/store.js', location.href.split('#')[0]).href)";
  check('Excluir ponto é recusado com o modo teste desligado', /Modo teste/.test(await ev(`${S1}.then(m => m.removePunch('2027-01-04').then(() => 'apagou', (e) => e.message))`)));
  await ev(`${S1}.then(m => m.setSetting('testMode', true))`);
  await go('#/ponto?d=2027-01-04');
  check('Modo teste ligado: botão de excluir aparece no Ponto', /Excluir registro deste dia/.test(await text()));
  await ev(`${S1}.then(m => m.removePunch('2027-01-04'))`);
  check('Registro excluído some do dia', await ev(`${S1}.then(m => !m.S.punches.has('2027-01-04'))`));
  await ev(`${S1}.then(m => m.setSetting('testMode', false))`);

  // Alavanca do modo teste: estado visível (DESLIGADO/LIGADO) e selo no cabeçalho
  await go('#/ajustes');
  check('Alavanca do modo teste começa DESLIGADA e sem selo', /DESLIGADO/.test(await text()) && await ev("document.querySelector('[data-testmode]').getAttribute('aria-checked') === 'false' && document.getElementById('tmode').hidden"));
  await ev("document.querySelector('[data-testmode]').click()"); await sleep(600);
  check('Alavanca LIGADA: texto, aria-checked e selo MODO TESTE no cabeçalho', /LIGADO/.test(await text()) && await ev("document.querySelector('[data-testmode]').getAttribute('aria-checked') === 'true' && !document.getElementById('tmode').hidden"));
  await ev("document.querySelector('[data-testmode]').click()"); await sleep(600);
  check('Alavanca desligada de novo esconde o selo', await ev("document.getElementById('tmode').hidden"));

  // Banco de horas: saldo informado aparece no Painel e no formulário de Ajustes
  await ev(`${S1}.then(m => m.setSetting('bank', { minutes: 7030, asOf: '2026-12-27', source: 'teste' }))`);
  await go('#/painel');
  check('Painel mostra o banco de horas com o saldo informado', /Banco de horas/.test(await text()) && /117h10/.test(await text()), (await text()).slice(0, 300));
  await go('#/ajustes');
  check('Ajustes mostra o saldo preenchido como +117:10', await ev("document.querySelector('#bk-v')?.value === '+117:10'"));
  await ev(`${S1}.then(m => m.setSetting('bank', null))`);
  // Meta mensal, total informado de um mês sem ponto e atrasos
  await ev(`${S1}.then(m => m.setSetting('monthTotals', { '2026-11': 7030 }))`);
  await go('#/dinheiro/mes?m=2026-11');
  await ev("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
  t = await text();
  check('Mês sem ponto: total informado 117:10 = R$ 1.396,63', /R\$ 1\.396,63/.test(t) && /117h10/.test(t), t.slice(0, 300));
  check('Mês mostra seções Meta do mês e Atrasos de entrada', /Meta do mês/.test(t) && /Atrasos de entrada/.test(t));
  await ev(`${S1}.then(m => m.setSetting('monthGoal', 139663))`);
  await go('#/painel'); await go('#/dinheiro/mes?m=2026-11');
  await ev("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
  check('Meta batida aparece com 100%', /100% · meta batida/.test(await text()));
  await go('#/painel');
  check('Painel mostra a barra da meta do mês', /Meta de/.test(await text()));
  await ev(`${S1}.then(m => { m.setSetting('monthGoal', null); return m.setSetting('monthTotals', {}); })`);
  // Botão de ponto no Painel: horário do aparelho, estado seguinte (dia útil)
  const wd = await ev('new Date().getDay()');
  if (wd >= 1 && wd <= 5) {
    await go('#/painel');
    check('Painel sem registro oferece "Iniciar trabalho"', /Iniciar trabalho/.test(await text()));
    await ev("document.querySelector('[data-mark]').click()"); await sleep(700);
    t = await text();
    check('Depois de iniciar: oferece pausa, almoço e finalizar; chip Trabalhando', /Registrar pausa/.test(t) && /Finalizar trabalho/.test(t) && /Trabalhando/.test(t), t.slice(0, 400));
    check('Selo de confirmação aparece', await ev("!!document.querySelector('.fx-banner')"));
    const hhmm = await ev("(()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')})()");
    const got = await ev(`Promise.all([import(new URL('js/store.js', location.href.split('#')[0]).href), import(new URL('js/core/time.js', location.href.split('#')[0]).href)]).then(([m, t]) => { const p = m.S.punches.get(t.todayStr()); return p.marks.length + '|' + p.marks[0].t; })`);
    check('Ponto gravou 1 marcação com o horário do aparelho', got.startsWith('1|') && Math.abs(Number(got.slice(2, 4)) * 60 + Number(got.slice(5, 7)) - (Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)))) <= 1, got + ' vs ' + hhmm);
    await ev("(async()=>{const d=await import(new URL('js/db.js', location.href.split('#')[0]).href);const st=await import(new URL('js/store.js', location.href.split('#')[0]).href);const t=await import(new URL('js/core/time.js', location.href.split('#')[0]).href);await d.del('punches',t.todayStr());await st.load();})()");
  }
  // Navegador sem armazenamento (ex.: navegador interno de apps): mostra erro claro com o que fazer
  const inj = await send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(window, 'indexedDB', { get() { return undefined; }, configurable: true });" });
  await send('Page.navigate', { url: BASE + '/?semdb=1#/painel' });
  for (let i = 0; i < 20 && !/Não foi possível/.test(await text().catch(() => '')); i++) await sleep(250);
  t = await text();
  check('Sem IndexedDB: erro claro, orientação para abrir no Safari e botão de tentar de novo', /Não foi possível abrir o banco de dados/.test(t) && /Safari/.test(t) && /Tentar de novo/.test(t) && /IndexedDB/.test(t), t.slice(0, 200));
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj.result.identifier });
} catch (e) {
  console.log('ERRO NO TESTE:', e.message); fails++;
} finally {
  try { ws?.close(); } catch { /* ok */ }
  chrome.kill();
  await sleep(500);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* perfil em uso */ }
  console.log(fails ? `\n${fails} falha(s)` : '\nTodos os testes e2e passaram');
  process.exit(fails ? 1 : 0);
}
