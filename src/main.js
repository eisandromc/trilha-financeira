import { EventBus }           from './core/EventBus.js';
import { CommandHistory }      from './core/CommandHistory.js';

import { CELLS }               from './data/cells.data.js';
import { PAWN_OPTIONS }        from './data/pawns.data.js';

import { GameState }           from './models/GameState.js';
import { Player }              from './models/Player.js';
import { Board }               from './models/Board.js';

import { GameController }      from './controllers/GameController.js';
import { PaymentController }   from './controllers/PaymentController.js';
import { EventController }     from './controllers/EventController.js';
import { TeacherController }   from './controllers/TeacherController.js';

import { ModalView }           from './views/ModalView.js';
import { BoardView }           from './views/BoardView.js';
import { PlayerCardView }      from './views/PlayerCardView.js';
import { SetupView }           from './views/SetupView.js';
import { DashboardView }       from './views/DashboardView.js';
import { ReviewView }          from './views/ReviewView.js';
import { LogView }             from './views/LogView.js';
import { CalendarView }        from './views/CalendarView.js';

/* -------- Bootstrap -------- */

const bus     = new EventBus();
const history = new CommandHistory();
const state   = GameState.getInstance();

/* -------- Views -------- */

const modalView   = new ModalView(document.getElementById('modal-bg'), bus);
const logView     = new LogView(document.getElementById('log'), bus, state);
const calendarView = new CalendarView(document.getElementById('calendar-bar'), bus, state);
const boardView   = new BoardView(document.getElementById('board'), bus, state);
const playerCardView = new PlayerCardView(
  document.getElementById('players-left'),
  document.getElementById('players-right'),
  bus, state,
);
const dashView    = new DashboardView(document.getElementById('dash-content'), bus, state);
const reviewView  = new ReviewView(document.getElementById('view-review'), bus, state);

/* -------- Setup -------- */

const setup = { players: [{}, {}, {}, {}] };

const setupView = new SetupView(
  document.getElementById('view-setup'),
  bus,
  setup,
  (validPlayers) => startGame(validPlayers),
);

/* -------- Controllers -------- */

const paymentCtrl = new PaymentController(state, bus);
const eventCtrl   = new EventController(state, bus, paymentCtrl, () => gameCtrl.nextTurn());
const gameCtrl    = new GameController(state, bus, paymentCtrl, eventCtrl);
const teacherCtrl = new TeacherController(state, bus);

gameCtrl.init();

/* Expose for teacher panel global calls */
window._gameCtrl    = gameCtrl;
window._teacherCtrl = teacherCtrl;
window._payCtrl     = paymentCtrl;
window.__game_modules = { Player };

/* -------- Tab switching -------- */

function switchView(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.body.setAttribute('data-view', name);

  const tabMap = { game: 0, professor: 1, review: 2 };
  const tabs = document.querySelectorAll('.tab');
  if (tabs[tabMap[name] ?? 0]) tabs[tabMap[name] ?? 0].classList.add('active');

  const viewEl = document.getElementById(`view-${name === 'professor' ? 'dash' : name}`);
  if (viewEl) viewEl.classList.add('active');

  if (name === 'professor' || name === 'dash') {
    dashView.render();
    dashView.el.setAttribute('data-active', '');
  } else {
    dashView.el.removeAttribute('data-active');
  }
  if (name === 'review') reviewView.render();
}

window.switchView = switchView;

/* -------- Vehicle selector -------- */

window.setVehicle = function setVehicle(v, btn) {
  const p = state.currentPlayer;
  if (!p || p.bankrupt) return;
  if (v === 'aviao') {
    if (p.balance < 2000) { bus.emit('toast', { msg: 'Saldo insuficiente para avião!', bad: true }); return; }
    p.balance -= 2000;
    state.spending.transporte += 2000;
    bus.emit('log:add', { msg: `✈️ ${p.name} comprou passagem de avião (-R$2.000)`, type: 'bad' });
  }
  p.vehicle = v;
  document.querySelectorAll('.v-btn').forEach(b => b.classList.remove('selected'));
  if (btn) btn.classList.add('selected');
  bus.emit('board:render', {});
  bus.emit('players:render', {});
};

/* -------- Action buttons (sidebar) -------- */

window.openLoanModal      = () => gameCtrl.openLoanModal();
window.openPayLoanModal   = () => gameCtrl.openPayLoanModal();
window.openPayCardModal   = () => gameCtrl.openPayCardModal();
window.openInvestModal    = () => gameCtrl.openInvestModal(state.currentPlayer, false);
window.rollDice           = () => bus.emit('dice:roll', {});
window.godMode            = (a) => teacherCtrl.godMode(a);
window.showHelpModal      = () => showHelp();

/* -------- Start game -------- */

function startGame(validSetup) {
  state.players = validSetup.map((s, i) => {
    const pawn = PAWN_OPTIONS.find(po => po.id === s.pawn);
    return new Player({ id: i, name: s.name.trim(), pawn, loanRate: state.teacherRules.loanRate });
  });

  state.board = new Board(CELLS, 10);
  state.currentPlayerIdx = 0;
  state.round = 1;

  document.getElementById('view-setup').classList.remove('active');
  document.getElementById('view-game').classList.add('active');
  document.getElementById('tabs').style.display = 'flex';
  document.body.setAttribute('data-phase', 'game');
  document.body.setAttribute('data-view', 'game');

  bus.emit('board:render', {});
  bus.emit('players:render', {});
  bus.emit('calendar:update', {});
  bus.emit('log:add', { msg: `🎮 Partida iniciada com ${state.players.length} jogadores!`, type: 'info' });

  const { MESES } = state;
  bus.emit('log:add', { msg: `▶ É a vez de ${state.currentPlayer.name}`, type: 'info' });
}

/* -------- Dice button bridge -------- */

bus.on('dice:disabled', ({ disabled }) => {
  document.querySelectorAll('.roll-btn').forEach(btn => { btn.disabled = disabled; });
});

/* -------- Help modal -------- */

function showHelp() {
  bus.emit('modal:open', {
    title: '📖 COMO JOGAR',
    body: `
      <div class="help-content">
        <div class="help-section"><h4>🎯 OBJETIVO</h4>
          <p>Ser o último jogador a não falir, construindo bom patrimônio através de escolhas financeiras inteligentes.</p></div>
        <div class="help-section"><h4>🎮 INÍCIO</h4>
          <p>Cada jogador começa com: 💰 R$700 · 💳 Limite R$500 · 🤷 Desempregado</p></div>
        <div class="help-section"><h4>📅 CALENDÁRIO</h4>
          <p>Cada volta = <b>1 semana</b>. A cada <b>4 semanas</b> fecha o mês: recebe salário e paga contas.</p></div>
        <div class="help-section"><h4>💼 EMPREGO</h4>
          <p>Caia na casa "Emprego" para escolher uma profissão. Salário pago no fechamento do mês.</p></div>
        <div class="help-section"><h4>🚙 VEÍCULOS</h4>
          <ul><li>🚶 A pé: 1 dado, grátis</li><li>🚌 Ônibus: 4 casas, R$5</li>
              <li>🏍️ Moto: 2 dados (maior), R$15/sem</li><li>🚗 Carro: 2 dados (soma), R$40/sem</li>
              <li>✈️ Avião: teleporte, R$2.000</li></ul></div>
        <div class="help-section"><h4>💡💧📶 CONTAS MENSAIS</h4>
          <p>Casas de contas <b>acumulam</b> — não descontam na hora. São cobradas no fechamento do mês.</p></div>
        <div class="help-section"><h4>🧾 IMPOSTO DE RENDA</h4>
          <p>Casa de canto: cobra <b>10%</b> sobre patrimônio acima de R$2.000.</p></div>
        <div class="help-section"><h4>💀 FALÊNCIA</h4>
          <p>Quebra quando: sem saldo, sem investimento e ainda devendo. Sai do jogo!</p></div>
      </div>`,
    actions: [{ label: '✓ Entendi!', cls: 'pay', onclick: `window._gameCtrl.closeModal()` }],
  });
}

/* -------- Initial render -------- */

document.body.setAttribute('data-phase', 'setup');
setupView.render();
