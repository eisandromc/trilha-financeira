function n(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }
function clamp(v, min = 0, max = 100) { return Math.max(min, Math.min(max, Math.round(v))); }

export class PillarCalculator {
  static calculate(player, teacherRules = {}) {
    const p = player;
    const target = teacherRules.targetPatrimony || 6000;

    const bills = n(p.currentBills?.luz) + n(p.currentBills?.agua) + n(p.currentBills?.internet);
    const debt = n(p.cardBill) + n(p.loan) + bills;
    const net = Math.round(n(p.balance) + n(p.reserve) + n(p.investment) - debt);
    const income = Math.max(700, n(p.income) || 700);

    const reserveMonths = n(p.reserve) / Math.max(1, Math.max(350, bills));
    const reserveScore = clamp((reserveMonths / 3) * 100);
    const investScore = clamp(Math.min(100, (n(p.investment) / Math.max(800, target * 0.35)) * 100));

    const debtPressure = Math.min(48, (debt / income) * 24);
    const cardPressure = p.cardLimit ? Math.min(18, (n(p.cardBill) / p.cardLimit) * 18) : 0;
    const reservePower = Math.min(24, reserveMonths * 8);
    const investPower = Math.min(14, (n(p.investment) / Math.max(800, target * 0.35)) * 14);
    const netPower = Math.min(28, Math.max(-22, (net / target) * 28));
    const budgetPower = Math.min(14, (n(p.budgetScore) / 100) * 14);

    const fixed = bills + n(p.cardBill) * 0.20 + n(p.loan) * (n(p.loanRate) || 0.10);
    const commitmentPct = income > 0 ? clamp((fixed / income) * 100, 0, 160) : debt > 0 ? 100 : 0;
    const commitmentScore = clamp(100 - Math.max(0, commitmentPct - 30) * 1.7);

    const financial = clamp(
      38 + netPower + reservePower + investPower + budgetPower
      - debtPressure - cardPressure + commitmentScore * 0.12
    );

    const professional = clamp(
      28
      + (p.isEmployed ? 28 : -4)
      + Math.min(28, (n(p.income) / 2400) * 28)
      + Math.min(18, n(p.jobLevel) * 7 + n(p.promotions) * 4)
      + Math.min(10, n(p.correctAnswers) * 1.5)
      - (p.bankrupt ? 25 : 0)
    );

    const personal = clamp(
      52
      + Math.min(15, n(p.correctAnswers) * 3)
      + Math.min(18, n(p.vacations) * 7 + n(p.vacationShield) * 5)
      + Math.min(10, reserveMonths * 3)
      - Math.min(22, (debt / income) * 11)
      - Math.min(12, n(p.wrongAnswers) * 2)
    );

    const equilibrium = clamp(financial * 0.45 + professional * 0.30 + personal * 0.25);

    return { financial, professional, personal, equilibrium, debt, net, reserveScore, investScore };
  }

  static healthScore(player, teacherRules = {}) {
    const p = player;
    const target = teacherRules.targetPatrimony || 6000;

    const bills = n(p.currentBills?.luz) + n(p.currentBills?.agua) + n(p.currentBills?.internet);
    const debt = n(p.cardBill) + n(p.loan) + bills;
    const income = n(p.income);

    const reserveMonths = n(p.reserve) / Math.max(1, Math.max(350, bills));
    const reserveScore = clamp((reserveMonths / 3) * 100);
    const debtScore = clamp(100 - Math.min(100, income > 0 ? (debt / income) * 45 : debt > 0 ? 80 : 0));
    const budgetScore = clamp(n(p.budgetScore) || 50);
    const liquidityScore = clamp((n(p.balance) / Math.max(400, Math.max(350, bills))) * 60 + reserveScore * 0.40);
    const investScore = clamp(Math.min(100, (n(p.investment) / Math.max(900, target * 0.35)) * 100));

    const fixed = bills + n(p.cardBill) * 0.20 + n(p.loan) * (n(p.loanRate) || 0.10);
    const commitment = income > 0 ? clamp((fixed / income) * 100, 0, 160) : debt > 0 ? 100 : 0;
    const commitmentScore = clamp(100 - Math.max(0, commitment - 30) * 1.7);

    const score = clamp(
      debtScore * 0.25
      + commitmentScore * 0.20
      + reserveScore * 0.22
      + budgetScore * 0.18
      + liquidityScore * 0.10
      + investScore * 0.05
    );

    const status =
      score >= 80 ? 'saudável' :
      score >= 60 ? 'estável' :
      score >= 40 ? 'atenção' : 'crítico';

    const statusClass =
      score >= 80 ? '' :
      score >= 60 ? 'info' :
      score >= 40 ? 'warn' : 'bad';

    return { score, status, statusClass, debt, income, commitment, reserveMonths, reserveScore, debtScore, commitmentScore, budgetScore, liquidityScore, investScore };
  }

  static statusText(score) {
    if (score >= 80) return 'saudável';
    if (score >= 60) return 'estável';
    if (score >= 40) return 'atenção';
    return 'crítico';
  }
}
