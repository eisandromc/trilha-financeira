import { CARD_LIMIT, STARTING_BALANCE } from '../data/questions.data.js';

export class Player {
  constructor({ id, name, pawn, loanRate = 0.10 }) {
    this.id = id;
    this.name = name;
    this.pawn = pawn; // { id, icon, color, name }

    // Finanças básicas
    this.balance = STARTING_BALANCE;
    this.cardLimit = CARD_LIMIT;
    this.cardBill = 0;
    this.cardHistory = [];
    this.cardCurrentBills = [];

    // Empréstimo
    this.loan = 0;
    this.loanRate = loanRate;
    this.loanPrincipal = 0;
    this.loanInterestDue = 0;
    this.loanInterestPaid = 0;
    this.loanPayments = [];
    this.loanContracts = [];

    // Cartão a prazo
    this.cardInstallments = [];
    this.cardInterestPaid = 0;

    // Histórico mensal
    this.monthlyAccounts = [];

    // Emprego
    this.income = 0;
    this.job = 'Desempregado';
    this.jobIcon = '🤷';
    this.isEmployed = false;
    this.jobLevel = 0;
    this.promotions = 0;

    // Transporte e posição
    this.vehicle = 'pe';
    this.position = 0;
    this.weeksPassed = 0;

    // Patrimônio
    this.investment = 0;
    this.reserve = 0;
    this.initialPatrimony = STARTING_BALANCE;
    this.netHistory = [STARTING_BALANCE];
    this.budgetScore = 50;
    this.budgetHistory = [];

    // Contas mensais acumuladas
    this.currentBills = { luz: 0, agua: 0, internet: 0 };
    this.totalJuros = 0;

    // Estado
    this.bankrupt = false;
    this.onVacation = false;
    this.vacationShield = 0;
    this.vacations = 0;

    // Educação
    this.correctAnswers = 0;
    this.wrongAnswers = 0;
    this.achievements = [];
  }

  netWorth() {
    return Math.round(
      (this.balance || 0) + (this.investment || 0)
      - (this.cardBill || 0) - (this.loan || 0)
    );
  }

  billsTotal() {
    return (this.currentBills.luz || 0)
      + (this.currentBills.agua || 0)
      + (this.currentBills.internet || 0);
  }

  cardAvailable() {
    return Math.max(0, this.cardLimit - this.cardBill);
  }

  safeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
}
