// Avisos locais (sem servidor): no iPhone só funcionam no app instalado na tela de início (iOS 16.4+) e
// só no momento em que você bate o ponto. O iPhone não permite agendar aviso para depois com o app fechado.
import { S, setSetting } from './store.js';
import { scheduleFor, predictedExit, expectedMinutes, workedFromPunch } from './core/day.js';
import { minToHHMM, fmtDur, nowMin } from './core/time.js';

export const notifySupported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
export const notifyOn = () => !!S.settings.notify && notifySupported() && Notification.permission === 'granted';

/** Chamar a partir de um toque (o iOS exige). Devolve texto de erro ou '' se ligou. */
export async function enableNotify() {
  if (!notifySupported()) return 'Este navegador não permite avisos. No iPhone, abra o app instalado na tela de início (iOS 16.4 ou mais novo).';
  const p = await Notification.requestPermission();
  if (p !== 'granted') return 'Permissão negada. Para liberar: Ajustes do iPhone → Notificações → Meu Ponto.';
  await setSetting('notify', true);
  return '';
}
export const disableNotify = () => setSetting('notify', false);

async function show(title, body) {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification(title, { body, tag: 'meu-ponto', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
}

/** Texto do aviso depois de uma marcação: quanto falta e a saída prevista. */
export function punchMessage(kind, time, date) {
  const punch = S.punches.get(date), sch = scheduleFor(S.schedules, date);
  const expected = expectedMinutes(sch, date);
  const w = workedFromPunch(punch, nowMin());
  const left = Math.max(0, expected - w.worked);
  const exit = predictedExit(punch, sch, date);
  if (kind === 'out') return ['Jornada encerrada', `Saída às ${time} · ${fmtDur(w.worked)} trabalhadas${expected ? ` de ${fmtDur(expected)}` : ''}.`];
  if (!expected) return ['Registro feito', `${time} · hoje não há jornada prevista na escala.`];
  const lead = { in: 'Entrada', pause: 'Pausa', lunch: 'Almoço', back: 'Retorno' }[kind] || 'Registro';
  return [`${lead} às ${time}`, left > 0 ? `Faltam ${fmtDur(left)} para a jornada${exit != null ? ` · saída prevista ${minToHHMM(exit)}` : ''}.` : 'Jornada prevista cumprida.'];
}

export async function notifyPunch(kind, time, date) {
  if (!notifyOn()) return;
  const [t, b] = punchMessage(kind, time, date);
  try { await show(t, b); } catch { /* aviso é opcional */ }
}
export const testNotify = () => show('Meu Ponto', 'Aviso de teste: está funcionando.');
