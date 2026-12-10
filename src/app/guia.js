// Aba "Passo a passo": roteiro do zero até comandar o motor pelos bornes, no mesmo formato
// do passo a passo da bancada de nível (seções A, B, C…, passos numerados e progresso salvo no navegador).
const CHAVE = 'inversorweb-guia';

const SECOES = [
  { id: 'A', titulo: 'Conhecer a bancada', passos: [
    { t: 'Explorar a Bancada 3D', html: `<ol>
      <li>Na aba <b>Bancada 3D</b>, arraste com o mouse para girar e use a roda para aproximar.</li>
      <li>No menu da esquerda, em <b>Vistas</b>, visite <b>Motor</b>, <b>Correias e polias</b>, <b>Triturador</b> e <b>Esteira</b>.</li>
      <li>No alto da cena ficam os mostradores de <b>Frequência</b>, <b>Motor</b> (rpm) e <b>Carga</b>.</li>
      <li>À direita, o <b>Painel do processo</b> mostra a <b>referência</b> ao lado do valor <b>atual</b>, como na bancada de nível.</li></ol>`, ir: [['oper', 'Ir à Bancada 3D']] },
    { t: 'Conhecer a IHM do CFW500', html: `<ol>
      <li>Embaixo, na gaveta <b>IHM · CFW500</b>, está o teclado do inversor.</li>
      <li>Teclas: <b>I</b> liga, <b>O</b> para, <b>⟳</b> inverte o sentido, <b>JOG</b> (segure), <b>LOC/REM</b>, <b>MENU/ENTER</b>, <b>BACK/ESC</b> e <b>▲ ▼</b>.</li>
      <li>Clique no display para aproximar a IHM: abre a ajuda de parametrização ao lado.</li></ol>
      <div class="gdica"><b>Dica:</b> com a IHM aproximada, use o teclado do computador: Enter = MENU, Backspace = BACK, setas ▲▼ e Esc fecha.</div>`, ir: [['ihm', 'Aproximar a IHM']] },
  ] },
  { id: 'B', titulo: 'Ligar a potência', passos: [
    { t: 'Rede e motor nos bornes de potência', html: `<ol>
      <li>Abra a aba <b>Ligações</b> e escolha <b>Potência</b>.</li>
      <li>Com o disjuntor <b>−Q1 desligado</b>, ligue a rede em <code>R</code>, <code>S</code>, <code>T</code> e <code>PE</code>.</li>
      <li>Ligue <code>U</code>, <code>V</code>, <code>W</code> e <code>PE</code> ao motor.</li>
      <li>Clique em <b>Verificar</b> e depois ligue <b>−Q1</b>.</li></ol>
      <div class="gdica"><b>Experimente:</b> troque duas fases na saída (U, V, W) e veja o motor girar ao contrário.</div>`, ir: [['lig', 'Abrir Ligações']] },
  ] },
  { id: 'C', titulo: 'Primeira partida pelo teclado', passos: [
    { t: 'Ligar e parar em LOCAL', html: `<ol>
      <li>No padrão de fábrica o inversor parte em <b>LOCAL</b> (P0220 = 2, tecla LOC/REM em LOCAL).</li>
      <li>Clique em <b>Ligar</b> no Painel do processo (ou na tecla <b>I</b> da IHM).</li>
      <li>Abra os <b>Gráficos</b>: a frequência sobe pela rampa de aceleração de <code>P0100</code> = 10 s.</li>
      <li>Clique em <b>Parar</b> (ou <b>O</b>): o motor desacelera pela rampa de <code>P0101</code>.</li></ol>`, ir: [['oper', 'Ir à Bancada 3D']] },
    { t: 'Mudar a referência de frequência', html: `<ol>
      <li>Com o motor girando, digite a referência na caixa <b>Frequência</b> do painel ou use o controle deslizante.</li>
      <li>Na IHM, em monitoração, as teclas <b>▲ ▼</b> também mudam a referência.</li>
      <li>Observe a rotação e a corrente: a rotação acompanha a frequência (motor de 4 polos).</li></ol>` },
  ] },
  { id: 'D', titulo: 'Parametrizar pela IHM', passos: [
    { t: 'Mudar a rampa de aceleração (P0100)', html: `<ol>
      <li>Aproxime a IHM (menu <b>Vistas → IHM</b>).</li>
      <li><b>MENU</b> entra nos grupos; com <b>▲ ▼</b> escolha <b>BASIC</b> e entre com <b>MENU</b>.</li>
      <li>Vá até <code>P0100</code>, entre com <b>MENU</b>, ajuste para <b>5,0 s</b> e salve com <b>MENU</b>.</li>
      <li>Ligue o motor e compare a rampa nos gráficos.</li></ol>
      <div class="gdica"><b>Atalho:</b> na ajuda ao lado da IHM aproximada, digite o número do parâmetro (ex.: 100) e clique em <b>Ir</b>.</div>`, ir: [['ihm', 'Aproximar a IHM']] },
    { t: 'Limites de velocidade (P0133 e P0134)', html: `<ol>
      <li>Ajuste <code>P0133</code> (velocidade mínima) e <code>P0134</code> (velocidade máxima).</li>
      <li>Tente pedir uma referência fora da faixa: o inversor limita.</li>
      <li>Na aba <b>Parâmetros</b>, busque o número e abra a ficha para ver faixa e padrão.</li></ol>`, ir: [['par', 'Abrir Parâmetros']] },
  ] },
  { id: 'E', titulo: 'Comandar pelos bornes', passos: [
    { t: 'Partida a dois fios', html: `<ol>
      <li>Em <b>Ligações → Comando (I/O)</b>, escolha a aplicação <b>Partida a dois fios</b>.</li>
      <li>Confira <code>P0263 = 1</code>, <code>P0264 = 8</code> e <code>P0265 = 20</code> (padrão de fábrica).</li>
      <li>Passe para <b>REMOTO</b> com a tecla <b>LOC/REM</b>. Em remoto valem <code>P0222 = 1</code> (referência pela AI1), <code>P0226 = 4</code> e <code>P0227 = 1</code>.</li>
      <li>Clique em <b>Verificar</b>, feche <b>−S1</b> e ajuste o potenciômetro <b>−R1</b>.</li></ol>
      <div class="gdica"><b>Travou?</b> Use <b>Mostrar gabarito</b> para ver a montagem certa e compare com a sua.</div>`, ir: [['lig', 'Abrir Ligações']] },
    { t: 'Outras aplicações', html: `<ul>
      <li><b>Partida a três fios:</b> <code>P0263 = 6</code> (Start) e <code>P0264 = 7</code> (Stop), botões NA e NF.</li>
      <li><b>Avanço / Retorno:</b> <code>P0263 = 4</code> e <code>P0264 = 5</code>.</li>
      <li><b>Multispeed:</b> <code>P0222 = 8</code> e <code>P0264</code>, <code>P0265</code>, <code>P0266 = 13</code>; velocidades em P0124 a P0131.</li></ul>`, ir: [['lig', 'Abrir Ligações']] },
  ] },
  { id: 'F', titulo: 'Carga e proteções', passos: [
    { t: 'Variar a carga do triturador', html: `<ol>
      <li>No painel, mude a <b>Carga</b> (0 a 150 %) e solte <b>Pedras grandes</b> na esteira.</li>
      <li>Acompanhe a corrente: acima da nominal (8,8 A) a proteção de sobrecarga Ixt (<code>P0037</code>) começa a contar.</li>
      <li>O estado e os alarmes aparecem no cabeçalho, ao lado de <b>Inversor:</b>.</li></ol>` },
    { t: 'Simular travamento e comparar os modos', html: `<ol>
      <li>No menu <b>Ações</b>, clique em <b>Simular travamento</b>: o motor é freado e a corrente sobe até o limite de <code>P0135</code>.</li>
      <li>Se o inversor entrar em falha, libere o travamento e use <b>Reset</b>.</li>
      <li>Com o motor parado, troque o <b>Modo de controle</b> para <b>VVW vetorial</b> e repita: compare a rotação sob carga.</li></ol>`, ir: [['oper', 'Ir à Bancada 3D']] },
  ] },
];

export function montarGuia(el, { ir }) {
  let feitos = {};
  try { feitos = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { feitos = {}; }
  const total = SECOES.reduce((n, s) => n + s.passos.length, 0);
  let k = 0;
  el.innerHTML = `
    <div class="gtop"><div><div class="kicker">Do zero até o motor comandado pelos bornes</div><h1>Passo a passo: operar o inversor CFW500</h1><p class="lead" style="margin:0">Siga na ordem. Marque cada passo concluído: o progresso fica salvo neste navegador.</p></div>
      <div class="gprog"><span id="gCont"></span><i><u id="gBarra"></u></i></div></div>
    <div class="gneed"><b>Você vai precisar de:</b><ul><li>Chrome ou Edge, em computador (o simulador funciona sem internet).</li><li>O manual de programação do CFW500 ajuda, mas a ficha de cada parâmetro já está na aba Parâmetros.</li><li>Cerca de 40 minutos.</li></ul></div>
    <div class="gchips">${SECOES.map((s) => `<a href="#passo-a-passo" data-sec="${s.id}">${s.id} · ${s.titulo}</a>`).join('')}</div>
    ${SECOES.map((s) => `<div class="gsec" id="gsec-${s.id}"><span class="lt">${s.id}</span><h2>${s.titulo}</h2></div>` + s.passos.map((p) => {
      const n = ++k, id = s.id + n;
      return `<div class="gstep${feitos[id] ? ' ok' : ''}" data-id="${id}"><h3><span class="num">${n}</span>${p.t}</h3>${p.html}
        <div class="gacts">${(p.ir || []).map(([v, txt]) => `<button class="btn${v === 'ihm' || v === 'lig' ? ' pri' : ''}" data-ir="${v}">${txt} ↗</button>`).join('')}
        <label class="gfeito"><input type="checkbox" ${feitos[id] ? 'checked' : ''}> Concluí este passo</label></div></div>`;
    }).join('')).join('')}`;
  const conta = () => {
    const n = Object.values(feitos).filter(Boolean).length;
    el.querySelector('#gCont').textContent = `${n} de ${total} passos concluídos`;
    el.querySelector('#gBarra').style.width = (n / total * 100) + '%';
  };
  el.addEventListener('change', (e) => {
    const st = e.target.closest('.gstep'); if (!st) return;
    feitos[st.dataset.id] = e.target.checked; st.classList.toggle('ok', e.target.checked);
    try { localStorage.setItem(CHAVE, JSON.stringify(feitos)); } catch (er) { /* sem armazenamento */ }
    conta();
  });
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-sec]');
    if (a) { e.preventDefault(); el.querySelector('#gsec-' + a.dataset.sec).scrollIntoView({ behavior: 'smooth' }); return; }
    const b = e.target.closest('[data-ir]'); if (!b) return;
    if (b.dataset.ir === 'ihm') { ir('oper'); setTimeout(() => document.querySelector('[data-view="ihm"]').click(), 60); } else ir(b.dataset.ir);
  });
  conta();
}
