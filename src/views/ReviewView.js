import { BaseView } from './BaseView.js';
import { PillarCalculator } from '../models/PillarCalculator.js';

export class ReviewView extends BaseView {
  #state;
  #charts = {};

  constructor(el, bus, state) {
    super(el, bus);
    this.#state = state;

    this.bus.on('review:render', () => this.render());
    this.bus.on('game:ended', () => this.render());
  }

  render() {
    const state = this.#state;
    const box = this.el.querySelector('#review-content');
    if (!box) return;

    if (!state.players?.length) {
      box.innerHTML = `<div class="review-card review-card--center">
        <p>A revisão será exibida após o início da partida.</p>
      </div>`;
      return;
    }

    const n = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
    const debt = p => n(p.cardBill) + n(p.loan)
      + n(p.currentBills?.luz) + n(p.currentBills?.agua) + n(p.currentBills?.internet);
    const netV = p => Math.round(n(p.balance) + n(p.reserve) + n(p.investment) - debt(p));
    const health = p => PillarCalculator.healthScore(p, state.teacherRules);

    const sorted = [...state.players].sort((a, b) =>
      health(b).score - health(a).score || netV(b) - netV(a)
    );

    const totalReserve = state.players.reduce((s, p) => s + n(p.reserve), 0);
    const totalInvest = state.players.reduce((s, p) => s + n(p.investment), 0);
    const totalDebt = state.players.reduce((s, p) => s + debt(p), 0);
    const totalNet = state.players.reduce((s, p) => s + netV(p), 0);
    const totalJuros = state.players.reduce((s, p) => s + n(p.totalJuros), 0);
    const avgHealth = Math.round(state.players.reduce((s, p) => s + health(p).score, 0) / state.players.length);
    const avgBudget = Math.round(state.players.reduce((s, p) => s + n(p.budgetScore), 0) / state.players.length);

    box.innerHTML = `
      <div class="review-summary-grid">
        <div class="review-card">
          <h3>Saúde financeira</h3>
          <div class="review-metric-grid">
            <div class="review-metric"><span class="review-metric__val">${avgHealth}/100</span><span class="review-metric__lbl">média saúde</span></div>
            <div class="review-metric"><span class="review-metric__val">${avgBudget}/100</span><span class="review-metric__lbl">orçamento</span></div>
            <div class="review-metric"><span class="review-metric__val">${this.fmt(totalReserve)}</span><span class="review-metric__lbl">reserva total</span></div>
            <div class="review-metric"><span class="review-metric__val">${this.fmt(totalNet)}</span><span class="review-metric__lbl">patrimônio líquido</span></div>
          </div>
        </div>

        <div class="review-card">
          <h3>Risco e proteção</h3>
          <div class="review-metric-grid">
            <div class="review-metric"><span class="review-metric__val">${this.fmt(totalDebt)}</span><span class="review-metric__lbl">dívida total</span></div>
            <div class="review-metric"><span class="review-metric__val">${this.fmt(totalInvest)}</span><span class="review-metric__lbl">investido</span></div>
            <div class="review-metric"><span class="review-metric__val">${this.fmt(totalJuros)}</span><span class="review-metric__lbl">juros pagos</span></div>
            <div class="review-metric"><span class="review-metric__val">${Math.round(state.inflacao * 100)}%</span><span class="review-metric__lbl">inflação</span></div>
          </div>
        </div>

        <div class="review-card">
          <h3>Discussão orientada</h3>
          <ul class="review-debate-list">
            <li>Quem teve melhor relação entre renda, reserva e dívidas?</li>
            <li>Quem comprometeu renda acima do limite saudável?</li>
            <li>O orçamento planejado foi respeitado?</li>
            <li>Quando investimento foi adequado e quando reserva era prioridade?</li>
          </ul>
        </div>
      </div>

      <div class="review-table-wrap">
        <table class="review-table">
          <thead>
            <tr>
              <th>#</th><th>Aluno</th><th>Saúde</th><th>Compromet.</th>
              <th>Reserva</th><th>Invest.</th><th>Dívida</th><th>Patrimônio</th>
              <th>Orçamento</th><th>Pilares</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map((p, i) => {
              const h = health(p);
              const pillars = PillarCalculator.calculate(p, state.teacherRules);
              return `
                <tr>
                  <td><b>${i + 1}</b></td>
                  <td>
                    <b>${p.pawn.icon} ${p.name}</b><br>
                    <small>${p.jobIcon} ${p.job}</small>
                  </td>
                  <td>
                    <span class="status-chip status-chip--${h.statusClass || 'good'}">${h.status}</span><br>
                    <b>${h.score}/100</b>
                  </td>
                  <td>${h.commitment}%</td>
                  <td>${this.fmt(p.reserve || 0)}<br><small>${h.reserveMonths.toFixed(1)} mês</small></td>
                  <td>${this.fmt(p.investment || 0)}</td>
                  <td>${this.fmt(h.debt)}</td>
                  <td><b>${this.fmt(h.net)}</b></td>
                  <td>${p.budgetScore}/100<br><small>${p.budgetHistory?.length || 0} fechamento(s)</small></td>
                  <td>
                    <div class="review-pillars-row">
                      <span class="pillar-chip"><b>${pillars.financial}</b>Fin.</span>
                      <span class="pillar-chip"><b>${pillars.professional}</b>Prof.</span>
                      <span class="pillar-chip"><b>${pillars.personal}</b>Pess.</span>
                      <span class="pillar-chip"><b>${pillars.equilibrium}</b>Eq.</span>
                    </div>
                  </td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="review-charts-grid" id="review-charts"></div>
    `;

    this.#renderCharts(sorted, health);
  }

  #renderCharts(players, healthFn) {
    if (typeof Chart === 'undefined') return;

    const chartsEl = this.el.querySelector('#review-charts');
    if (!chartsEl) return;

    chartsEl.innerHTML = players.map(p =>
      `<div class="review-chart-card">
        <h4>${p.pawn.icon} ${p.name}</h4>
        <canvas id="radar-${p.id}" width="200" height="200"></canvas>
      </div>`
    ).join('');

    players.forEach(p => {
      const canvas = document.getElementById(`radar-${p.id}`);
      if (!canvas) return;

      const pillars = PillarCalculator.calculate(p, this.#state.teacherRules);
      const h = healthFn(p);

      if (this.#charts[p.id]) this.#charts[p.id].destroy();

      this.#charts[p.id] = new Chart(canvas, {
        type: 'radar',
        data: {
          labels: ['Financeiro', 'Profissional', 'Pessoal', 'Equilíbrio', 'Saúde'],
          datasets: [{
            data: [pillars.financial, pillars.professional, pillars.personal, pillars.equilibrium, h.score],
            backgroundColor: `${p.pawn.color}33`,
            borderColor: p.pawn.color,
            borderWidth: 2,
            pointBackgroundColor: p.pawn.color,
          }],
        },
        options: {
          responsive: false,
          scales: { r: { min: 0, max: 100, ticks: { stepSize: 25, font: { size: 9 } } } },
          plugins: { legend: { display: false } },
        },
      });
    });
  }
}
