// Subconjunto didático de parâmetros. Fonte: Manual de Programação WEG CFW500 V1.8X (10001469555).
// ro = somente leitura; cfg = só altera com o motor parado.
import { IO_FABRICA } from '../sim/ligacoes.js';
import { MANUAL } from './manual.js';
import { Simulador } from '../sim/inversor.js';

const FAB = Object.fromEntries(Object.entries(Simulador.FUNCOES).map(([k, v]) => [+k.slice(1), v]));
const ro = (n, nome, un, casas, get) => ({ n, nome, un, casas, get, ro: true, grupos: ['READ'] });
const rw = (n, nome, un, casas, min, max, passo, fab, grupos, get, set, extra = {}) => ({ n, nome, un, casas, min, max, passo, fab, grupos, get, set, ...extra });

const io = (n, nome, opcoes) => rw(n, nome, '', 0, opcoes[0], opcoes.at(-1), 1, IO_FABRICA['p' + n], ['I/O'], (s) => s.io['p' + n], (s, v) => { s.io['p' + n] = v; }, { cfg: true, opcoes });

const SIMULADOS = [
  ro(37, 'Sobrecarga do Motor Ixt', '%', 0, (s) => s.ixt * 100),
  ro(1, 'Referência de velocidade', 'Hz', 1, (s) => s.refHz),
  ro(2, 'Velocidade de saída (motor)', 'Hz', 1, (s) => s.fSaida),
  ro(3, 'Corrente do motor', 'A', 1, (s) => s.leitura().corrente),
  ro(4, 'Tensão do barramento CC', 'V', 0, (s) => s.ud),
  ro(5, 'Frequência de saída (motor)', 'Hz', 1, (s) => s.leitura().fSaida),
  ro(7, 'Tensão de saída', 'V', 0, (s) => s.leitura().tensaoLinha),
  rw(100, 'Tempo de aceleração', 's', 1, 0.1, 999, 0.1, 10, ['BASIC'], (s) => s.tAcel, (s, v) => { s.tAcel = v; }),
  rw(101, 'Tempo de desaceleração', 's', 1, 0.1, 999, 0.1, 10, ['BASIC'], (s) => s.tDesac, (s, v) => { s.tDesac = v; }),
  rw(121, 'Referência via HMI', 'Hz', 1, 0, 500, 0.1, 3, [], (s) => s.refHz, (s, v) => { s.refHz = v; }),
  rw(122, 'Referência JOG', 'Hz', 1, 0, 66, 0.1, 5, [], (s) => s.jogHz, (s, v) => { s.jogHz = v; }),
  rw(133, 'Velocidade mínima', 'Hz', 1, 0, 500, 0.1, 3, ['BASIC'], (s) => s.fMin, (s, v) => { s.fMin = Math.min(v, s.fMax); }),
  rw(134, 'Velocidade máxima', 'Hz', 1, 0, 500, 0.1, 66, ['BASIC'], (s) => s.fMax, (s, v) => { s.fMax = Math.max(v, s.fMin); }),
  // fábrica de P0136 depende do modelo do inversor: 3 % é um valor didático
  rw(135, 'Corrente máxima de saída', 'A', 1, 0, 200, 0.1, 13.2, ['BASIC', 'MOTOR'], (s) => s.p135, (s, v) => { s.p135 = v; }),
  rw(150, 'Regul. barramento CC e LC (0 ou 2)', '', 0, 0, 2, 2, 0, ['MOTOR'], (s) => s.p150, (s, v) => { s.p150 = v; }, { cfg: true, opcoes: [0, 2] }),
  rw(151, 'Nível de regulação do barramento CC', 'V', 0, 339, 1200, 1, 800, ['MOTOR'], (s) => s.p151, (s, v) => { s.p151 = v; }),
  rw(204, 'Carrega padrão (5=60 Hz, 6=50 Hz)', '', 0, 0, 6, 1, 0, [], () => 0, (s, v) => { if (v === 5 || v === 6) s.carregaFabrica(v === 5 ? 60 : 50); }, { cfg: true, opcoes: [0, 5, 6] }),
  rw(136, 'Boost de torque manual (V/f)', '%', 1, 0, 30, 0.1, 3, ['BASIC', 'MOTOR'], (s) => s.boostPct, (s, v) => { s.boostPct = v; }),
  rw(137, 'Boost de torque automático (V/f)', '%', 1, 0, 30, 0.1, 0, ['MOTOR'], (s) => s.p137, (s, v) => { s.p137 = v; }),
  rw(138, 'Compensação de escorregamento (V/f)', '%', 1, -10, 10, 0.1, 0, ['MOTOR'], (s) => s.p138, (s, v) => { s.p138 = v; }),
  ...[[142, 'Tensão de saída máxima', '%', 100, 100], [143, 'Tensão de saída intermediária', '%', 100, 66.7], [144, 'Tensão de saída mínima', '%', 100, 33.3],
    [145, 'Freq. início enfraquec. de campo', 'Hz', 500, 60], [146, 'Freq. de saída intermediária', 'Hz', 500, 40], [147, 'Freq. de saída baixa', 'Hz', 500, 20]]
    .map(([n, nome, un, max, fab]) => rw(n, nome + ' (V/f)', un, 1, 0, max, 0.1, fab, ['MOTOR'], (s) => s.curva['p' + n], (s, v) => { s.curva['p' + n] = v; }, { cfg: true })),
  ...[[178, 'Fluxo nominal', '%', 1, 0, 150, 0.1, 100], [399, 'Rendimento nominal do motor', '%', 1, 50, 99.9, 0.1, 75], [400, 'Tensão nominal do motor', 'V', 0, 200, 600, 1, 380],
    [401, 'Corrente nominal do motor', 'A', 1, 0, 200, 0.1, 8.8], [402, 'Velocidade nominal do motor', 'rpm', 0, 0, 30000, 10, 1710], [403, 'Frequência nominal do motor', 'Hz', 0, 0, 500, 1, 60],
    [404, 'Potência nominal do motor (11=4 kW)', '', 0, 0, 19, 1, 11], [407, 'Fator de potência do motor', '', 2, 0.5, 0.99, 0.01, 0.8], [409, 'Resistência do estator', 'Ω', 2, 0.01, 99.99, 0.01, 1.47]]
    .map(([n, nome, un, casas, min, max, passo, fab]) => rw(n, nome, un, casas, min, max, passo, fab, n === 178 ? ['MOTOR'] : ['MOTOR', 'STARTUP'], (s) => s.placa['p' + n], (s, v) => { s.placa['p' + n] = v; }, { cfg: true })),
  rw(408, 'Autoajuste (0=não, 1=sim)', '', 0, 0, 1, 1, 0, ['STARTUP'], (s) => (s.autoajuste === null ? 0 : 1), (s, v) => { if (v === 1) s.iniciarAutoajuste(); else s.autoajuste = null; }, { cfg: true, opcoes: [0, 1] }),
  ro(6, 'Estado do inversor', '', 0, (s) => s.p006),
  ro(9, 'Torque no motor', '%', 1, (s) => (s.leitura().torque / s.tqNom) * 100),
  ro(10, 'Potência de saída', 'kW', 1, (s) => Math.max(0, s.leitura().potenciaEletrica) / 1000),
  ro(48, 'Alarme atual', '', 0, (s) => (s.alarmeIxt ? 46 : 0)),
  ro(49, 'Falha atual', '', 0, (s) => s.falhaAtual),
  ro(50, 'Última falha', '', 0, (s) => s.ultimaFalha),
  rw(0, 'Acesso aos parâmetros (senha)', '', 0, 0, 9999, 1, 0, [], (s) => s.acesso, (s, v) => { s.acesso = v; }),
  rw(200, 'Senha (0=inativa; 2 a 9999=nova)', '', 0, 0, 9999, 1, 0, ['HMI'], (s) => (s.senha ? 1 : 0), (s, v) => { s.senha = v > 1 ? v : 0; s.acesso = s.senha; }),
  ...[[102, 'Tempo de aceleração 2ª rampa', 's', 1, 0.1, 999, 0.1, []], [103, 'Tempo de desaceleração 2ª rampa', 's', 1, 0.1, 999, 0.1, []],
    [104, 'Rampa S (0=não, 1=sim)', '', 0, 0, 1, 1, [], { cfg: true }], [105, 'Seleção 1ª/2ª rampa (0, 1, 2=DIx)', '', 0, 0, 2, 1, ['I/O']],
    [156, 'Sobrecarga na velocidade nominal', 'A', 1, 0, 200, 0.1, ['MOTOR']], [157, 'Sobrecarga a 50 % da velocidade', 'A', 1, 0, 200, 0.1, ['MOTOR']], [158, 'Sobrecarga a 5 % da velocidade', 'A', 1, 0, 200, 0.1, ['MOTOR']],
    [205, 'Parâmetro do display principal', '', 0, 0, 1500, 1, ['HMI']], [206, 'Parâmetro do display secundário', '', 0, 0, 1500, 1, ['HMI']], [207, 'Parâmetro da barra', '', 0, 0, 1500, 1, ['HMI']],
    [299, 'Tempo de frenagem CC na partida', 's', 1, 0, 15, 0.1, []], [300, 'Tempo de frenagem CC na parada', 's', 1, 0, 15, 0.1, []], [301, 'Frequência de início da frenagem', 'Hz', 1, 0, 500, 0.1, []], [302, 'Tensão de frenagem CC', '%', 1, 0, 100, 0.1, []],
    [303, 'Frequência evitada 1', 'Hz', 1, 0, 500, 0.1, []], [304, 'Frequência evitada 2', 'Hz', 1, 0, 500, 0.1, []], [306, 'Faixa evitada', 'Hz', 1, 0, 25, 0.1, []],
    [340, 'Tempo de auto-reset', 's', 0, 0, 255, 1, []], [349, 'Nível do alarme Ixt', '%', 0, 70, 100, 1, [], { cfg: true }]]
    .map(([n, nome, un, casas, min, max, passo, grupos, extra]) => rw(n, nome, un, casas, min, max, passo, FAB[n], grupos, (s) => s['p' + n], (s, v) => { s['p' + n] = v; }, extra)),
  rw(202, 'Tipo de controle (0=V/f, 5=VVW)', '', 0, 0, 5, 5, 0, ['MOTOR', 'STARTUP'], (s) => (s.modo === 'vetorial' ? 5 : 0), (s, v) => { s.setModo(v === 5 ? 'vetorial' : 'escalar'); }, { cfg: true, opcoes: [0, 5] }),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const n = 123 + k; return rw(n, `Referência ${k} Multispeed`, 'Hz', 1, 0, 500, 0.1, IO_FABRICA['p' + n], ['I/O'], (s) => s.io['p' + n], (s, v) => { s.io['p' + n] = v; }); }),
  io(120, 'Backup da ref. (0=não, 1=sim, 2=P0121)', [0, 1, 2]),
  io(220, 'Seleção LOC/REM', [0, 1, 2, 3]),
  io(221, 'Referência LOCAL (0=IHM, 1=AI1, 7=E.P., 8=Multispeed)', [0, 1, 7, 8]),
  io(222, 'Referência REMOTA (0=IHM, 1=AI1, 7=E.P., 8=Multispeed)', [0, 1, 7, 8]),
  io(224, 'Gira/Para LOCAL (0=IHM, 1=DIx)', [0, 1]),
  io(226, 'Giro REMOTO (0=H, 1=AH, 4=DIx)', [0, 1, 4]),
  io(227, 'Gira/Para REMOTO (0=IHM, 1=DIx)', [0, 1]),
  io(263, 'Função DI1', [0, 1, 4, 5, 6, 7, 8, 11, 12, 13, 20]),
  io(264, 'Função DI2', [0, 1, 4, 5, 6, 7, 8, 11, 12, 13, 20]),
  io(265, 'Função DI3', [0, 1, 4, 5, 6, 7, 8, 11, 12, 13, 20]),
  io(266, 'Função DI4 (10=JOG, não simulado)', [0, 1, 4, 5, 6, 7, 8, 10, 11, 12, 13, 20]),
  io(275, 'Função relé DO1 (11=Run, 13=Sem falha)', [0, 11, 13]),
];
// os demais parâmetros do manual entram na lista só para consulta (nao = não simulado)
const porN = new Map(SIMULADOS.map((p) => [p.n, p]));
export const PARAMETROS = [...new Set([...MANUAL.map((m) => m[0]), ...porN.keys()])].sort((a, b) => a - b).map((n) => {
  const m = MANUAL.find((x) => x[0] === n), p = porN.get(n);
  if (p) return Object.assign(p, { ficha: m?.[3], grupos: [...new Set([...p.grupos, ...(m?.[2] ?? [])])] });
  return { n, nome: m[1], grupos: m[2], ficha: m[3], un: '', casas: 0, nao: true };
});
export const valor = (p, s) => (p.nao ? '----' : p.get(s).toFixed(p.casas));
export const GRUPOS = ['PARAM', 'READ', 'MODIF', 'BASIC', 'MOTOR', 'I/O', 'NET', 'HMI', 'SPLC', 'STARTUP'];
export const codigo = (p) => 'P' + String(p.n).padStart(4, '0');
export const porNumero = (n) => PARAMETROS.find((p) => p.n === n);
