// Máquina de estados da HMI (manual, seção 4): monitoração + parametrização em 3 níveis.
import { PARAMETROS, GRUPOS, codigo, porNumero, valor } from './parametros.js';

export class HMI {
  constructor(sim, avisar = () => {}) {
    this.sim = sim; this.avisar = avisar;
    this.nivel = 0; this.grupo = 0; this.idx = 0; this.edicao = 0; this.falhaVista = false;
  }
  lista() {
    const g = GRUPOS[this.grupo];
    if (g === 'PARAM') return PARAMETROS;
    // start-up orientado do VVW (figura 10.2 do manual), nesta ordem
    if (g === 'STARTUP') return (this.sim.modo === 'vetorial' ? [202, 399, 400, 401, 402, 403, 404, 407, 408, 409] : [202]).map(porNumero);
    if (g === 'MODIF') return PARAMETROS.filter((p) => !p.ro && !p.nao && Math.abs(p.get(this.sim) - p.fab) > 1e-6);
    return PARAMETROS.filter((p) => p.grupos.includes(g));
  }
  get atual() { const l = this.lista(); return l[Math.min(this.idx, l.length - 1)]; }

  // atalho do simulador (não existe na IHM real): abre direto o parâmetro n no grupo PARAM
  irPara(n) {
    const i = PARAMETROS.findIndex((p) => p.n === n);
    if (i < 0) return false;
    this.grupo = 0; this.idx = i; this.nivel = 2; this.falhaVista = true;
    return true;
  }

  // k: 'menu' | 'back' | 'up' | 'down'
  tecla(k) {
    const dir = k === 'up' ? 1 : k === 'down' ? -1 : 0;
    if (this.sim.estado === 'falha' && !this.falhaVista) { if (k === 'back') this.falhaVista = true; return; }
    if (this.nivel === 0) {
      if (k === 'menu') this.nivel = 1;
      else if (dir) this._referencia(dir);
    } else if (this.nivel === 1) {
      if (k === 'back') this.nivel = 0;
      else if (k === 'menu') { if (this.lista().length) { this.nivel = 2; this.idx = 0; } else this.avisar('Nenhum parâmetro neste grupo.'); }
      else if (dir) this.grupo = (this.grupo - dir + GRUPOS.length) % GRUPOS.length;   // ▲ grupo anterior, ▼ próximo
    } else if (this.nivel === 2) {
      const n = this.lista().length;
      if (k === 'back' || !n) this.nivel = 1;
      else if (dir) this.idx = (this.idx + dir + n) % n;
      else {
        const p = this.atual;
        if (p.n === 408 && this.sim.modo !== 'vetorial') this.avisar('P0408 só no modo VVW (P0202 = 5).');
        else if (p.nao) this.avisar(`${codigo(p)} não é simulado: consulte a descrição no manual.`);
        else if (this.sim.senha && this.sim.acesso !== this.sim.senha && p.n !== 0) this.avisar('Senha ativa: ajuste P0000 com a senha.');
        else if (p.ro) this.avisar(`${codigo(p)} é somente leitura.`);
        else if (p.cfg && this.sim.estado !== 'pronto') this.avisar(`${codigo(p)} só pode ser alterado com o motor parado.`);
        else { this.editando = p; this.edicao = p.get(this.sim); this.nivel = 3; }
      }
    } else {
      const p = this.editando;
      if (k === 'back') this.nivel = 2;
      else if (k === 'menu') {
        if (p.cfg && this.sim.estado !== 'pronto') this.avisar('Pare o motor para salvar.');
        else { p.set(this.sim, this.edicao); this.avisar(`${codigo(p)} = ${this.edicao.toFixed(p.casas)} ${p.un}`); }
        this.nivel = 2;
        // P0202 = 5 ativa o menu STARTUP automaticamente
        if (p.n === 202 && this.sim.modo === 'vetorial') { this.grupo = GRUPOS.indexOf('STARTUP'); this.idx = 1; }
        this.idx = Math.max(0, Math.min(this.idx, this.lista().length - 1));
      } else if (dir) {
        if (p.opcoes) this.edicao = p.opcoes[Math.max(0, Math.min(p.opcoes.length - 1, p.opcoes.indexOf(this.edicao) + dir))];
        else this.edicao = Math.round(Math.max(p.min, Math.min(p.max, this.edicao + dir * p.passo)) * 10) / 10;
      }
    }
  }

  _referencia(dir) {
    const s = this.sim;
    s.refHz = Math.round(Math.max(s.fMin, Math.min(s.fMax, s.refHz + dir * 0.5)) * 10) / 10;
  }

  // conteúdo dos campos do display
  display() {
    const s = this.sim;
    if (s.estado !== 'falha') this.falhaVista = false;
    const falha = s.estado === 'falha' ? s.alarme.slice(0, 5) : null;
    const l = s.leitura();
    const base = { menu: '', principal: '', secundario: '', unidade: '', barra: Math.min(1, l.corrente / (2 * s.m.iNom)) };
    if (s.autoajuste !== null) {
      const f = s.autoajuste / s.constructor.DURACAO_AUTOAJUSTE;
      return { ...base, menu: 'CONF', principal: 'AUTO', secundario: String(Math.round(f * 100)), unidade: '%', barra: f };
    }
    if (s.configErro && this.nivel === 0) return { ...base, principal: 'CONF' };
    if (falha && !this.falhaVista) return { ...base, principal: falha };
    if (this.nivel === 0) {
      const p = porNumero(s.p205), q = porNumero(s.p206), b = porNumero(s.p207);
      const txt = (x) => (x && !x.nao ? x.get(s).toFixed(x.casas) : '');
      const barra = s.p207 === 3 || !b || b.nao ? base.barra : Math.min(1, Math.abs(b.get(s)) / Math.max(1, b.max ?? 100));
      return { ...base, barra, principal: txt(p), unidade: p?.un ?? '', secundario: falha ?? (s.alarmeIxt ? 'A0046' : txt(q)) };
    }
    if (this.nivel === 1) return { ...base, menu: GRUPOS[this.grupo], barra: 0 };
    if (this.nivel === 2) { const p = this.atual; return { ...base, menu: GRUPOS[this.grupo], principal: codigo(p), secundario: valor(p, s), unidade: p.un }; }
    const p = this.editando;
    return { ...base, menu: GRUPOS[this.grupo], principal: this.edicao.toFixed(p.casas), secundario: codigo(p), unidade: p.un, editando: true };
  }
}
