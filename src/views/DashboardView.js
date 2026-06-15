import { BaseView } from './BaseView.js';
import { PillarCalculator } from '../models/PillarCalculator.js';

export class DashboardView extends BaseView {
  #state;
  #spendingChart = null;

  constructor(el, bus, state) {
    super(el, bus);
    this.#state = state;

    this.bus.on('dashboard:render', () => this.render());
    this.bus.on('player:updated', () => {
      if (this.el.getAttribute('data-active') !== null) this.render();
    });
  }

  render() {
    const state = this.#state;

    if (!state.players?.length) {
      this.el.innerHTML = '<div class="dash-empty">Aguardando início da partida...</div>';
      return;
    }

    const n = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
    const debt = p =>
      n(p.cardBill) + n(p.loan)
      + n(p.currentBills?.luz) + n(p.currentBills?.agua) + n(p.currentBills?.internet);
    const health = p => PillarCalculator.healthScore(p, state.teacherRules);

    const rows = state.players.map(p => {
      const h = health(p);
      return `
        <tr>
          <td>${p.pawn.icon} ${p.name}</td>
          <td><span class="status-chip status-chip--${h.statusClass || 'good'}">${h.status}</span></td>
          <td><b>${h.score}/100</b></td>
          <td>${h.commitment}%</td>
          <td>${h.reserveMonths.toFixed(1)} mês</td>
          <td>${this.fmt(p.reserve || 0)}</td>
          <td>${this.fmt(debt(p))}</td>
          <td>${n(p.budgetScore)}/100</td>
        </tr>`;
    }).join('');

    this.el.innerHTML = `
      <div class="dash-section">
        <h3 class="dash-section__title">📊 Indicadores dos Alunos</h3>
        <div class="dash-table-wrap">
          <table class="dash-table">
            <thead>
              <tr>
                <th>Aluno</th><th>Status</th><th>Saúde</th>
                <th>Compromet.</th><th>Cobertura</th>
                <th>Reserva</th><th>Dívida</th><th>Orçamento</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>

      <div class="dash-section">
        <h3 class="dash-section__title">💰 Gastos por categoria (Sessão)</h3>
        <canvas id="spending-chart" height="120"></canvas>
      </div>

      <div class="dash-section">
        <h3 class="dash-section__title">⚙️ Parâmetros da Partida</h3>
        <div class="dash-rules-grid">
          <label class="dash-rule">
            <span>Inflação (%)</span>
            <input type="number" class="dash-rule__input" id="rule-inflacao"
                   value="${Math.round((state.inflacao - 1) * 100)}" min="0" max="200">
          </label>
          <label class="dash-rule">
            <span>Juros empréstimo (%)</span>
            <input type="number" class="dash-rule__input" id="rule-loan-rate"
                   value="${Math.round(state.teacherRules.loanRate * 100)}" min="0" max="100">
          </label>
          <label class="dash-rule">
            <span>Juros cartão (%)</span>
            <input type="number" class="dash-rule__input" id="rule-card-rate"
                   value="${Math.round(state.teacherRules.cardInterest * 100)}" min="0" max="100">
          </label>
          <label class="dash-rule">
            <span>Meta patrimônio (R$)</span>
            <input type="number" class="dash-rule__input" id="rule-target"
                   value="${state.teacherRules.targetPatrimony}" min="1000" step="500">
          </label>
          <label class="dash-rule">
            <span>Duração máx. (meses)</span>
            <input type="number" class="dash-rule__input" id="rule-months"
                   value="${state.teacherRules.maxMonths}" min="1" max="24">
          </label>
          <label class="dash-rule">
            <span>Recompensa pergunta (R$)</span>
            <input type="number" class="dash-rule__input" id="rule-question-reward"
                   value="${state.teacherRules.questionReward}" min="0" step="50">
          </label>
        </div>
        <button class="action-btn action-btn--primary" id="apply-rules-btn">✅ Aplicar Parâmetros</button>
      </div>
    `;

    this.#bindRulesBtn();
    this.#renderSpendingChart();
  }

  #bindRulesBtn() {
    const btn = this.el.querySelector('#apply-rules-btn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const state = this.#state;
      const inflacaoInput = this.el.querySelector('#rule-inflacao');
      const loanRateInput = this.el.querySelector('#rule-loan-rate');
      const cardRateInput = this.el.querySelector('#rule-card-rate');
      const targetInput = this.el.querySelector('#rule-target');
      const monthsInput = this.el.querySelector('#rule-months');
      const questionInput = this.el.querySelector('#rule-question-reward');

      if (inflacaoInput) state.inflacao = 1 + (parseFloat(inflacaoInput.value) || 0) / 100;
      if (loanRateInput) state.teacherRules.loanRate = (parseFloat(loanRateInput.value) || 10) / 100;
      if (cardRateInput) state.teacherRules.cardInterest = (parseFloat(cardRateInput.value) || 15) / 100;
      if (targetInput) state.teacherRules.targetPatrimony = parseInt(targetInput.value) || 6000;
      if (monthsInput) state.teacherRules.maxMonths = parseInt(monthsInput.value) || 6;
      if (questionInput) state.teacherRules.questionReward = parseInt(questionInput.value) || 200;

      this.bus.emit('teacher:rules-changed', state.teacherRules);
      this.bus.emit('toast', { msg: '✅ Parâmetros aplicados!' });
    });
  }

  #renderSpendingChart() {
    if (typeof Chart === 'undefined') return;
    const canvas = this.el.querySelector('#spending-chart');
    if (!canvas) return;

    const state = this.#state;
    const sp = state.spending;

    if (this.#spendingChart) this.#spendingChart.destroy();

    this.#spendingChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['Necessidades', 'Desejos', 'Transporte', 'Juros', 'Contas'],
        datasets: [{
          data: [sp.necessidade || 0, sp.desejo || 0, sp.transporte || 0, sp.juros || 0, sp.contas || 0],
          backgroundColor: ['#c92a3c', '#f77f00', '#4a4e69', '#d62828', '#2196f3'],
        }],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            ticks: { callback: v => `R$ ${v.toLocaleString('pt-BR')}` },
          },
        },
      },
    });
  }
}
