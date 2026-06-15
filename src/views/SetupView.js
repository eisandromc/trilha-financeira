import { BaseView } from './BaseView.js';
import { PAWN_OPTIONS } from '../data/pawns.data.js';

export class SetupView extends BaseView {
  #setup;
  #onStart;

  constructor(el, bus, setup, onStart) {
    super(el, bus);
    this.#setup = setup;
    this.#onStart = onStart;
  }

  render() {
    const setup = this.#setup;

    const playersHtml = setup.players.map((p, i) => {
      const isComplete = p.name && p.name.trim().length >= 2 && p.pawn;
      const required = i < 2 ? '(obrigatório)' : '(opcional)';

      const pawnsHtml = PAWN_OPTIONS.map(po => {
        const takenBy = setup.players.findIndex((sp, si) => si !== i && sp.pawn === po.id);
        const isTaken = takenBy !== -1;
        const isSelected = p.pawn === po.id;

        return `
          <div class="pawn-opt ${isSelected ? 'pawn-opt--selected' : ''} ${isTaken ? 'pawn-opt--taken' : ''}"
               style="--pawn-color:${po.color}"
               data-pawn="${po.id}"
               data-player="${i}"
               title="${po.name}${isTaken ? ' (em uso)' : ''}">
            ${po.icon}
          </div>`;
      }).join('');

      return `
        <div class="player-setup-card ${isComplete ? 'player-setup-card--complete' : ''}" data-idx="${i}">
          <h3 class="player-setup-card__title">🎮 Jogador ${i + 1} ${required}</h3>
          <input type="text"
                 class="setup-input"
                 id="player-name-${i}"
                 placeholder="Nome do aluno..."
                 value="${p.name || ''}"
                 autocomplete="off"
                 maxlength="20"
                 data-player-name="${i}">
          <div class="setup-input__label">PEÃO:</div>
          <div class="pawn-selector">${pawnsHtml}</div>
        </div>`;
    }).join('');

    const validCount = setup.players.filter(p => p.name?.trim().length >= 2 && p.pawn).length;
    const btnDisabled = validCount < 2;
    const btnText = btnDisabled
      ? `► PREENCHA NOME E PEÃO DE PELO MENOS 2 JOGADORES (${validCount}/2)`
      : `► INICIAR PARTIDA COM ${validCount} JOGADORES`;

    this.el.innerHTML = `
      <div class="setup-wrap">
        <h2>FINANÇAS EM JOGO</h2>
        <p>Configure os jogadores e inicie a partida</p>
        <div class="players-setup" id="players-setup">${playersHtml}</div>
        <button class="start-btn" id="startBtn" ${btnDisabled ? 'disabled' : ''}>
          ${btnText}
        </button>
      </div>
    `;

    this.#bindEvents();
  }

  #bindEvents() {
    this.el.querySelectorAll('[data-player-name]').forEach(input => {
      input.addEventListener('input', e => {
        const i = parseInt(e.target.dataset.playerName);
        this.#setup.players[i].name = e.target.value;
        const isComplete = e.target.value.trim().length >= 2 && this.#setup.players[i].pawn;
        e.target.closest('.player-setup-card').classList.toggle('player-setup-card--complete', isComplete);
        this.#updateStartBtn();
      });
    });

    this.el.querySelectorAll('[data-pawn]').forEach(opt => {
      opt.addEventListener('click', e => {
        const cell = e.currentTarget;
        if (cell.classList.contains('pawn-opt--taken')) return;
        const playerIdx = parseInt(cell.dataset.player);
        const pawnId = cell.dataset.pawn;
        this.#setup.players[playerIdx].pawn = pawnId;
        this.render();
        const input = document.getElementById(`player-name-${playerIdx}`);
        if (input) input.focus();
      });
    });

    const startBtn = this.el.querySelector('#startBtn');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        const valid = this.#setup.players.filter(p => p.name?.trim().length >= 2 && p.pawn);
        if (valid.length >= 2) this.#onStart(valid);
      });
    }
  }

  #updateStartBtn() {
    const validCount = this.#setup.players.filter(p => p.name?.trim().length >= 2 && p.pawn).length;
    const btn = this.el.querySelector('#startBtn');
    if (!btn) return;
    btn.disabled = validCount < 2;
    btn.textContent = validCount < 2
      ? `► PREENCHA NOME E PEÃO DE PELO MENOS 2 JOGADORES (${validCount}/2)`
      : `► INICIAR PARTIDA COM ${validCount} JOGADORES`;
  }
}
