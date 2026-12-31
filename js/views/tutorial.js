import { fold } from '../ui.js';

export async function render(page) {
  page.innerHTML = `<h1>Como usar</h1>
    <p class="sub">Passo a passo rápido. Toque em cada item para abrir.</p>
    ${fold('1. Bater o ponto do dia', `<ol><li>No <b>Painel</b>, toque em <b>Iniciar trabalho</b>. O app guarda a hora do seu celular na hora.</li>
      <li>Depois aparecem os botões da situação: <b>Registrar pausa</b>, <b>Saída para almoço</b> e <b>Finalizar trabalho</b>. Em pausa, aparece <b>Retornar ao trabalho</b>. Pode pausar quantas vezes precisar e até começar de novo depois de finalizar.</li>
      <li>Esqueceu de bater? Em <b>Ponto</b>, use <b>Adicionar registro</b>, escolha o tipo e o horário que realmente aconteceu.</li>
      <li>Errou? Em <b>Ponto → Registros do dia</b>, toque em <b>editar</b> ou <b>excluir</b> (pede confirmação). Tudo fica no histórico de alterações.</li></ol>`, '', true)}
    ${fold('2. Cronômetro', `<p>Enquanto você está trabalhando, o Painel mostra o ganho de hoje subindo e uma bolinha verde no canto de cima, em todas as telas. Nas pausas ele para e volta no retorno.</p>
      <p class="small muted">O iPhone congela o app com a tela bloqueada, mas ao voltar o tempo aparece certo, porque é calculado pelos horários registrados.</p>`)}
    ${fold('3. Sábado, domingo e hora extra', `<p>Nos dias sem expediente o ponto fica <b>fechado</b>. Se você trabalhou, toque em <b>“Bater ponto · hora extra”</b> no Painel. Todas as horas desse dia contam como extra, pelo percentual definido em <b>Mais → Ajustes</b> (100% se não houver adicional).</p>`)}
    ${fold('4. Ver quanto ganhei', `<p>Em <b>Dinheiro</b> você escolhe Dia, Semana, Mês ou Histórico.</p>
      <ul><li><b>Produzido</b> = valor das horas registradas. Não é pagamento.</li><li>No Mês: registre o pagamento recebido para comparar com o que deveria receber.</li><li>Adicionais, descontos e o cálculo ficam nas seções recolhidas: toque para abrir.</li></ul>`)}
    ${fold('5. Valor da hora', `<p>Em <b>Dinheiro → Histórico → Valor da hora</b> você muda o valor e informa a partir de que data ele vale. Os dias antigos continuam com o valor antigo.</p>`)}
    ${fold('6. Faculdade', `<p>Em <b>Faculdade</b> ficam o calendário da UFES, a grade de horários, disciplinas, provas e atividades complementares. Cadastre suas disciplinas e horários para o app avisar de conflitos com o trabalho.</p>
      <p class="small muted">As datas do calendário 2027/1 estão marcadas “a conferir”: confirme no site oficial da UFES.</p>`)}
    ${fold('7. Trabalho × Aulas', `<p>Em <b>Mais → Trabalho × Aulas</b> você cria uma nova escala (ela nasce como <b>rascunho</b>) e só passa a valer quando você toca em <b>Confirmar e ativar</b>. O app nunca muda sua jornada sozinho.</p>`)}
    ${fold('8. Simulador', `<p>Em <b>Mais → Simulador</b>: informe as horas por dia e veja quanto rende no mês. Dá para simular meta e aumento do valor da hora. Nada disso é gravado.</p>`)}
    ${fold('9. Backup e privacidade', `<p>Seus dados ficam <b>só neste aparelho</b>. Em <b>Mais → Ajustes</b>, toque em <b>Baixar backup</b> de vez em quando. Se limpar os dados do navegador ou trocar de celular, só o arquivo de backup recupera tudo.</p>`)}
    ${fold('10. Estou só testando', `<p>Em <b>Mais → Ajustes → Modo teste</b> há uma alavanca: <b>vermelha e LIGADO</b> libera o botão <b>“Excluir registro deste dia”</b> no Ponto, e aparece o selo <b>MODO TESTE</b> no topo de todas as telas. Cinza e DESLIGADO protege o dia inteiro. Desligue quando for usar de verdade.</p>`)}
    ${fold('11. Instalar no iPhone', `<ol><li>Abra o link no <b>Safari</b> (não por dentro do WhatsApp ou Instagram).</li><li>Toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.</li><li>Abra pelo ícone novo. Fica como um app, em tela cheia.</li></ol>`)}`;
}
