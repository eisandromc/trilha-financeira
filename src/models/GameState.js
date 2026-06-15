export class GameState {
  static #instance = null;

  static getInstance() {
    if (!GameState.#instance) GameState.#instance = new GameState();
    return GameState.#instance;
  }

  static reset() {
    GameState.#instance = null;
  }

  constructor() {
    if (GameState.#instance) throw new Error('Use GameState.getInstance()');

    const now = new Date();

    this.players = [];
    this.currentPlayerIdx = 0;
    this.round = 1;

    this.month = now.getMonth();
    this.year = now.getFullYear();
    this.startMonth = now.getMonth();
    this.startYear = now.getFullYear();

    this.inflacao = 1.0;
    this.combustivelMult = 1.0;

    this.spending = {
      necessidade: 0,
      desejo: 0,
      transporte: 0,
      juros: 0,
      contas: 0,
    };

    this.teacherRules = {
      loanRate: 0.10,
      cardInterest: 0.15,
      targetPatrimony: 6000,
      maxMonths: 6,
      questionReward: 200,
      finalReason: '',
    };

    this.gameEnded = false;
    this.firstMoveStarted = false;
  }

  get currentPlayer() {
    return this.players[this.currentPlayerIdx];
  }

  elapsedMonths() {
    return (this.year - this.startYear) * 12 + (this.month - this.startMonth);
  }

  nextPlayer() {
    const activePlayers = this.players.filter(p => !p.bankrupt);
    if (activePlayers.length === 0) return;

    let idx = this.currentPlayerIdx;
    do {
      idx = (idx + 1) % this.players.length;
      if (idx === 0) this.round++;
    } while (this.players[idx].bankrupt);

    this.currentPlayerIdx = idx;
  }
}
