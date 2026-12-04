/* Exemplos prontos (Arquivo > Exemplos).
 *
 * Cada exemplo é montado aqui, na hora de abrir, a partir de uma descrição curta:
 *   comps: { nome: [tipo, props, [porta, x, y], rot, des] }  — o componente é posicionado para que a conexão
 *          "porta" caia no ponto (x, y) da folha (mm). Assim os desenhos ficam alinhados sem contas à mão.
 *   linhas: ['nome.PORTA', 'nome.PORTA', tipo?]
 * Título e explicação vêm do idioma: exemplo.<id>.titulo / exemplo.<id>.texto.
 */
(function () {
  'use strict';
  const FW = window.FW;

  const lista = [];
  const ex = (id, edicao, comps, linhas) => lista.push({ id, edicao, comps, linhas });

  const V43 = { vias: '4', posicoes: '3', centro: 'fechado', esq: 'alavanca', molaEsq: true, dir: 'alavanca', molaDir: true };
  const V42 = { vias: '4', posicoes: '2', esq: 'alavanca', molaEsq: false, dir: 'nenhum', molaDir: true };
  const V32 = { vias: '3', posicoes: '2', normal: 'NF', esq: 'alavanca', molaEsq: false, dir: 'nenhum', molaDir: true };

  /* ---------------- hidráulica ---------------- */

  ex('simplesAcao', 'H', {
    c: ['cilindroSA', {}, ['A', 132.5, 62.5], 0, '1A1'],
    v: ['valvula', V32, ['P', 132.5, 112.5], 0, '1V1'],
    u: ['unidade', {}, ['P', 132.5, 145], 0, '0Z1'],
  }, [['c.A', 'v.A'], ['u.P', 'v.P'], ['v.T', 'u.T']]);

  ex('duplaAcao', 'H', {
    c: ['cilindroDA', {}, ['A', 132.5, 62.5], 0, '1A1'],
    v: ['valvula', V43, ['P', 132.5, 112.5], 0, '1V1'],
    u: ['unidade', {}, ['P', 132.5, 150], 0, '0Z1'],
    j: ['juncao', {}, ['J', 132.5, 130]],
    m: ['manometro', {}, ['P', 117.5, 130], 0, '0Z2'],
  }, [['c.A', 'v.A'], ['c.B', 'v.B'], ['u.P', 'j.J'], ['j.J', 'v.P'], ['j.J', 'm.P'], ['v.T', 'u.T']]);

  ex('velocidade', 'H', {
    c: ['cilindroDA', {}, ['A', 132.5, 52.5], 0, '1A1'],
    e: ['estrangRet', { abertura: 2 }, ['B', 167.5, 67.5], 0, '1V2'],
    v: ['valvula', V42, ['P', 132.5, 112.5], 0, '1V1'],
    u: ['unidade', {}, ['P', 132.5, 145], 0, '0Z1'],
  }, [['c.A', 'v.A'], ['c.B', 'e.B'], ['e.A', 'v.B'], ['u.P', 'v.P'], ['v.T', 'u.T']]);

  ex('redutora', 'H', {
    c: ['cilindroDA', { carga: 0 }, ['A', 132.5, 42.5], 0, '1A1'],
    j: ['juncao', {}, ['J', 132.5, 52.5]],
    m: ['manometro', {}, ['P', 117.5, 52.5], 0, '1Z1'],
    r: ['redutora', { pressao: 20 }, ['A', 132.5, 62.5], 0, '1V2'],
    v: ['valvula', V43, ['P', 132.5, 112.5], 0, '1V1'],
    u: ['unidade', {}, ['P', 132.5, 150], 0, '0Z1'],
    j2: ['juncao', {}, ['J', 132.5, 130]],
    m2: ['manometro', {}, ['P', 117.5, 130], 0, '0Z2'],
  }, [['c.A', 'j.J'], ['j.J', 'r.A'], ['j.J', 'm.P'], ['r.P', 'v.A'], ['c.B', 'v.B'],
    ['u.P', 'j2.J'], ['j2.J', 'v.P'], ['j2.J', 'm2.P'], ['v.T', 'u.T']]);

  ex('motor', 'H', {
    // centro tandem: no meio o motor fica parado e a bomba descarrega para o tanque sem pressão
    o: ['motor', { torque: 2 }, ['A', 132.5, 80], 0, '1A1'],
    v: ['valvula', Object.assign({}, V43, { centro: 'tandem' }), ['P', 132.5, 112.5], 0, '1V1'],
    j: ['juncao', {}, ['J', 132.5, 130]],
    m: ['manometro', {}, ['P', 117.5, 130], 0, '0Z2'],
    u: ['unidade', {}, ['P', 132.5, 150], 0, '0Z1'],
  }, [['o.A', 'v.A'], ['o.B', 'v.B'], ['u.P', 'j.J'], ['j.J', 'v.P'], ['j.J', 'm.P'], ['v.T', 'u.T']]);

  ex('cargaSuspensa', 'H', {
    // cilindro de pé (haste para cima) com 50 kg: a retenção pilotada segura a carga com a válvula no centro
    c: ['cilindroDA', { massa: 50 }, ['A', 112.5, 80], 270, '1A1'],
    p: ['retPilotada', {}, ['B', 112.5, 87.5], 0, '1V2'],
    v: ['valvula', V43, ['P', 132.5, 125], 0, '1V1'],
    u: ['unidade', {}, ['P', 132.5, 157.5], 0, '0Z1'],
  }, [['c.A', 'p.B'], ['p.A', 'v.A'], ['c.B', 'v.B'], ['p.X', 'v.B', 'pilotagem'], ['u.P', 'v.P'], ['v.T', 'u.T']]);

  ex('sequencia', 'H', {
    // 1A1 prende a peça; quando a pressão passa de 30 bar, a sequência 1V2 libera o avanço de 1A2
    c1: ['cilindroDA', {}, ['A', 72.5, 37.5], 0, '1A1'],
    c2: ['cilindroDA', {}, ['A', 172.5, 37.5], 0, '2A1'],
    jk: ['juncao', {}, ['J', 172.5, 55]],
    s: ['alivio', { piloto: 'externo', pressao: 30 }, ['T', 172.5, 70], 0, '2V1'],
    k: ['retencao', {}, ['A', 192.5, 65], 180, '2V2'], // girada: passa de cima (2A1) para baixo (linha de pressão)
    jx: ['juncao', {}, ['J', 172.5, 100]],
    jx2: ['juncao', {}, ['J', 160, 100]],
    ja: ['juncao', {}, ['J', 122.5, 100]],
    j1: ['juncao', {}, ['J', 72.5, 100]],
    jb: ['juncao', {}, ['J', 127.5, 112.5]],
    j2: ['juncao', {}, ['J', 107.5, 112.5]],
    v: ['valvula', V42, ['P', 122.5, 140], 0, '1V1'],
    u: ['unidade', {}, ['P', 122.5, 167.5], 0, '0Z1'],
  }, [
    ['v.A', 'ja.J'], ['ja.J', 'j1.J'], ['j1.J', 'c1.A'], ['ja.J', 'jx2.J'], ['jx2.J', 'jx.J'], ['jx.J', 's.P'],
    ['jx2.J', 's.X', 'pilotagem'],
    ['s.T', 'jk.J'], ['jk.J', 'c2.A'], ['jk.J', 'k.A'], ['k.B', 'jx.J'],
    ['v.B', 'jb.J'], ['jb.J', 'j2.J'], ['j2.J', 'c1.B'], ['jb.J', 'c2.B'],
    ['u.P', 'v.P'], ['v.T', 'u.T'],
  ]);

  /* ---------------- pneumática ---------------- */

  const P32 = { vias: '3', posicoes: '2', normal: 'NF', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true };
  const P52 = { vias: '5', posicoes: '2', esq: 'botao', molaEsq: false, dir: 'nenhum', molaDir: true };
  const P52PP = { vias: '5', posicoes: '2', esq: 'piloto', molaEsq: false, dir: 'piloto', molaDir: false };
  const rolete = (marca) => ({ vias: '3', posicoes: '2', normal: 'NF', esq: 'rolete', molaEsq: false, dir: 'nenhum', molaDir: true, marcaEsq: marca });

  ex('pnSimples', 'P', {
    c: ['cilindroSA', { curso: 50 }, ['A', 132.5, 62.5], 0, '1A1'],
    v: ['valvula', P32, ['P', 132.5, 112.5], 0, '1V1'],
    f: ['fonte', {}, ['P', 132.5, 130], 0, '0Z1'],
  }, [['c.A', 'v.A'], ['f.P', 'v.P']]);

  ex('pnVelocidade', 'P', {
    // estranguladoras com retenção no escape (controle da saída): a velocidade é ajustada nos dois sentidos
    c: ['cilindroDA', { curso: 100 }, ['A', 112.5, 42.5], 0, '1A1'],
    e1: ['estrangRet', { abertura: 30 }, ['B', 112.5, 57.5], 0, '1V2'],
    e2: ['estrangRet', { abertura: 30 }, ['B', 147.5, 57.5], 0, '1V3'],
    v: ['valvula', P52, ['P', 130, 112.5], 0, '1V1'],
    f: ['fonte', {}, ['P', 130, 130], 0, '0Z1'],
  }, [['c.A', 'e1.B'], ['c.B', 'e2.B'], ['e1.A', 'v.A'], ['e2.A', 'v.B'], ['f.P', 'v.P']]);

  ex('pnIndireto', 'P', {
    // comando indireto: 1S1 pilota o avanço (14) e 1S2 o recuo (12); a 5/2 de duplo piloto guarda a posição (memória)
    c: ['cilindroDA', { curso: 100 }, ['A', 122.5, 42.5], 0, '1A1'],
    v: ['valvula', P52PP, ['P', 125, 90], 0, '1V1'],
    b1: ['valvula', P32, ['P', 82.5, 130], 0, '1S1'],
    b2: ['valvula', P32, ['P', 172.5, 130], 0, '1S2'],
    j1: ['juncao', {}, ['J', 82.5, 145]], j2: ['juncao', {}, ['J', 125, 145]],
    f: ['fonte', {}, ['P', 172.5, 155], 0, '0Z1'],
    j3: ['juncao', {}, ['J', 172.5, 145]],
  }, [['c.A', 'v.A'], ['c.B', 'v.B'], ['b1.A', 'v.X', 'pilotagem'], ['b2.A', 'v.Y', 'pilotagem'],
    ['f.P', 'j3.J'], ['j3.J', 'b2.P'], ['j3.J', 'j2.J'], ['j2.J', 'v.P'], ['j2.J', 'j1.J'], ['j1.J', 'b1.P']]);

  const logica = (id, tipo) => ex(id, 'P', {
    c: ['cilindroSA', { curso: 50 }, ['A', 132.5, 52.5], 0, '1A1'],
    l: [tipo, {}, ['A', 132.5, 72.5], 0, '1V1'],
    b1: ['valvula', P32, ['A', 112.5, 97.5], 0, '1S1'],
    b2: ['valvula', P32, ['A', 152.5, 97.5], 0, '1S2'],
    j1: ['juncao', {}, ['J', 112.5, 125]], j2: ['juncao', {}, ['J', 132.5, 125]],
    f: ['fonte', {}, ['P', 132.5, 135], 0, '0Z1'],
  }, [['c.A', 'l.A'], ['b1.A', 'l.X'], ['b2.A', 'l.Y'], ['f.P', 'j2.J'], ['j2.J', 'j1.J'], ['j1.J', 'b1.P'], ['j2.J', 'b2.P']]);
  logica('pnOu', 'alternadora');
  logica('pnE', 'duplaPressao');

  const automatico = (id, temporizado, comDiagrama) => {
    const comps = {
      // ciclo A+ A−: partida (S1, com trava) E cilindro recuado (1S1) → avanço; no fim do curso, 1S2 → recuo
      c: ['cilindroDA', { curso: 100, marcas: '1S1=0:rolete; 1S2=100:rolete' }, ['A', 122.5, 37.5], 0, '1A1'],
      v: ['valvula', P52PP, ['P', 125, 85], 0, '1V1'],
      e: ['duplaPressao', {}, ['A', 72.5, 97.5], 0, '1V2'],
      s1: ['valvula', Object.assign({}, P32, { esq: 'botaoTrava' }), ['A', 45, 125], 0, 'S1'],
      r1: ['valvula', rolete('1S1'), ['A', 95, 125], 0, '1S1'],
      r2: ['valvula', rolete('1S2'), ['A', 215, 125], 0, '1S2'],
      j1: ['juncao', {}, ['J', 45, 150]], j2: ['juncao', {}, ['J', 95, 150]], j3: ['juncao', {}, ['J', 125, 150]],
      j4: ['juncao', {}, ['J', 215, 150]],
      f: ['fonte', {}, ['P', 235, 150], 0, '0Z1'],
    };
    const linhas = [['c.A', 'v.A'], ['c.B', 'v.B'], ['e.A', 'v.X', 'pilotagem'], ['s1.A', 'e.X'], ['r1.A', 'e.Y'],
      ['f.P', 'j4.J'], ['j4.J', 'r2.P'], ['j4.J', 'j3.J'], ['j3.J', 'v.P'], ['j3.J', 'j2.J'], ['j2.J', 'r1.P'], ['j2.J', 'j1.J'], ['j1.J', 's1.P']];
    if (temporizado) {
      // 1S2 comanda o temporizador (3 s); só depois do tempo o cilindro recua
      comps.t = ['temporizador', { atraso: 3 }, ['A', 180, 92.5], 0, '1V3'];
      comps.j5 = ['juncao', {}, ['J', 180, 150]];
      linhas.splice(linhas.findIndex((l) => l[0] === 'j4.J' && l[1] === 'j3.J'), 1, ['j4.J', 'j5.J'], ['j5.J', 'j3.J'], ['j5.J', 't.P']);
      linhas.push(['r2.A', 't.X', 'pilotagem'], ['t.A', 'v.Y', 'pilotagem']);
    } else linhas.push(['r2.A', 'v.Y', 'pilotagem']);
    if (comDiagrama) {
      // diagrama de estado na folha: curso do cilindro e posição da válvula ao longo do tempo
      const dados = Object.assign(FW.diagEstado.novo(), { largura: 125, altLinha: 16, colNome: false,
        itens: [{ c: 'c-' + id + '-c', g: 'curso' }, { c: 'c-' + id + '-v', g: 'posicao' }] });
      comps.d = ['diagramaEstado', { dados }, ['', 25, 158]];
    }
    ex(id, 'P', comps, linhas);
  };
  automatico('pnAutomatico', false);
  automatico('pnTemporizado', true);
  automatico('pnDiagrama', false, true);

  ex('pnEletro', 'P', {
    // eletropneumática: S1 liga a bobina Y1, que comanda a 5/2 com retorno por mola
    c: ['cilindroDA', { curso: 100 }, ['A', 92.5, 47.5], 0, '1A1'],
    v: ['valvula', { vias: '5', posicoes: '2', esq: 'solenoidePilotado', molaEsq: false, dir: 'nenhum', molaDir: true, marcaEsq: 'Y1' }, ['P', 95, 100], 0, '1V1'],
    f: ['fonte', {}, ['P', 95, 117.5], 0, '0Z1'],
    p: ['fonte24', {}, ['A', 192.5, 45]],
    s: ['contato', { funcao: 'NA', acionamento: 'botao' }, ['A', 192.5, 60], 0, 'S1'],
    y: ['bobina', { funcao: 'solenoide' }, ['A1', 192.5, 90], 0, 'Y1'],
    z: ['fonte0', {}, ['A', 192.5, 115]],
  }, [['c.A', 'v.A'], ['c.B', 'v.B'], ['f.P', 'v.P'], ['p.A', 's.A', 'eletrica'], ['s.B', 'y.A1', 'eletrica'], ['y.A2', 'z.A', 'eletrica']]);

  /** Monta o documento de um exemplo (objeto no formato do arquivo .fwh/.fwp). */
  function montar(e) {
    const comps = [];
    const id = {};
    for (const [nome, [tipo, props, ancora, rot, des]] of Object.entries(e.comps)) {
      const c = { id: 'c-' + e.id + '-' + nome, tipo, x: 0, y: 0, rot: rot || 0, espH: false, espV: false, des: des || '',
        props: Object.assign(FW.biblioteca.propsPadrao(tipo), props) };
      const [porta, px, py] = ancora;
      // sem conexão (diagramas, desenhos): a âncora é o canto de cima à esquerda
      const q = porta ? FW.geo.porta(c, porta) : { x: 0, y: 0 };
      c.x = px - q.x;
      c.y = py - q.y;
      comps.push(c);
      id[nome] = c.id;
    }
    const linhas = e.linhas.map(([a, b, tipo], i) => {
      const [ca, pa] = a.split('.'), [cb, pb] = b.split('.');
      return { id: 'l-' + e.id + '-' + i, a: { c: id[ca], p: pa }, b: { c: id[cb], p: pb }, tipo: tipo || 'trabalho' };
    });
    return {
      formato: 'fluidweb', versaoFormato: FW.FORMATO_ARQUIVO, edicao: e.edicao,
      folha: { formato: 'A4', orientacao: 'paisagem' },
      carimbo: { entidade: '', titulo: FW.t('exemplo.' + e.id + '.titulo'), desenhista: FW.nomeApp(), data: new Date().toLocaleDateString('pt-BR'), folha: '1 de 1' },
      componentes: comps,
      linhas,
    };
  }

  FW.exemplos = {
    lista: (edicao) => lista.filter((e) => e.edicao === edicao),
    montar,
    abrir(idEx) {
      const e = lista.find((x) => x.id === idEx);
      if (!e) return false;
      FW.abas.abrir(montar(e), FW.t('exemplo.' + e.id + '.titulo'));
      return true;
    },
  };
})();
