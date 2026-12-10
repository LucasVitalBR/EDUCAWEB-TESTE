// Peças da "Biblioteca 3D" (cópias em ./assets). A ordem dos imports importa.
import './globais.js';
import '../../assets/lib/kit.js';
import '../../assets/lib/biblioteca.js';
import '../../assets/inversor-de-frequencia-weg/modelo.js';
import '../../assets/motoredutor/modelo.js';
import '../../assets/triturador-de-pedra/modelo.js';

export const criarPeca = (id) => window.Biblioteca.criar(id);
