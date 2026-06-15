import { BaseView } from './BaseView.js';
import { PillarCalculator } from '../models/PillarCalculator.js';

export class PlayerCardView extends BaseView {
  #state;
  #left;
  #right;
  #expandedCards = new Set();
  #lastBalance = new Map();   // player.id -> saldo do último render

  constructor(leftEl, rightEl, bus, state) {
    super(leftEl, bus);
    this.#left = leftEl;
    this.#right = rightEl;
    this.#state = state;

    this.bus.on('players:render', () => this.render());
    this.bus.on('player:updated', () => this.render());
    this.bus.on('turn:started', () => this.render());

    [leftEl, rightEl].forEach(el => {
      el.addEventListener('click', e => {
        const toggleBtn = e.target.closest('[data-toggle-card]');
        if (toggleBtn) this.#toggle(parseInt(toggleBtn.dataset.toggleCard));
      });
    });
  }

  render() {
    const state = this.#state;
    this.#left.innerHTML = '';
    this.#right.innerHTML = '';

    const n = state.players.length;
    const half = Math.ceil(n / 2);

    state.players.forEach((p, i) => {
      const card = this.#buildCard(p, i, state);
      (i < half ? this.#left : this.#right).appendChild(card);
      this.#applyMoneyFx(p, card);
    });
  }

  #buildCard(p, i, state) {
    const isActive = i === state.currentPlayerIdx;
    const isBankrupt = p.bankrupt;
    const isOpen = this.#expandedCards.has(p.id);
    const pillars = PillarCalculator.calculate(p, state.teacherRules);

    const bills = (p.currentBills.luz || 0) + (p.currentBills.agua || 0) + (p.currentBills.internet || 0);
    const net = p.netWorth();
    const limitUsed = p.cardLimit > 0 ? (p.cardBill / p.cardLimit) * 100 : 0;

    const card = document.createElement('div');
    card.className = 'player-card'
      + (isActive ? ' player-card--active' : '')
      + (isBankrupt ? ' player-card--bankrupt' : '');
    card.setAttribute('data-player-id', p.id);

    card.innerHTML = `
      <div class="player-card__head">
        <div class="player-card__pawn" style="--pawn-color:${p.pawn.color}">${p.pawn.icon}</div>
        <div class="player-card__info">
          <div class="player-card__name">${p.name}</div>
          <div class="player-card__job ${!p.isEmployed ? 'player-card__job--unemployed' : ''}">${p.jobIcon} ${p.job}</div>
        </div>
        ${isActive ? '<div class="player-card__turn-badge">▶ JOGANDO</div>' : ''}
      </div>

      <div class="player-card__stats">
        <div class="pc-stat">
          <span class="pc-stat__label">💰 Saldo</span>
          <span class="pc-stat__value">${this.fmt(p.balance)}</span>
        </div>
        ${p.reserve > 0 ? `
        <div class="pc-stat">
          <span class="pc-stat__label">🛡️ Reserva</span>
          <span class="pc-stat__value pc-stat__value--success">${this.fmt(p.reserve)}</span>
        </div>` : ''}
        <div class="pc-stat">
          <span class="pc-stat__label">📋 Empréstimo</span>
          <span class="pc-stat__value ${p.loan > 0 ? 'pc-stat__value--danger' : ''}">${this.fmt(p.loan)}</span>
        </div>
        <div class="pc-stat">
          <span class="pc-stat__label">📈 Investido</span>
          <span class="pc-stat__value pc-stat__value--invest">${this.fmt(p.investment)}</span>
        </div>
        <div class="pc-stat">
          <span class="pc-stat__label">💡💧📶 Contas do mês</span>
          <span class="pc-stat__value pc-stat__value--bill">${this.fmt(bills)}</span>
        </div>
      </div>

      <div class="player-card__card-toggle ${isOpen ? 'player-card__card-toggle--open' : ''}"
           data-toggle-card="${p.id}">
        <span>💳 Cartão: ${this.fmt(p.cardBill)} / ${this.fmt(p.cardLimit)}</span>
        <span class="player-card__arrow">▼</span>
      </div>

      <div class="player-card__card-details ${isOpen ? 'player-card__card-details--open' : ''}">
        <div class="pc-limit-bar">
          <div class="pc-limit-bar__fill" style="width:${Math.min(limitUsed, 100)}%"></div>
        </div>
        <div class="pc-limit-text">${Math.round(limitUsed)}% do limite (${this.fmt(p.cardLimit - p.cardBill)} disponível)</div>

        <div class="pc-invoice-title">📋 Fatura atual:</div>
        ${p.cardCurrentBills.length === 0
          ? '<div class="pc-invoice-empty">Sem lançamentos</div>'
          : p.cardCurrentBills.slice(-6).map(b => `
            <div class="pc-invoice-row">
              <span>${b.icon || '🛒'} ${b.name}</span>
              <span>${this.fmt(b.value)}</span>
            </div>`).join('')
        }
        ${p.cardCurrentBills.length > 6 ? `<div class="pc-invoice-empty">+ ${p.cardCurrentBills.length - 6} item(ns)...</div>` : ''}

        ${p.cardHistory.length > 0 ? `
          <div class="pc-invoice-title">📊 Faturas anteriores:</div>
          <div class="pc-mini-chart">
            ${p.cardHistory.map((h, idx) => {
              const max = Math.max(...p.cardHistory, 1);
              const prev = idx > 0 ? p.cardHistory[idx - 1] : h;
              const trend = h > prev ? 'up' : (h < prev ? 'down' : '');
              return `<div class="pc-mini-chart__bar pc-mini-chart__bar--${trend || 'neutral'}"
                           style="height:${(h / max) * 100}%"
                           title="Mês ${idx + 1}: ${this.fmt(h)}"></div>`;
            }).join('')}
          </div>
        ` : ''}
      </div>

      <div class="player-card__pillars">
        ${this.#pillarMini('💰', 'Financeiro', pillars.financial)}
        ${this.#pillarMini('💼', 'Profissional', pillars.professional)}
        ${this.#pillarMini('🌟', 'Pessoal', pillars.personal)}
        ${this.#pillarMini('⚖️', 'Equilíbrio', pillars.equilibrium)}
      </div>

      <div class="pc-stat pc-stat--net">
        <span class="pc-stat__label">⭐ Patrimônio</span>
        <span class="pc-stat__value ${net < 0 ? 'pc-stat__value--danger' : 'pc-stat__value--accent'}">${this.fmt(net)}</span>
      </div>

      ${p.achievements?.length ? `
        <div class="player-card__achievements">
          ${p.achievements.map(id => `<span class="ach-badge">${this.#achLabel(id)}</span>`).join('')}
        </div>` : ''}
    `;

    return card;
  }

  /* Badge flutuante +/-R$ e flash quando o saldo muda.
     Overlays vão no <body> (position:fixed) para sobreviver aos
     re-renders em cascata do card (player:updated → players:render → ...). */
  #applyMoneyFx(p, card) {
    const prev = this.#lastBalance.get(p.id);
    const cur = Number(p.balance) || 0;
    this.#lastBalance.set(p.id, cur);

    if (prev === undefined) return;             // baseline no primeiro render
    const delta = Math.round(cur - prev);
    if (delta === 0) return;

    const rect = card.getBoundingClientRect();
    if (rect.width === 0) return;               // card não visível
    const good = delta > 0;

    // Flash sobre o card
    const flash = document.createElement('div');
    flash.className = `pc-flash pc-flash--${good ? 'good' : 'bad'}`;
    flash.style.left = `${rect.left}px`;
    flash.style.top = `${rect.top}px`;
    flash.style.width = `${rect.width}px`;
    flash.style.height = `${rect.height}px`;
    document.body.appendChild(flash);

    // Badge flutuante
    const float = document.createElement('div');
    float.className = `pc-money-float pc-money-float--${good ? 'good' : 'bad'}`;
    float.textContent = `${good ? '+' : '−'}${this.fmt(Math.abs(delta))}`;
    float.style.left = `${rect.right - 88}px`;
    float.style.top = `${rect.top + 26}px`;
    document.body.appendChild(float);

    if (window.anime) {
      window.anime({ targets: flash, opacity: [0.6, 0], duration: 900, easing: 'easeOutQuad', complete: () => flash.remove() });
      window.anime({
        targets: float,
        translateY: [-4, -48],
        opacity: [0, 1, 1, 0],
        scale: [0.8, 1.2, 1],
        duration: 1500,
        easing: 'easeOutCubic',
        complete: () => float.remove(),
      });
    } else {
      setTimeout(() => { flash.remove(); float.remove(); }, 1500);
    }
  }

  #toggle(playerId) {
    if (this.#expandedCards.has(playerId)) this.#expandedCards.delete(playerId);
    else this.#expandedCards.add(playerId);
    this.render();
  }

  #pillarMini(icon, label, score) {
    const cls = score >= 70 ? 'good' : score >= 45 ? 'ok' : 'bad';
    return `
      <div class="pillar-mini pillar-mini--${cls}">
        <div class="pillar-mini__score">${score}</div>
        <div class="pillar-mini__label">${icon} ${label}</div>
      </div>`;
  }

  #achLabel(id) {
    const map = {
      reserva: '🛡️ Reserva',
      investidor: '📈 Investidor',
      'sem-juros': '💳 Sem Juros',
      patrimonio: '🏆 Patrimônio',
      aprendiz: '🧠 Educação',
      carreira: '💼 Carreira',
      ferias: '🏖️ Férias',
      'anti-divida': '✅ Sem Dívida',
    };
    return map[id] || id;
  }
}
