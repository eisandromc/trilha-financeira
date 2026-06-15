function fmt(v) { return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR'); }
function n(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }

export class TeacherController {
  #state;
  #bus;

  constructor(state, bus) {
    this.#state = state;
    this.#bus = bus;
  }

  updateRules(patch) {
    Object.assign(this.#state.teacherRules, patch);
    this.#bus.emit('teacher:rules-changed', this.#state.teacherRules);
    this.#bus.emit('board:render', {});
    this.#bus.emit('log:add', { msg: '⚙️ Parâmetros do jogo atualizados pelo professor', type: 'info' });
  }

  setInflation(pct) {
    this.#state.inflacao = 1 + (n(pct) / 100);
    this.#bus.emit('board:render', {});
    this.#bus.emit('log:add', { msg: `💹 Inflação ajustada para ${pct}%`, type: 'info' });
  }

  applyEconomicShock(type) {
    const state = this.#state;
    if (type === 'inflacao') {
      state.inflacao = Math.min(state.inflacao * 1.2, 5);
      this.#bus.emit('log:add', { msg: '🔥 INFLAÇÃO: preços +20%', type: 'bad' });
      this.#bus.emit('toast', { msg: 'Inflação ativada!', bad: true });
      this.#bus.emit('board:render', {});
    } else if (type === 'combustivel') {
      state.combustivelMult = (state.combustivelMult || 1) * 1.5;
      this.#bus.emit('log:add', { msg: '⛽ CRISE: manutenção +50%', type: 'bad' });
      this.#bus.emit('toast', { msg: 'Crise!', bad: true });
    } else if (type === 'bonus') {
      state.players.forEach(p => { if (!p.bankrupt) p.balance += 500; });
      this.#bus.emit('log:add', { msg: '🎁 BÔNUS GOVERNO: +R$500 para todos', type: 'good' });
      this.#bus.emit('toast', { msg: 'Bônus distribuído!' });
      this.#bus.emit('players:render', {});
    }
  }

  addPlayer(name, pawn) {
    const state = this.#state;
    if (state.players.length >= 4) {
      this.#bus.emit('toast', { msg: 'Máximo de 4 jogadores!', bad: true });
      return false;
    }
    const { Player } = window.__game_modules;
    const p = new Player({
      id: state.players.length,
      name: name.trim(),
      pawn,
      loanRate: state.teacherRules.loanRate,
    });
    state.players.push(p);
    this.#bus.emit('log:add', { msg: `➕ ${name} entrou na partida!`, type: 'info' });
    this.#bus.emit('players:render', {});
    this.#bus.emit('board:render', {});
    return true;
  }

  finishGame(reason = '') {
    const state = this.#state;
    state.gameEnded = true;
    state.teacherRules.finalReason = reason || 'Encerrado pelo professor';
    this.#bus.emit('game:ended', { reason: state.teacherRules.finalReason });
    this.#bus.emit('log:add', { msg: `🏁 Jogo encerrado: ${state.teacherRules.finalReason}`, type: 'info' });
  }

  godMode(action) {
    this.applyEconomicShock(action);
    if (action === 'reset') {
      if (confirm('Resetar o jogo?')) location.reload();
    }
  }
}
