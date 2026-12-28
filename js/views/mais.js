import { icon } from '../icons.js';

const ITEMS = [
  ['tutorial', 'bell', 'Como usar', 'Tutorial passo a passo'],
  ['integracao', 'briefcase', 'Trabalho × Aulas', 'Escalas, conflitos e disponibilidade'],
  ['simulador', 'calc', 'Simulador', 'Quanto ganho trabalhando X horas'],
  ['ajustes', 'sliders', 'Ajustes e backup', 'Valor da hora extra, backup e privacidade'],
];

export async function render(page) {
  page.innerHTML = `<h1>Mais</h1>
    <div class="card flush menu">${ITEMS.map(([k, ic, t, d]) => `<a href="#/${k}"><span class="bubble">${icon(ic, 22)}</span><span class="tx"><b>${t}</b><span>${d}</span></span>${icon('chevron', 20).replace('class="ic"', 'class="ic chev"')}</a>`).join('')}</div>
    <p class="note">Seus dados ficam somente neste aparelho. Faça backup em Ajustes de vez em quando.</p>`;
}
