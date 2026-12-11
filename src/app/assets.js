// Peças da "Biblioteca 3D" (cópias em ./assets). A ordem dos imports importa.
import './globais.js';
import '../../assets/lib/kit.js';
import '../../assets/lib/biblioteca.js';
import '../../assets/inversor-de-frequencia-weg/modelo.js';
import '../../assets/motoredutor/modelo.js';
import '../../assets/disjuntor/modelo.js';
import '../../assets/contator/modelo.js';
import '../../assets/fonte-24v/modelo.js';
import '../../assets/clp-delta-dvp20sx2/modelo.js';
import '../../assets/ihm-ktp700/modelo.js';
import '../../assets/triturador-de-pedra/modelo.js';

export const criarPeca = (id, opcoes) => window.Biblioteca.criar(id, opcoes);
