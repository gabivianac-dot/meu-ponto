import { S, setSetting, load } from '../store.js';
import * as db from '../db.js';
import { esc, toast, on, formData, download } from '../ui.js';
import { todayStr, fmtBR, fmtDur } from '../core/time.js';
import { parseBankInput } from '../core/period.js';
import { notifySupported, notifyOn, enableNotify, disableNotify, testNotify } from '../notify.js';

export async function render(page, { rerender }) {
  const st = S.settings.student || {};
  const ot = S.settings.overtimePct ?? 100;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  const counts = { 'Dias com ponto': S.punches.size, Pagamentos: S.payments.length, Disciplinas: S.courses.length, 'Alterações no histórico': S.punchLog.length };
  page.innerHTML = `<h1>Ajustes</h1>
    <form class="card" data-form="student"><h2>Estudante</h2><div class="form">
      <div class="full"><label>Nome (opcional, fica só neste aparelho)</label><input name="name" maxlength="80" value="${esc(st.name || '')}"></div>
      <div class="full"><label>Universidade</label><input name="university" maxlength="120" value="${esc(st.university || '')}"></div>
      <div><label>Curso</label><input name="course" maxlength="80" value="${esc(st.course || '')}"></div><div><label>Modalidade</label><input name="mode" maxlength="40" value="${esc(st.mode || '')}"></div>
      <div class="full"><button class="primary" type="submit">Salvar</button></div></div></form>
    <form class="card" data-form="bank" style="margin-top:12px"><h2>Banco de horas</h2>
      <p class="small muted">Informe o saldo já fechado pela empresa (ex.: <b>+117:10</b>) e o <b>último dia que ele já cobre</b>. O app soma ao saldo a diferença de todos os dias com ponto registrado <b>depois</b> desse dia. Dias sem ponto (feriado, folga, falta) não entram.</p>
      <div class="form"><div><label for="bk-v">Saldo (horas:minutos)</label><input id="bk-v" name="val" inputmode="text" placeholder="+117:10" value="${S.settings.bank ? esc((S.settings.bank.minutes < 0 ? '-' : '+') + fmtDur(Math.abs(S.settings.bank.minutes)).replace('h', ':')) : ''}"></div>
      <div><label for="bk-d">Saldo fechado até (último dia contado)</label><input id="bk-d" type="date" name="asOf" value="${S.settings.bank?.asOf || todayStr()}"></div>
      <div class="full row"><button class="primary" type="submit">Salvar saldo</button>${S.settings.bank ? '<button type="button" class="danger" data-act="bankclear">Remover</button>' : ''}</div></div></form>
    <form class="card" data-form="ot" style="margin-top:12px"><h2>Horas extras</h2>
      <p class="small muted">Quanto vale cada hora além da jornada prevista, em % da hora normal. Deixe <b>100</b> se não houver adicional previsto no seu contrato. Nada é presumido.</p>
      <label>Valor da hora extra (% da hora normal)</label><input name="pct" type="number" min="100" max="300" step="1" value="${ot}"><button class="primary" type="submit" style="margin-top:8px">Salvar</button></form>
    <div class="card" style="margin-top:12px"><h2>Backup e privacidade</h2>
      <p class="small">Seus dados ficam <b>somente neste aparelho</b> (armazenamento do navegador). Nada é enviado pela internet. Por isso, <b>faça backup</b>: se limpar os dados do Safari/Chrome ou trocar de celular, sem o arquivo de backup eles se perdem.</p>
      <p class="small muted">Armazenamento persistente: ${persisted == null ? 'não informado pelo navegador' : persisted ? 'ativo' : 'não garantido (instale o app na tela de início)'} · ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
      <div class="row"><button class="primary" data-act="backup">Baixar backup (JSON)</button><label class="btn" style="margin:0">Restaurar backup<input type="file" accept=".json,application/json" data-restore hidden></label></div></div>
    <div class="card" style="margin-top:12px"><h2>Avisos de jornada</h2>
      <p class="small muted">Ao bater o ponto, o iPhone mostra um aviso com <b>quantas horas faltam</b> e a <b>saída prevista</b>. Funciona no app instalado na tela de início (iOS 16.4 ou mais novo). <b>O aviso aparece na hora em que você bate o ponto</b>; o iPhone não deixa o app avisar depois, com ele fechado.</p>
      ${notifySupported() ? `<button type="button" class="switch${notifyOn() ? ' on' : ''}" role="switch" aria-checked="${notifyOn() ? 'true' : 'false'}" data-notify><span class="knob"></span><span class="lbl">${notifyOn() ? 'LIGADO' : 'DESLIGADO'}</span></button>${notifyOn() ? ' <button type="button" data-act="notifytest">Testar aviso</button>' : ''}` : '<p class="small neg">Este navegador não permite avisos. Abra o app instalado na tela de início.</p>'}</div>
    <div class="card" style="margin-top:12px"><h2>Modo teste</h2><p class="small muted">Enquanto você só está testando o app: libera o botão <b>“Excluir registro deste dia”</b> na tela do Ponto. Desligue quando for usar de verdade, para os registros ficarem fixos.</p>
      <button type="button" class="switch${S.settings.testMode ? ' on' : ''}" role="switch" aria-checked="${S.settings.testMode ? 'true' : 'false'}" data-testmode><span class="knob"></span><span class="lbl">${S.settings.testMode ? 'LIGADO' : 'DESLIGADO'}</span></button>
      <p class="small ${S.settings.testMode ? 'neg' : 'muted'}" style="margin:8px 0 0">${S.settings.testMode ? '<b>Atenção:</b> o modo teste está ligado. Dá para excluir o registro de um dia inteiro.' : 'Desligado: os registros do dia não podem ser excluídos por inteiro.'}</p></div>
    <div class="card" style="margin-top:12px"><h2>Zona de risco</h2><p class="small muted">Apaga todos os dados deste aparelho. Baixe um backup antes.</p><button class="danger" data-act="wipe">Apagar tudo</button></div>`;

  on(page, 'submit', 'form[data-form=student]', async (el, ev) => { ev.preventDefault(); const f = formData(el); await setSetting('student', { name: f.name.trim(), university: f.university.trim(), course: f.course.trim(), mode: f.mode.trim() }); toast('Salvo'); });
  on(page, 'submit', 'form[data-form=bank]', async (el, ev) => {
    ev.preventDefault();
    const f = formData(el); const minutes = parseBankInput(f.val);
    if (minutes == null) return toast('Use o formato horas:minutos, por exemplo +117:10.', true);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.asOf)) return toast('Informe a data em que viu o saldo.', true);
    await setSetting('bank', { minutes, asOf: f.asOf, source: 'informado pelo usuário' }); toast('Saldo salvo'); rerender();
  });
  on(page, 'click', '[data-act=bankclear]', async () => { await setSetting('bank', null); toast('Saldo removido'); rerender(); });
  on(page, 'submit', 'form[data-form=ot]', async (el, ev) => {
    ev.preventDefault();
    const v = Number(formData(el).pct);
    if (!(v >= 100 && v <= 300)) return toast('Informe um percentual entre 100 e 300.', true);
    await setSetting('overtimePct', v); toast('Salvo');
  });
  on(page, 'click', '[data-notify]', async () => {
    if (notifyOn()) { await disableNotify(); toast('Avisos desligados'); return rerender(); }
    const err = await enableNotify();
    toast(err || 'Avisos ligados', !!err); rerender();
  });
  on(page, 'click', '[data-act=notifytest]', async () => { try { await testNotify(); } catch (e) { toast('Não foi possível mostrar o aviso.', true); } });
  on(page, 'click', '[data-testmode]', async () => { const on = !S.settings.testMode; await setSetting('testMode', on); toast(on ? 'Modo teste LIGADO: dá para excluir o dia inteiro' : 'Modo teste DESLIGADO: registros protegidos'); rerender(); });
  on(page, 'click', '[data-act=backup]', async () => { download(`meu-ponto-backup-${todayStr()}.json`, JSON.stringify(await db.exportAll(), null, 2), 'application/json'); toast('Backup baixado'); });
  on(page, 'change', '[data-restore]', async (el) => {
    const file = el.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!confirm('Restaurar substitui os dados atuais pelos do arquivo. Continuar?')) return;
      await db.importAll(data); await load(); toast('Backup restaurado'); rerender();
    } catch (e) { toast(e.message || 'Arquivo inválido', true); }
  });
  on(page, 'click', '[data-act=wipe]', async () => {
    if (!confirm('Apagar TODOS os dados deste aparelho? Isso não pode ser desfeito.')) return;
    if (!confirm('Tem certeza? Faça backup antes se quiser guardar algo.')) return;
    await db.wipeAll(); location.hash = '#/painel'; location.reload();
  });
}
