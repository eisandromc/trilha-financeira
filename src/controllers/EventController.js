import { FORTUNE_CARDS } from '../data/cards.data.js';
import { JOBS } from '../data/jobs.data.js';
import { FINANCIAL_QUESTIONS, ACHIEVEMENT_RULES } from '../data/questions.data.js';

function fmt(v) { return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR'); }
function n(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }

export class EventController {
  #state;
  #bus;
  #payment;
  #onNextTurn;

  constructor(state, bus, paymentController, onNextTurn) {
    this.#state = state;
    this.#bus = bus;
    this.#payment = paymentController;
    this.#onNextTurn = onNextTurn;
  }

  /* ---- Carta de sorte/azar ---- */

  drawFortuneCard(player, cellName) {
    const card = FORTUNE_CARDS[Math.floor(Math.random() * FORTUNE_CARDS.length)];
    const isGood = card.type === 'good';
    const bus = this.#bus;

    bus.emit('modal:open', {
      title: `🎴 CARTA DE ${cellName.toUpperCase()}`,
      body: `
        <div class="draw-card-anim">
          <div class="draw-card" id="drawCard">
            <div class="draw-card-face draw-card-back">
              <div class="icon">🎴</div>
              <div class="label">SORTE / AZAR</div>
              <div style="font-size:11px;opacity:.8;margin-top:8px">Clique para virar!</div>
            </div>
            <div class="draw-card-face draw-card-front">
              <div class="icon">${card.icon}</div>
              <div class="title">${card.title}</div>
              <div class="text">${card.text}</div>
              <div class="value ${isGood ? 'good' : 'bad'}">
                ${isGood ? '+' : ''}${fmt(card.value)}
              </div>
            </div>
          </div>
        </div>`,
      actions: [{
        label: '🎴 Virar Carta',
        cls: 'pay',
        onclick: `window._gameCtrl.flipFortuneCard(${player.id}, ${JSON.stringify(card).replace(/"/g, '&quot;')}, ${isGood})`,
      }],
    });
  }

  flipFortuneCard(player, card, isGood) {
    const cardEl = document.getElementById('drawCard');
    if (cardEl) cardEl.classList.add('flipped');

    setTimeout(() => {
      const cost = Math.abs(card.value);
      if (isGood) {
        player.balance += cost;
        this.#bus.emit('log:add', { msg: `⭐ ${player.name}: ${card.title} (+${fmt(cost)})`, type: 'good' });
      } else {
        if (n(player.balance) >= cost) {
          player.balance -= cost;
          this.#bus.emit('log:add', { msg: `😱 ${player.name}: ${card.title} (-${fmt(cost)})`, type: 'bad' });
        } else {
          const espaco = n(player.cardLimit) - n(player.cardBill);
          if (espaco >= cost) {
            player.cardBill += cost;
            player.cardCurrentBills.push({ icon: card.icon, name: card.title, value: cost });
            this.#bus.emit('log:add', { msg: `💳 ${player.name}: ${card.title} foi para o cartão (-${fmt(cost)})`, type: 'bad' });
          } else {
            player.loan += cost;
            this.#bus.emit('log:add', { msg: `🏦 ${player.name}: ${card.title} virou empréstimo (-${fmt(cost)})`, type: 'bad' });
          }
        }
      }
      this.#bus.emit('player:updated', { playerId: player.id });

      const modalActions = document.getElementById('modal-actions');
      if (modalActions) {
        modalActions.innerHTML = `
          <button class="action-btn action-btn--pay" onclick="window._gameCtrl.afterFortuneCard(${player.id})">
            ${isGood ? '🎉 Pegar!' : '✓ Continuar'}
          </button>`;
      }
    }, 1000);
  }

  afterFortuneCard(playerId) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#bus.emit('modal:close', {});
    if (this.#payment.checkBankruptcy(player)) {
      this.#triggerBankruptcy(player);
    } else {
      this.#onNextTurn();
    }
  }

  /* ---- Emprego ---- */

  showJobModal(player) {
    const jobsHtml = JOBS.map((j, i) => `
      <div class="job-card" onclick="window._gameCtrl.pickJob(${player.id}, ${i})">
        <div class="job-card__icon">${j.icon}</div>
        <div class="job-card__name">${j.name}</div>
        <div class="job-card__salary">${fmt(j.salary)}/mês</div>
      </div>`).join('');

    this.#bus.emit('modal:open', {
      title: '💼 AGÊNCIA DE EMPREGOS',
      body: `
        <div class="modal-card">
          <p><b>${player.name}</b>, escolha sua profissão!</p>
          <p class="modal-card__hint">A profissão define seu salário mensal (pago no fechamento do mês).</p>
          <div class="job-grid">${jobsHtml}</div>
        </div>`,
      actions: [{ label: 'Não aceitar nenhum', cls: 'skip', onclick: `window._gameCtrl.skipAndNext()` }],
    });
  }

  pickJob(player, jobIndex) {
    const j = JOBS[jobIndex];
    player.job = j.name;
    player.jobIcon = j.icon;
    player.income = j.salary;
    player.isEmployed = true;
    this.#bus.emit('log:add', { msg: `💼 ${player.name} é agora ${j.name}! Salário: ${fmt(j.salary)}/mês`, type: 'good' });
    this.#bus.emit('toast', { msg: `Contratado como ${j.name}!` });
    this.#bus.emit('modal:close', {});
    this.#bus.emit('player:updated', { playerId: player.id });
    this.#onNextTurn();
  }

  /* ---- Promoção ---- */

  handlePromotion(player) {
    const inc = 200 + n(player.jobLevel) * 100;
    player.income += inc;
    player.jobLevel = (player.jobLevel || 0) + 1;
    player.promotions = (player.promotions || 0) + 1;

    this.#bus.emit('modal:open', {
      title: '📈 PROMOÇÃO!',
      body: `
        <div class="modal-card modal-card--success">
          <div class="modal-card__icon">🎉</div>
          <p><b>${player.name}</b> foi promovido(a)!</p>
          <p>Aumento de salário: <b>+${fmt(inc)}/mês</b></p>
          <p>Novo salário: <b>${fmt(player.income)}/mês</b></p>
          <p class="modal-card__hint">Nível ${player.jobLevel} | ${player.promotions} promoção(ões)</p>
        </div>`,
      actions: [{ label: '🎉 Aceitar Promoção!', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
    this.#bus.emit('log:add', { msg: `📈 ${player.name} foi promovido! +${fmt(inc)}/mês`, type: 'good' });
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  /* ---- Demissão / Rebaixamento ---- */

  handleUnemployment(player) {
    player.job = 'Desempregado';
    player.jobIcon = '🤷';
    player.income = 0;
    player.isEmployed = false;
    player.jobLevel = 0;

    this.#bus.emit('modal:open', {
      title: '📉 DEMISSÃO!',
      body: `
        <div class="modal-card modal-card--danger">
          <div class="modal-card__icon">😢</div>
          <p><b>${player.name}</b> foi demitido(a)!</p>
          <p>Você perdeu seu emprego e ficará sem salário no próximo mês.</p>
          <p class="modal-card__hint">Passe pela casa "Emprego" para se recolocar.</p>
        </div>`,
      actions: [{ label: '✓ Entendido', cls: 'skip', onclick: `window._gameCtrl.skipAndNext()` }],
    });
    this.#bus.emit('log:add', { msg: `📉 ${player.name} foi demitido!`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  handleDemotion(player) {
    if (n(player.jobLevel) <= 0 || !player.isEmployed) {
      this.handleUnemployment(player);
      return;
    }
    const reduction = 150;
    player.income = Math.max(0, n(player.income) - reduction);
    player.jobLevel = Math.max(0, n(player.jobLevel) - 1);

    this.#bus.emit('modal:open', {
      title: '⬇️ REBAIXAMENTO!',
      body: `
        <div class="modal-card modal-card--warn">
          <div class="modal-card__icon">😬</div>
          <p><b>${player.name}</b> foi rebaixado(a)!</p>
          <p>Redução de salário: <b>-${fmt(reduction)}/mês</b></p>
          <p>Novo salário: <b>${fmt(player.income)}/mês</b></p>
        </div>`,
      actions: [{ label: '✓ Continuar', cls: 'skip', onclick: `window._gameCtrl.skipAndNext()` }],
    });
    this.#bus.emit('log:add', { msg: `⬇️ ${player.name} rebaixado! -${fmt(reduction)}/mês`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  handleJobChange(player) {
    this.showJobModal(player);
  }

  /* ---- Férias ---- */

  handleVacation(player) {
    player.vacationShield = (player.vacationShield || 0) + 1;
    player.vacations = (player.vacations || 0) + 1;
    player.onVacation = true;

    let bonus = 0;
    if (player.isEmployed && n(player.income) > 0) {
      bonus = Math.round(n(player.income) * 0.3);
      player.balance += bonus;
    }

    this.#bus.emit('modal:open', {
      title: '🏖️ FÉRIAS!',
      body: `
        <div class="modal-card modal-card--info">
          <div class="modal-card__icon">🏖️</div>
          <p><b>${player.name}</b> tirou férias merecidas!</p>
          ${bonus > 0 ? `<p>Bônus de férias: <b>+${fmt(bonus)}</b></p>` : ''}
          <p class="modal-card__hint">🛡️ Você está protegido de eventos negativos neste turno.</p>
        </div>`,
      actions: [{ label: '🏖️ Aproveitar as Férias!', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
    this.#bus.emit('log:add', { msg: `🏖️ ${player.name} nas férias! Proteção ativa.`, type: 'good' });
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  /* ---- Doação ---- */

  handleDonation(player) {
    const valor = 50;
    if (n(player.balance) >= valor) {
      this.#bus.emit('modal:open', {
        title: '🤝 DOAÇÃO SOLIDÁRIA',
        body: `
          <div class="modal-card">
            <div class="modal-card__icon">🤝</div>
            <p>Há uma campanha solidária acontecendo.</p>
            <p>Doar <b>${fmt(valor)}</b> para ajudar?</p>
            <p class="modal-card__hint">Você ganha +R$30 de bônus de carma! 💚</p>
          </div>`,
        actions: [
          { label: '💚 Doar e ganhar bônus', cls: 'pay', onclick: `window._gameCtrl.confirmDonation(${player.id})` },
          { label: 'Não doar agora', cls: 'skip', onclick: `window._gameCtrl.skipAndNext()` },
        ],
      });
    } else {
      this.#bus.emit('modal:open', {
        title: '🤝 DOAÇÃO SOLIDÁRIA',
        body: `<div class="modal-card"><p>Você passou pela campanha mas está sem saldo para doar agora.</p></div>`,
        actions: [{ label: 'Continuar', cls: 'skip', onclick: `window._gameCtrl.skipAndNext()` }],
      });
    }
  }

  confirmDonation(player) {
    player.balance -= 50;
    player.balance += 30;
    this.#bus.emit('log:add', { msg: `🤝 ${player.name} doou R$50 e ganhou R$30 de carma`, type: 'good' });
    this.#bus.emit('toast', { msg: 'Doação realizada!' });
    this.#bus.emit('modal:close', {});
    this.#bus.emit('player:updated', { playerId: player.id });
    this.#onNextTurn();
  }

  /* ---- Pergunta financeira ---- */

  handleQuestion(player) {
    const q = FINANCIAL_QUESTIONS[Math.floor(Math.random() * FINANCIAL_QUESTIONS.length)];
    const reward = n(this.#state.teacherRules?.questionReward) || 200;

    const optionsHtml = q.options.map((opt, i) => `
      <button class="question-opt" onclick="window._gameCtrl.answerQuestion(${player.id}, ${i}, ${q.answer}, '${encodeURIComponent(q.explain)}', ${reward})">
        ${opt}
      </button>`).join('');

    this.#bus.emit('modal:open', {
      title: '🧠 PERGUNTA FINANCEIRA',
      body: `
        <div class="modal-card">
          <p class="question-text"><b>${q.q}</b></p>
          <div class="question-options">${optionsHtml}</div>
        </div>`,
      actions: [],
      persistent: true,
    });
  }

  answerQuestion(player, chosen, correct, explainEncoded, reward) {
    const explain = decodeURIComponent(explainEncoded);
    const isCorrect = chosen === correct;

    if (isCorrect) {
      player.balance += reward;
      player.correctAnswers = (player.correctAnswers || 0) + 1;
      this.#bus.emit('log:add', { msg: `🧠 ${player.name} respondeu certo! +${fmt(reward)}`, type: 'good' });
    } else {
      player.wrongAnswers = (player.wrongAnswers || 0) + 1;
      this.#bus.emit('log:add', { msg: `🧠 ${player.name} errou a pergunta.`, type: 'bad' });
    }

    this.#bus.emit('modal:open', {
      title: isCorrect ? '✅ CORRETO!' : '❌ INCORRETO',
      body: `
        <div class="modal-card modal-card--${isCorrect ? 'success' : 'danger'}">
          <div class="modal-card__icon">${isCorrect ? '🎉' : '😕'}</div>
          ${isCorrect ? `<p>Você ganhou <b>+${fmt(reward)}</b>!</p>` : `<p>Não foi dessa vez.</p>`}
          <p class="modal-card__explain">💡 ${explain}</p>
        </div>`,
      actions: [{ label: 'Continuar', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  /* ---- Conquistas ---- */

  checkAchievements(player) {
    if (!player.achievements) player.achievements = [];
    ACHIEVEMENT_RULES.forEach(rule => {
      if (!player.achievements.includes(rule.id) && rule.test(player, this.#state)) {
        player.achievements.push(rule.id);
        this.#bus.emit('log:add', { msg: `🏅 ${player.name} conquistou: ${rule.icon} ${rule.name}!`, type: 'good' });
        this.#bus.emit('toast', { msg: `🏅 Conquista: ${rule.name}!` });
      }
    });
  }

  /* ---- Helpers ---- */

  #triggerBankruptcy(player) {
    const result = this.#payment.handleBankruptcyAttempt(player);
    if (result === 'recovered') {
      this.#bus.emit('players:render', {});
      this.#bus.emit('board:render', {});
      return;
    }
    this.#bus.emit('modal:open', {
      title: '💀 FALÊNCIA',
      body: `
        <div class="modal-card modal-card--danger">
          <div class="modal-card__icon" style="font-size:60px">😭</div>
          <p class="modal-card__title"><b>${player.name} quebrou!</b></p>
          <p>Sem saldo, sem investimentos e ainda devendo. ${player.pawn.icon} sai do jogo.</p>
          <p class="modal-card__hint">Use isso como aprendizado: cuidado com cartão e empréstimos!</p>
        </div>`,
      actions: [{ label: 'Continuar partida', cls: 'pay', onclick: `window._gameCtrl.onBankruptcyContinue()` }],
      persistent: true,
    });
    this.#bus.emit('player:updated', { playerId: player.id });
  }
}
