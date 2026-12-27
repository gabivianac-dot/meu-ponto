// Calendário acadêmico: dados oficiais UFES, alertas e fase do semestre.
import { daysBetween, fmtBR } from './time.js';

/**
 * Calendário oficial 2027/1 — datas informadas pelo usuário (Resolução CEPE/UFES nº 173/2026).
 * ATENÇÃO: conferir em https://prograd.ufes.br/calendario (verified:false até a conferência).
 * Não acrescente datas que não constem no calendário oficial.
 */
export const UFES_2027_1 = {
  id: 'ufes-2027-1',
  semester: '2027/1',
  year: 2027,
  institution: 'Universidade Federal do Espírito Santo (UFES)',
  resolution: 'Resolução CEPE/UFES nº 173/2026',
  source: 'https://prograd.ufes.br/calendario',
  verified: false,
  events: [
    { id: 'matricula', kind: 'matricula', title: 'Solicitação de matrícula', start: '2027-02-22', end: '2027-02-26' },
    { id: 'processamento', kind: 'processamento', title: 'Processamento das solicitações de matrícula', start: '2027-03-01', end: '2027-03-04' },
    { id: 'resultado', kind: 'resultado', title: 'Resultado provisório da matrícula', start: '2027-03-05', end: '2027-03-05' },
    { id: 'recesso', kind: 'recesso', title: 'Recesso acadêmico', start: '2027-03-01', end: '2027-03-07' },
    { id: 'inicio', kind: 'inicio_aulas', title: 'Início das aulas', start: '2027-03-08', end: '2027-03-08' },
    { id: 'cancelamento', kind: 'cancelamento', title: 'Cancelamento de disciplinas', start: '2027-03-08', end: '2027-03-11' },
    { id: 'ajuste', kind: 'ajuste', title: 'Ajuste de matrícula', start: '2027-03-25', end: '2027-03-29' },
    { id: 'fim', kind: 'fim_semestre', title: 'Término do semestre letivo', start: '2027-07-13', end: '2027-07-13' },
  ],
};

export const KIND_LABEL = {
  matricula: 'Matrícula', processamento: 'Processamento', resultado: 'Resultado', recesso: 'Recesso',
  inicio_aulas: 'Início das aulas', cancelamento: 'Cancelamento de disciplina', ajuste: 'Ajuste de matrícula',
  fim_semestre: 'Fim do semestre', outro: 'Outro',
};
export const KIND_NOTE = {
  cancelamento: 'Cancelamento de disciplina(s) — não é trancamento de curso.',
};
// Eventos que geram alerta (período de matrícula, resultado, cancelamento, ajuste, início e fim).
const ALERT_KINDS = new Set(['matricula', 'resultado', 'cancelamento', 'ajuste', 'inicio_aulas', 'fim_semestre']);

/** Todos os eventos de todos os calendários, com origem. */
export function allEvents(calendars) {
  return calendars.flatMap((c) =>
    (c.events || []).map((e) => ({ ...e, calendarId: c.id, semester: c.semester, resolution: c.resolution, source: c.source, official: e.official !== false })),
  );
}

/**
 * Alertas por proximidade. windowDays: antecedência máxima para exibir.
 * level: 'now' (em andamento), 'soon' (<=7 dias), 'info'.
 */
export function alertsFor(events, today, windowDays = 90) {
  const out = [];
  for (const e of events) {
    if (!ALERT_KINDS.has(e.kind)) continue;
    const end = e.end || e.start;
    if (today > end) continue;
    const until = daysBetween(today, e.start);
    if (today >= e.start) {
      const left = daysBetween(today, end);
      out.push({ ...e, level: 'now', until: 0, text: `${e.title}: em andamento${left > 0 ? `, termina em ${left} dia(s) (${fmtBR(end)})` : ' — último dia hoje'}` });
    } else if (until <= windowDays) {
      out.push({ ...e, level: until <= 7 ? 'soon' : 'info', until, text: `${e.title}: ${until === 1 ? 'amanhã' : `em ${until} dias`} (${fmtBR(e.start)}${end !== e.start ? ` a ${fmtBR(end)}` : ''})` });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Próximo evento (ou em andamento) de cada tipo pedido, para responder "quando…?". */
export function nextOfKind(events, kind, today) {
  return events.filter((e) => e.kind === kind && (e.end || e.start) >= today).sort((a, b) => a.start.localeCompare(b.start))[0] || null;
}

/**
 * Fase acadêmica na data: 'aulas' entre início das aulas e fim do semestre; senão 'recesso' (sem aulas).
 * 'desconhecida' se não houver calendário com esses marcos.
 */
export function phaseAt(events, today) {
  const starts = events.filter((e) => e.kind === 'inicio_aulas').map((e) => e.start).sort();
  const ends = events.filter((e) => e.kind === 'fim_semestre').map((e) => e.start).sort();
  if (!starts.length || !ends.length) return 'desconhecida';
  for (const s of starts) {
    const e = ends.find((x) => x >= s);
    if (e && today >= s && today <= e) return 'aulas';
  }
  return 'recesso';
}

/** Valida e normaliza um calendário importado (JSON). Lança Error com mensagem clara. */
export function validateCalendar(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('JSON inválido.');
  const { semester, year, resolution, source, events } = obj;
  if (!semester || !year) throw new Error('Informe "semester" (ex.: "2027/2") e "year".');
  if (!resolution || !source) throw new Error('Datas oficiais exigem "resolution" e "source" (identificação da fonte).');
  if (!Array.isArray(events) || !events.length) throw new Error('Informe a lista "events".');
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  const evs = events.map((e, i) => {
    if (!e.title || !ok.test(e.start || '')) throw new Error(`Evento ${i + 1}: "title" e "start" (AAAA-MM-DD) são obrigatórios.`);
    if (e.end && (!ok.test(e.end) || e.end < e.start)) throw new Error(`Evento ${i + 1}: "end" inválido.`);
    return { id: e.id || `${e.kind || 'outro'}-${i}`, kind: KIND_LABEL[e.kind] ? e.kind : 'outro', title: String(e.title), start: e.start, end: e.end || e.start };
  });
  return {
    id: obj.id || `cal-${String(semester).replace('/', '-')}`,
    semester: String(semester), year: Number(year), institution: obj.institution || 'UFES',
    resolution: String(resolution), source: String(source), verified: !!obj.verified, events: evs,
  };
}
