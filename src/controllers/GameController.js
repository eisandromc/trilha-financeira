import { VEHICLES } from '../data/vehicles.data.js';
import { MESES } from '../data/questions.data.js';

function fmt(v) { return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR'); }
function n(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }
function roll() { return Math.floor(Math.random() * 6) + 1; }

export class GameController {
  #state;
  #bus;
  #payment;
  #events;
  #isRolling = false;

  constructor(state, bus, paymentController, eventController) {
    this.#state = state;
    this.#bus = bus;
    this.#payment = paymentController;
    this.#events = eventController;

    window._gameCtrl = this;
  }

  /* ---- Inicialização ---- */

  init() {
    this.#bus.on('dice:roll', () => this.rollDice());
    this.#bus.on('turn:next', () => this.nextTurn());
  }

  /* ---- Dados e Movimento ---- */

  rollDice() {
    if (this.#isRolling) return;
    const state = this.#state;
    const p = state.currentPlayer;
    if (!p || p.bankrupt) return;

    this.#isRolling = true;
    this.#bus.emit('dice:disabled', { disabled: true });

    const v = p.vehicle;
    const d1 = document.getElementById('die1');
    const d2 = document.getElementById('die2');

    if (d1) d1.classList.add('rolling');
    if (d2 && this.#getDiceCount() === 2) d2.classList.add('rolling');

    const intvl = setInterval(() => {
      if (d1) d1.textContent = roll();
      if (d2 && this.#getDiceCount() === 2) d2.textContent = roll();
    }, 80);

    setTimeout(() => {
      clearInterval(intvl);
      if (d1) d1.classList.remove('rolling');
      if (d2) d2.classList.remove('rolling');

      let steps = 0;

      if (v === 'pe') {
        steps = roll();
        if (d1) d1.textContent = steps;
        this.#bus.emit('log:add', { msg: `🎲 ${p.name} rolou ${steps} (a pé)`, type: 'info' });
      } else if (v === 'onibus') {
        if (n(p.balance) < 5) {
          this.#bus.emit('toast', { msg: 'Saldo insuficiente para ônibus!', bad: true });
          this.#finishRoll();
          return;
        }
        p.balance -= 5;
        state.spending.transporte += 5;
        steps = 4;
        if (d1) d1.textContent = '🚌';
        this.#bus.emit('log:add', { msg: `🚌 ${p.name} pegou ônibus (-R$5)`, type: 'info' });
      } else if (v === 'moto') {
        const r1 = roll(), r2 = roll();
        steps = Math.max(r1, r2);
        if (d1) d1.textContent = r1;
        if (d2) d2.textContent = r2;
        this.#bus.emit('log:add', { msg: `🏍️ ${p.name} rolou ${r1} e ${r2}, anda ${steps}`, type: 'info' });
      } else if (v === 'carro') {
        const r1 = roll(), r2 = roll();
        steps = r1 + r2;
        if (d1) d1.textContent = r1;
        if (d2) d2.textContent = r2;
        this.#bus.emit('log:add', { msg: `🚗 ${p.name} rolou ${r1}+${r2}=${steps}`, type: 'info' });
      } else if (v === 'aviao') {
        this.#pickTeleport(p);
        return;
      }

      this.#bus.emit('players:render', {});
      this.#movePlayer(p, steps);
    }, 900);
  }

  #getDiceCount() {
    const v = this.#state.currentPlayer?.vehicle || 'pe';
    return (v === 'moto' || v === 'carro') ? 2 : 1;
  }

  #finishRoll() {
    this.#isRolling = false;
    this.#bus.emit('dice:disabled', { disabled: false });
  }

  #pickTeleport(player) {
    const target = prompt(`✈️ TELEPORTE\n${player.name}, digite o número da casa (0-${this.#state.board.size - 1}):`);
    const idx = parseInt(target);
    if (isNaN(idx) || idx < 0 || idx >= this.#state.board.size) {
      this.#bus.emit('toast', { msg: 'Casa inválida!', bad: true });
      this.#finishRoll();
      return;
    }
    player.position = idx;
    player.vehicle = 'pe';
    this.#bus.emit('log:add', { msg: `✈️ ${player.name} teleportou para casa ${idx}`, type: 'info' });
    this.#bus.emit('board:render', {});
    this.#bus.emit('players:render', {});
    setTimeout(() => this.#triggerCell(player, player.position), 500);
  }

  #movePlayer(player, steps) {
    let count = 0;
    const intvl = setInterval(() => {
      player.position = (player.position + 1) % this.#state.board.size;
      if (player.position === 0) {
        this.#handlePassStart(player);
      }
      this.#bus.emit('pawns:update', {});
      count++;
      if (count >= steps) {
        clearInterval(intvl);
        this.#bus.emit('players:render', {});
        setTimeout(() => this.#triggerCell(player, player.position), 400);
      }
    }, 250);
  }

  /* ---- Passar pelo início ---- */

  #handlePassStart(player) {
    player.weeksPassed++;
    const weekInMonth = player.weeksPassed % 4;

    this.#payment.processWeeklyPassStart(player);

    if (weekInMonth === 0) {
      setTimeout(() => this.#showMonthEndModal(player), 500);
    } else {
      this.#bus.emit('log:add', { msg: `📅 ${player.name} avançou para semana ${weekInMonth + 1}/4`, type: 'info' });
    }
  }

  /* ---- Fim de mês ---- */

  #showMonthEndModal(player) {
    const state = this.#state;
    const totalContas = n(player.currentBills.luz) + n(player.currentBills.agua) + n(player.currentBills.internet);
    const fatura = n(player.cardBill);
    const jurosEmprestimo = n(player.loan) * n(player.loanRate);
    const salario = n(player.income);
    const oldMonth = state.month;

    const cardRate = Math.round(n(state.teacherRules?.cardInterest || 0.15) * 100);

    this.#bus.emit('modal:open', {
      title: `📅 FECHAMENTO — ${MESES[oldMonth].toUpperCase()}`,
      body: `
        <div class="modal-card">
          <p><b>${player.name}</b>, fim do mês de <b>${MESES[oldMonth]}</b>!</p>
          <table class="bill-table">
            <thead><tr><th>📋 Item</th><th>Valor</th></tr></thead>
            <tbody>
              ${salario > 0
                ? `<tr><td>💼 Salário (${player.job})</td><td class="bill-table__amt bill-table__amt--good">+${fmt(salario)}</td></tr>`
                : `<tr><td>💼 Salário</td><td class="bill-table__amt">— (desempregado)</td></tr>`}
              <tr><td>💡 Conta de Luz</td><td class="bill-table__amt">-${fmt(player.currentBills.luz)}</td></tr>
              <tr><td>💧 Conta de Água</td><td class="bill-table__amt">-${fmt(player.currentBills.agua)}</td></tr>
              <tr><td>📶 Internet</td><td class="bill-table__amt">-${fmt(player.currentBills.internet)}</td></tr>
              <tr><td>💳 Fatura do Cartão</td><td class="bill-table__amt">-${fmt(fatura)}</td></tr>
              ${jurosEmprestimo > 0
                ? `<tr><td>📋 Juros empréstimo</td><td class="bill-table__amt">+${fmt(jurosEmprestimo)} na dívida</td></tr>`
                : ''}
            </tbody>
            <tfoot>
              <tr><td>Saldo atual: ${fmt(player.balance)}</td><td class="bill-table__amt">Pagar: ${fmt(totalContas + fatura)}</td></tr>
            </tfoot>
          </table>
        </div>`,
      actions: [
        { label: '✅ Receber salário e pagar tudo', cls: 'pay', onclick: `window._gameCtrl.confirmMonthEnd(${player.id}, 'full')` },
        { label: `💳 Pagar mínimo do cartão (20% + juros ${cardRate}%)`, cls: 'loan', onclick: `window._gameCtrl.confirmMonthEnd(${player.id}, 'minimum')` },
      ],
      persistent: true,
    });
  }

  confirmMonthEnd(playerId, mode) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#bus.emit('modal:close', {});

    const { checkBankruptcy } = this.#payment.processMonthEnd(player, mode, MESES);
    this.#events.checkAchievements(player);
    this.#bus.emit('players:render', {});
    this.#bus.emit('calendar:update', {});

    if (checkBankruptcy) {
      this.#payment.handleBankruptcyAttempt(player);
      if (player.bankrupt) {
        this.#bus.emit('players:render', {});
        this.nextTurn();
        return;
      }
    }
    setTimeout(() => this.#triggerCell(player, player.position), 300);
  }

  /* ---- Acionar casa ---- */

  #triggerCell(player, idx) {
    const state = this.#state;
    const cell = state.board.getCell(idx);

    document.querySelectorAll('.cell').forEach(c => c.classList.remove('highlight'));
    const [row, col] = state.board.getPosition(idx);
    document.querySelectorAll('#board .cell').forEach(c => {
      if (c.style.gridRow == row && c.style.gridColumn == col) c.classList.add('highlight');
    });

    this.#finishRoll();

    if (cell.type === 'corner-start') {
      this.#showCellInfo(player, cell, 'Você passou pelo início e ganhou uma nova semana!', () => this.nextTurn());
    } else if (cell.type === 'corner-tax') {
      this.#handleIncomeTax(player);
    } else if (cell.type === 'corner') {
      this.#handleCorner(player, cell.action);
    } else if (cell.type === 'bill') {
      this.#handleBillAccumulation(player, cell);
    } else if (cell.action) {
      this.#handleEvent(player, cell.action, cell);
    } else {
      this.#showPurchaseModal(player, cell);
    }
  }

  #handleBillAccumulation(player, cell) {
    player.currentBills[cell.billKey] += cell.billAmt;
    const total = n(player.currentBills.luz) + n(player.currentBills.agua) + n(player.currentBills.internet);
    this.#bus.emit('log:add', { msg: `${cell.icon} ${player.name} acumulou ${fmt(cell.billAmt)} na ${cell.name.toLowerCase()}`, type: 'info' });

    this.#bus.emit('modal:open', {
      title: `${cell.icon} ${cell.name.toUpperCase()}`,
      body: `
        <div class="modal-card">
          <span class="cat-tag cat-tag--bill">CONTA MENSAL</span>
          <div class="modal-card__icon">${cell.icon}</div>
          <p><b>${cell.desc}</b></p>
          <p>Consumo da semana: <b>+${fmt(cell.billAmt)}</b></p>
          <div class="info-box info-box--bill">
            <p>💡 Esta conta <b>NÃO</b> desconta agora!</p>
            <p>Será paga no fim do mês.</p>
            <p>Total acumulado este mês: <b>${fmt(total)}</b></p>
          </div>
        </div>`,
      actions: [{ label: 'Continuar', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
  }

  #handleIncomeTax(player) {
    const tax = this.#payment.calculateIncomeTax(player);
    const net = n(player.balance) + n(player.investment);

    this.#bus.emit('modal:open', {
      title: '🧾 IMPOSTO DE RENDA',
      body: `
        <div class="modal-card modal-card--${tax > 0 ? 'warn' : 'success'}">
          <span class="cat-tag cat-tag--tax">RECEITA FEDERAL</span>
          <div class="modal-card__icon">🧾</div>
          <p><b>${player.name}</b>, hora da declaração!</p>
          <p>Seu patrimônio: <b>${fmt(net)}</b></p>
          <p>Faixa isenta: <b>R$ 2.000</b></p>
          <div class="big-price big-price--${tax > 0 ? 'bad' : 'good'}">${tax > 0 ? '-' : ''}${fmt(tax)}</div>
          ${tax === 0 ? '<p class="modal-card__success">✓ Isento! Você não paga imposto.</p>' : ''}
        </div>`,
      actions: tax > 0
        ? [{ label: '💸 Pagar (PIX)', cls: 'pay', onclick: `window._gameCtrl.payTax(${player.id}, ${tax})` }]
        : [{ label: 'Continuar', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
  }

  payTax(playerId, tax) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#payment.payIncomeTax(player, tax);
    this.#bus.emit('modal:close', {});
    if (this.#payment.checkBankruptcy(player)) {
      this.#payment.handleBankruptcyAttempt(player);
    }
    this.#bus.emit('players:render', {});
    this.nextTurn();
  }

  #handleCorner(player, action) {
    const state = this.#state;
    if (action === 'mirror') {
      const sp = state.spending;
      const totalSpent = n(sp.necessidade) + n(sp.desejo);
      const needPct = totalSpent ? Math.round(n(sp.necessidade) / totalSpent * 100) : 0;
      const wantPct = totalSpent ? Math.round(n(sp.desejo) / totalSpent * 100) : 0;

      this.#bus.emit('modal:open', {
        title: '🪞 ESPELHO FINANCEIRO',
        body: `
          <div class="modal-card">
            <p><b>${player.name}</b>, hora de refletir sobre os gastos da turma:</p>
            <div class="mirror-stats">
              <div class="mirror-stat">🔴 <b>Necessidade:</b> ${needPct}% (${fmt(sp.necessidade)})</div>
              <div class="mirror-stat">🟠 <b>Desejo:</b> ${wantPct}% (${fmt(sp.desejo)})</div>
              <div class="mirror-stat">🟤 <b>Transporte:</b> ${fmt(sp.transporte)}</div>
              <div class="mirror-stat">🔵 <b>Contas:</b> ${fmt(sp.contas)}</div>
              <div class="mirror-stat">🔥 <b>Juros:</b> ${fmt(sp.juros)}</div>
            </div>
            ${wantPct > 50
              ? '<p class="modal-card__warn">⚠️ Muito dinheiro em desejos!</p>'
              : '<p class="modal-card__success">✓ Bom equilíbrio!</p>'}
          </div>`,
        actions: [{ label: 'Refletir e Continuar', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
      });
    } else if (action === 'invest') {
      this.openInvestModal(player, true);
    }
  }

  #handleEvent(player, action, cell) {
    if (player.vacationShield > 0 && ['fortune', 'unemployment', 'demotion'].includes(action)) {
      player.vacationShield--;
      this.#bus.emit('log:add', { msg: `🛡️ ${player.name} estava protegido pelas férias!`, type: 'good' });
      this.#bus.emit('toast', { msg: '🛡️ Proteção de férias ativada!' });
      this.nextTurn();
      return;
    }

    switch (action) {
      case 'fortune':    this.#events.drawFortuneCard(player, cell.name); break;
      case 'job':        this.#events.showJobModal(player); break;
      case 'jobChange':  this.#events.handleJobChange(player); break;
      case 'promotion':  this.#events.handlePromotion(player); break;
      case 'unemployment': this.#events.handleUnemployment(player); break;
      case 'demotion':   this.#events.handleDemotion(player); break;
      case 'vacation':   this.#events.handleVacation(player); break;
      case 'donate':     this.#events.handleDonation(player); break;
      case 'question':   this.#events.handleQuestion(player); break;
      default: this.nextTurn();
    }
  }

  /* ---- Compras ---- */

  #showPurchaseModal(player, cell) {
    const state = this.#state;
    const realPrice = Math.round((cell.price || 0) * state.inflacao);
    const pixPrice = Math.round(realPrice * 0.9);
    const catColor = {
      necessidade: 'var(--cell-need)',
      desejo: 'var(--cell-want)',
      transporte: 'var(--cell-transport)',
    }[cell.cat] || 'var(--color-primary)';

    const canPix = n(player.balance) >= pixPrice;
    const canCard = this.#payment.canPayCard(player, realPrice);
    const canLoan = this.#payment.canOfferLoan(player, realPrice);

    this.#bus.emit('modal:open', {
      title: '🛍️ COMPRA',
      body: `
        <div class="modal-card" style="border-color:${catColor}">
          <span class="cat-tag" style="background:${catColor}">${(cell.cat || '').toUpperCase()}</span>
          <div class="modal-card__icon">${cell.icon}</div>
          <p class="modal-card__item-name"><b>${cell.name}</b></p>
          ${cell.desc ? `<p class="modal-card__hint">"${cell.desc}"</p>` : ''}
          <div class="big-price">${fmt(realPrice)}</div>
          <p class="modal-card__hint">Como deseja pagar?</p>

          <div class="pay-options">
            <div class="pay-option pay-option--pix ${!canPix ? 'pay-option--disabled' : ''}"
                 ${canPix ? `onclick="window._gameCtrl.onBuyPix(${player.id}, ${pixPrice}, '${encodeURIComponent(cell.name)}', '${cell.cat}', '${encodeURIComponent(cell.icon)}', ${realPrice})"` : ''}>
              <span class="pay-option__icon">⚡</span>
              <div class="pay-option__main">
                <div class="pay-option__title">PIX (10% OFF!)</div>
                <div class="pay-option__desc">${!canPix ? '— sem saldo' : 'Débito imediato'}</div>
              </div>
              <div class="pay-option__price">${fmt(pixPrice)}</div>
            </div>

            <div class="pay-option pay-option--card ${!canCard ? 'pay-option--disabled' : ''}"
                 ${canCard ? `onclick="window._gameCtrl.onBuyCard(${player.id}, ${realPrice}, '${encodeURIComponent(cell.name)}', '${cell.cat}', '${encodeURIComponent(cell.icon)}')"` : ''}>
              <span class="pay-option__icon">💳</span>
              <div class="pay-option__main">
                <div class="pay-option__title">Cartão de Crédito</div>
                <div class="pay-option__desc">${canCard ? `Limite: ${fmt(n(player.cardLimit) - n(player.cardBill))}` : '❌ Sem limite'}</div>
              </div>
              <div class="pay-option__price">${fmt(realPrice)}</div>
            </div>

            ${canLoan ? `
            <div class="pay-option pay-option--loan"
                 onclick="window._gameCtrl.onBuyLoan(${player.id}, ${realPrice}, '${encodeURIComponent(cell.name)}', '${cell.cat}', '${encodeURIComponent(cell.icon)}')">
              <span class="pay-option__icon">🏦</span>
              <div class="pay-option__main">
                <div class="pay-option__title">Pegar Empréstimo</div>
                <div class="pay-option__desc">Juros conforme regra do professor</div>
              </div>
              <div class="pay-option__price">+${fmt(realPrice)}</div>
            </div>` : ''}

            <div class="pay-option pay-option--skip" onclick="window._gameCtrl.skipAndNext()">
              <span class="pay-option__icon">❌</span>
              <div class="pay-option__main">
                <div class="pay-option__title">Não comprar</div>
                <div class="pay-option__desc">Passar a vez sem gastar</div>
              </div>
            </div>
          </div>
        </div>`,
      actions: [],
    });
  }

  onBuyPix(playerId, pixPrice, nameEnc, cat, iconEnc) {
    const player = this.#state.players.find(p => p.id === playerId);
    const ok = this.#payment.payPix(player, pixPrice / 0.9, decodeURIComponent(nameEnc), cat);
    if (!ok) return;
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
    if (this.#payment.checkBankruptcy(player)) this.#payment.handleBankruptcyAttempt(player);
    else this.nextTurn();
  }

  onBuyCard(playerId, price, nameEnc, cat, iconEnc) {
    const player = this.#state.players.find(p => p.id === playerId);
    const ok = this.#payment.payCard(player, price, decodeURIComponent(nameEnc), cat, decodeURIComponent(iconEnc));
    if (!ok) return;
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
    this.nextTurn();
  }

  onBuyLoan(playerId, price, nameEnc, cat, iconEnc) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#payment.payLoan(player, price, decodeURIComponent(nameEnc), cat);
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
    this.nextTurn();
  }

  /* ---- Próximo turno ---- */

  nextTurn() {
    const state = this.#state;
    const alive = state.players.filter(p => !p.bankrupt);

    if (alive.length <= 1) {
      if (alive.length === 1) this.#showWinner(alive[0]);
      else this.#bus.emit('log:add', { msg: '🏁 Todos faliram! Fim de jogo.', type: 'bad' });
      return;
    }

    if (state.elapsedMonths() >= n(state.teacherRules.maxMonths) && n(state.teacherRules.maxMonths) > 0) {
      this.#endByTime();
      return;
    }

    state.nextPlayer();
    const np = state.currentPlayer;

    document.querySelectorAll('.cell').forEach(c => c.classList.remove('highlight'));
    this.#bus.emit('board:render', {});
    this.#bus.emit('players:render', {});
    this.#bus.emit('calendar:update', {});
    this.#bus.emit('log:add', { msg: `▶ Vez de ${np.name} ${np.pawn.icon}`, type: 'info' });
  }

  skipAndNext() {
    this.#bus.emit('modal:close', {});
    this.nextTurn();
  }

  onBankruptcyContinue() {
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
    this.nextTurn();
  }

  #showWinner(player) {
    this.#bus.emit('modal:open', {
      title: '🏆 VENCEDOR!',
      body: `
        <div class="modal-card modal-card--winner">
          <div class="modal-card__trophy">🏆</div>
          <p class="modal-card__winner-name">${player.name} venceu!</p>
          <div class="modal-card__pawn">${player.pawn.icon}</div>
          <p>Foi o último jogador em pé. Parabéns!</p>
          <div class="big-price">${fmt(n(player.balance) + n(player.investment) - n(player.cardBill) - n(player.loan))}</div>
          <p class="modal-card__hint">Patrimônio líquido final</p>
        </div>`,
      actions: [{ label: 'Nova Partida', cls: 'pay', onclick: 'location.reload()' }],
      persistent: true,
    });
    this.#bus.emit('game:ended', { winner: player });
  }

  #endByTime() {
    this.#bus.emit('game:ended', { reason: 'Tempo esgotado' });
    const sorted = [...this.#state.players].filter(p => !p.bankrupt)
      .sort((a, b) => b.netWorth() - a.netWorth());
    this.#showWinner(sorted[0]);
  }

  /* ---- Ações bancárias abertas ---- */

  openLoanModal(playerId) {
    const player = this.#state.players.find(p => p.id === playerId) || this.#state.currentPlayer;
    this.#bus.emit('modal:open', {
      title: '🏦 EMPRÉSTIMO BANCÁRIO',
      body: `
        <div class="modal-card">
          <p><b>${player.name}</b>, peça um empréstimo!</p>
          <p class="modal-card__hint">⚠️ Juros mensais conforme regra ativa do professor</p>
          <p>Empréstimo atual: <b>${fmt(player.loan)}</b></p>
          <input type="number" id="loanAmt" class="modal-input" placeholder="Quanto deseja pegar?" min="50" max="5000">
        </div>`,
      actions: [
        { label: '💵 Confirmar', cls: 'loan', onclick: `window._gameCtrl.confirmLoan(${player.id})` },
        { label: 'Cancelar', cls: 'skip', onclick: `window._gameCtrl.closeModal()` },
      ],
    });
  }

  confirmLoan(playerId) {
    const player = this.#state.players.find(p => p.id === playerId);
    const amt = parseFloat(document.getElementById('loanAmt')?.value || 0);
    if (!this.#payment.takeLoan(player, amt)) {
      this.#bus.emit('toast', { msg: 'Valor entre R$50 e R$5000', bad: true });
      return;
    }
    this.#bus.emit('toast', { msg: `Empréstimo de ${fmt(amt)} aprovado!` });
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
  }

  openInvestModal(player, fromCorner = false) {
    player = player || this.#state.currentPlayer;
    this.#bus.emit('modal:open', {
      title: '📈 INVESTIMENTO',
      body: `
        <div class="modal-card">
          <p>Saldo: <b>${fmt(player.balance)}</b></p>
          <p>Investido: <b>${fmt(player.investment)}</b></p>
          <p class="modal-card__hint">Rendimento: <b>1,5% por semana</b> (~6%/mês)</p>
          <input type="number" id="invAmt" class="modal-input" placeholder="Quanto investir?" min="1" max="${player.balance}">
        </div>`,
      actions: [
        { label: '📈 Investir', cls: 'invest', onclick: `window._gameCtrl.confirmInvest(${player.id}, ${fromCorner})` },
        { label: 'Cancelar', cls: 'skip', onclick: `window._gameCtrl.${fromCorner ? 'skipAndNext' : 'closeModal'}()` },
      ],
    });
  }

  confirmInvest(playerId, fromCorner) {
    const player = this.#state.players.find(p => p.id === playerId);
    const amt = parseFloat(document.getElementById('invAmt')?.value || 0);
    if (!this.#payment.invest(player, amt, fromCorner)) return;
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
    if (fromCorner) this.nextTurn();
  }

  openPayLoanModal() {
    const player = this.#state.currentPlayer;
    if (!player || n(player.loan) <= 0) { this.#bus.emit('toast', { msg: 'Você não tem empréstimo!', bad: true }); return; }
    this.#bus.emit('modal:open', {
      title: '💵 QUITAR EMPRÉSTIMO',
      body: `
        <div class="modal-card">
          <p>Empréstimo em aberto: <b>${fmt(player.loan)}</b></p>
          <p>Saldo: <b>${fmt(player.balance)}</b></p>
          <input type="number" id="payLoanAmt" class="modal-input" placeholder="Quanto pagar?" min="1" max="${Math.min(player.balance, player.loan)}">
        </div>`,
      actions: [
        { label: '✓ Pagar Parcial', cls: 'pay', onclick: `window._gameCtrl.confirmRepayLoan(${player.id}, false)` },
        { label: 'Pagar Tudo', cls: 'pay', onclick: `window._gameCtrl.confirmRepayLoan(${player.id}, true)` },
        { label: 'Cancelar', cls: 'skip', onclick: `window._gameCtrl.closeModal()` },
      ],
    });
  }

  confirmRepayLoan(playerId, all) {
    const player = this.#state.players.find(p => p.id === playerId);
    if (all) {
      if (n(player.balance) < n(player.loan)) { this.#bus.emit('toast', { msg: 'Sem saldo para quitar!', bad: true }); return; }
      const total = player.loan;
      player.balance -= total;
      player.loan = 0;
      this.#bus.emit('log:add', { msg: `💵 ${player.name} QUITOU o empréstimo: -${fmt(total)}`, type: 'good' });
    } else {
      const amt = parseFloat(document.getElementById('payLoanAmt')?.value || 0);
      this.#payment.repayLoan(player, amt);
    }
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
  }

  openPayCardModal() {
    const player = this.#state.currentPlayer;
    if (!player || n(player.cardBill) <= 0) { this.#bus.emit('toast', { msg: 'Fatura zerada!', bad: true }); return; }
    this.#bus.emit('modal:open', {
      title: '💳 PAGAR FATURA',
      body: `
        <div class="modal-card">
          <p>Fatura: <b>${fmt(player.cardBill)}</b></p>
          <p>Saldo: <b>${fmt(player.balance)}</b></p>
          <p class="modal-card__warn">⚠️ Pagar antecipadamente libera limite e evita juros!</p>
        </div>`,
      actions: [
        { label: '✓ Pagar Total', cls: 'pay', onclick: `window._gameCtrl.confirmRepayCard(${player.id})` },
        { label: 'Cancelar', cls: 'skip', onclick: `window._gameCtrl.closeModal()` },
      ],
    });
  }

  confirmRepayCard(playerId) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#payment.repayCard(player);
    this.#bus.emit('modal:close', {});
    this.#bus.emit('players:render', {});
  }

  closeModal() {
    this.#bus.emit('modal:close', {});
  }

  /* ---- Helpers para células ---- */

  #showCellInfo(player, cell, extraText, onContinue) {
    this.#bus.emit('modal:open', {
      title: `${cell.icon} ${cell.name}`,
      body: `
        <div class="modal-card">
          <div class="modal-card__icon">${cell.icon}</div>
          <p><b>${cell.name}</b></p>
          ${cell.desc ? `<p class="modal-card__hint">"${cell.desc}"</p>` : ''}
          ${extraText ? `<p>${extraText}</p>` : ''}
        </div>`,
      actions: [{ label: 'Continuar', cls: 'pay', onclick: `window._gameCtrl.skipAndNext()` }],
    });
  }

  /* ---- EventController bridge methods ---- */

  flipFortuneCard(playerId, cardJson, isGood) {
    const player = this.#state.players.find(p => p.id === playerId);
    const card = typeof cardJson === 'string' ? JSON.parse(cardJson.replace(/&quot;/g, '"')) : cardJson;
    this.#events.flipFortuneCard(player, card, isGood);
  }

  afterFortuneCard(playerId) { this.#events.afterFortuneCard(playerId); }
  pickJob(playerId, jobIndex) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#events.pickJob(player, jobIndex);
  }
  answerQuestion(playerId, chosen, correct, explainEnc, reward) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#events.answerQuestion(player, chosen, correct, explainEnc, reward);
  }
  confirmDonation(playerId) {
    const player = this.#state.players.find(p => p.id === playerId);
    this.#events.confirmDonation(player);
  }
}
