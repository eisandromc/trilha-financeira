import { VEHICLES } from '../data/vehicles.data.js';

function n(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }
function fmt(v) { return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR'); }

export class PaymentController {
  #state;
  #bus;

  constructor(state, bus) {
    this.#state = bus && (this.#bus = bus) && state;
    this.#state = state;
  }

  /* ---- Estratégias de pagamento ---- */

  payPix(player, amount, itemName, category) {
    const state = this.#state;
    if (n(player.balance) < amount) {
      this.#bus.emit('toast', { msg: 'Saldo insuficiente!', bad: true });
      return false;
    }
    const pixPrice = Math.round(amount * 0.9);
    player.balance -= pixPrice;
    state.spending[category] = (state.spending[category] || 0) + pixPrice;
    this.#bus.emit('log:add', { msg: `⚡ ${player.name} comprou ${itemName} via PIX: -${fmt(pixPrice)}`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  payCard(player, amount, itemName, category, icon = '🛒') {
    const available = n(player.cardLimit) - n(player.cardBill);
    if (amount > available) {
      this.#bus.emit('toast', { msg: 'Sem limite no cartão!', bad: true });
      return false;
    }
    player.cardBill += amount;
    player.cardCurrentBills.push({ icon, name: itemName, value: amount });
    this.#state.spending[category] = (this.#state.spending[category] || 0) + amount;
    this.#bus.emit('log:add', { msg: `💳 ${player.name} comprou ${itemName} no cartão: +${fmt(amount)} na fatura`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  payLoan(player, amount, itemName, category) {
    player.loan += amount;
    player.loanPrincipal = (player.loanPrincipal || 0) + amount;
    this.#state.spending[category] = (this.#state.spending[category] || 0) + amount;
    this.#bus.emit('log:add', { msg: `🏦 ${player.name} pegou empréstimo de ${fmt(amount)} para ${itemName}`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  canPayCard(player, amount) {
    return amount <= n(player.cardLimit) - n(player.cardBill);
  }

  canOfferLoan(player, amount) {
    return n(player.balance) < amount && !this.canPayCard(player, amount);
  }

  /* ---- Ações bancárias manuais ---- */

  takeLoan(player, amount) {
    if (!amount || amount < 50 || amount > 5000) return false;
    player.balance += amount;
    player.loan += amount;
    player.loanPrincipal = (player.loanPrincipal || 0) + amount;
    this.#bus.emit('log:add', { msg: `🏦 ${player.name} pegou empréstimo: +${fmt(amount)}`, type: 'bad' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  repayLoan(player, amount) {
    if (!amount || amount <= 0 || amount > n(player.balance) || amount > n(player.loan)) return false;
    player.balance -= amount;
    player.loan -= amount;
    if (player.loan < 0) player.loan = 0;
    this.#bus.emit('log:add', { msg: `💵 ${player.name} pagou ${fmt(amount)} do empréstimo`, type: 'good' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  repayCard(player) {
    if (n(player.cardBill) <= 0) { this.#bus.emit('toast', { msg: 'Fatura zerada!' }); return; }
    if (n(player.balance) < n(player.cardBill)) { this.#bus.emit('toast', { msg: 'Sem saldo!', bad: true }); return; }
    player.balance -= player.cardBill;
    this.#bus.emit('log:add', { msg: `💳 ${player.name} pagou fatura: -${fmt(player.cardBill)}`, type: 'good' });
    player.cardBill = 0;
    player.cardCurrentBills = [];
    this.#bus.emit('player:updated', { playerId: player.id });
  }

  invest(player, amount, fromCorner = false) {
    if (!amount || amount <= 0 || amount > n(player.balance)) {
      this.#bus.emit('toast', { msg: 'Valor inválido!', bad: true });
      return false;
    }
    player.balance -= amount;
    player.investment += amount;
    this.#bus.emit('log:add', { msg: `📈 ${player.name} investiu ${fmt(amount)}`, type: 'good' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  rescueInvestment(player, amount) {
    if (!amount || amount <= 0 || amount > n(player.investment)) {
      this.#bus.emit('toast', { msg: 'Valor inválido!', bad: true });
      return false;
    }
    player.investment -= amount;
    player.balance += amount;
    this.#bus.emit('log:add', { msg: `📉 ${player.name} resgatou ${fmt(amount)} do investimento`, type: 'info' });
    this.#bus.emit('player:updated', { playerId: player.id });
    return true;
  }

  /* ---- Manutenção semanal e rendimento ---- */

  processWeeklyPassStart(player) {
    const state = this.#state;
    const maint = n(VEHICLES[player.vehicle]?.maint) * n(state.combustivelMult || 1);
    if (maint > 0) {
      if (n(player.balance) >= maint) {
        player.balance -= maint;
        state.spending.transporte += maint;
        this.#bus.emit('log:add', { msg: `🔧 Manutenção semanal de ${player.name}: -${fmt(maint)}`, type: 'bad' });
      } else {
        this.#bus.emit('log:add', { msg: `⚠️ ${player.name} sem saldo para manutenção!`, type: 'bad' });
      }
    }

    if (n(player.investment) > 0) {
      const yld = player.investment * 0.015;
      player.investment += yld;
      this.#bus.emit('log:add', { msg: `📈 ${player.name} rendimento semanal: +${fmt(yld)}`, type: 'good' });
    }
  }

  /* ---- Fechamento de mês ---- */

  processMonthEnd(player, mode, MESES) {
    const state = this.#state;
    const oldMonth = state.month;

    state.month = (state.month + 1) % 12;
    if (state.month === 0) state.year++;

    const totalContas = n(player.currentBills.luz) + n(player.currentBills.agua) + n(player.currentBills.internet);
    const fatura = n(player.cardBill);
    const jurosEmprestimo = n(player.loan) * n(player.loanRate);

    // 1. Recebe salário
    if (n(player.income) > 0) {
      player.balance += player.income;
      this.#bus.emit('log:add', { msg: `💰 ${player.name} recebeu salário: +${fmt(player.income)}`, type: 'good' });
    }

    // 2. Paga contas
    if (n(player.balance) >= totalContas) {
      player.balance -= totalContas;
      state.spending.contas = (state.spending.contas || 0) + totalContas;
      this.#bus.emit('log:add', { msg: `💡💧📶 ${player.name} pagou contas: -${fmt(totalContas)}`, type: 'bad' });
    } else {
      const restante = totalContas - n(player.balance);
      state.spending.contas = (state.spending.contas || 0) + n(player.balance);
      player.balance = 0;
      const espacoCartao = n(player.cardLimit) - n(player.cardBill);
      if (espacoCartao >= restante) {
        player.cardBill += restante;
        player.cardCurrentBills.push({ icon: '⚠️', name: 'Contas atrasadas', value: restante });
        this.#bus.emit('log:add', { msg: `💳 ${player.name} jogou contas no cartão: +${fmt(restante)}`, type: 'bad' });
      } else {
        player.loan += restante;
        this.#bus.emit('log:add', { msg: `🏦 ${player.name} empréstimo automático para contas: ${fmt(restante)}`, type: 'bad' });
      }
    }
    player.currentBills = { luz: 0, agua: 0, internet: 0 };

    // 3. Paga fatura
    if (mode === 'full') {
      if (n(player.balance) >= fatura) {
        player.balance -= fatura;
        this.#bus.emit('log:add', { msg: `💳 ${player.name} quitou fatura: -${fmt(fatura)}`, type: 'good' });
        player.cardHistory.push(fatura);
        player.cardBill = 0;
        player.cardCurrentBills = [];
      } else {
        const pagou = n(player.balance);
        const restante = fatura - pagou;
        const juros = restante * n(state.teacherRules?.cardInterest || 0.15);
        player.balance = 0;
        player.cardBill = restante + juros;
        player.totalJuros += juros;
        state.spending.juros += juros;
        this.#bus.emit('log:add', { msg: `⚠️ ${player.name} não tinha saldo! Juros do cartão: +${fmt(juros)}`, type: 'bad' });
        player.cardHistory.push(fatura);
        player.cardCurrentBills = [{ icon: '⚠️', name: 'Saldo anterior + juros', value: player.cardBill }];
      }
    } else {
      const minimo = fatura * 0.2;
      if (n(player.balance) >= minimo) {
        player.balance -= minimo;
        const restante = fatura - minimo;
        const juros = restante * n(state.teacherRules?.cardInterest || 0.15);
        player.cardBill = restante + juros;
        player.totalJuros += juros;
        state.spending.juros += juros;
        this.#bus.emit('log:add', { msg: `💳 ${player.name} pagou mínimo. Juros: +${fmt(juros)}`, type: 'bad' });
        player.cardHistory.push(fatura);
        player.cardCurrentBills = [{ icon: '⚠️', name: 'Saldo anterior + juros', value: player.cardBill }];
      } else {
        const juros = fatura * n(state.teacherRules?.cardInterest || 0.15);
        player.cardBill = fatura + juros;
        player.totalJuros += juros;
        state.spending.juros += juros;
        this.#bus.emit('log:add', { msg: `🚨 ${player.name} sem saldo para mínimo! Juros: +${fmt(juros)}`, type: 'bad' });
        player.cardHistory.push(fatura);
        player.cardCurrentBills = [{ icon: '🚨', name: 'Inadimplente + juros', value: player.cardBill }];
      }
    }

    // 4. Juros do empréstimo
    if (n(player.loan) > 0) {
      player.loan += jurosEmprestimo;
      player.totalJuros += jurosEmprestimo;
      state.spending.juros += jurosEmprestimo;
      this.#bus.emit('log:add', { msg: `📋 Juros empréstimo de ${player.name}: +${fmt(jurosEmprestimo)}`, type: 'bad' });
    }

    // 5. Atualiza histórico
    const net = n(player.balance) + n(player.investment) - n(player.cardBill) - n(player.loan);
    player.netHistory.push(net);
    if (player.netHistory.length > 12) player.netHistory.shift();

    this.#bus.emit('month:ended', { player, oldMonth });
    this.#bus.emit('calendar:update', {});
    return { checkBankruptcy: this.checkBankruptcy(player) };
  }

  /* ---- Falência ---- */

  checkBankruptcy(player) {
    const assets = n(player.balance) + n(player.investment);
    const debts = n(player.cardBill) + n(player.loan);
    return assets <= 0 && debts > 0;
  }

  handleBankruptcyAttempt(player) {
    if (n(player.investment) > 0) {
      const rescued = player.investment;
      player.balance += rescued;
      player.investment = 0;
      this.#bus.emit('log:add', { msg: `🚨 ${player.name} resgatou investimentos forçadamente: +${fmt(rescued)}`, type: 'bad' });
      if (!this.checkBankruptcy(player)) return 'recovered';
    }
    if (player.vehicle !== 'pe') {
      player.balance += 500;
      player.vehicle = 'pe';
      this.#bus.emit('log:add', { msg: `🚨 ${player.name} vendeu o veículo: +R$500`, type: 'bad' });
      if (!this.checkBankruptcy(player)) return 'recovered';
    }
    player.bankrupt = true;
    this.#bus.emit('log:add', { msg: `💀 ${player.name} QUEBROU! Saiu do jogo.`, type: 'bad' });
    return 'bankrupt';
  }

  /* ---- Imposto de Renda ---- */

  calculateIncomeTax(player) {
    const net = n(player.balance) + n(player.investment);
    const base = Math.max(0, net - 2000);
    return Math.round(base * 0.10);
  }

  payIncomeTax(player, tax) {
    if (n(player.balance) >= tax) {
      player.balance -= tax;
      this.#state.spending.contas += tax;
      this.#bus.emit('log:add', { msg: `🧾 ${player.name} pagou IR: -${fmt(tax)}`, type: 'bad' });
    } else {
      const restante = tax - n(player.balance);
      this.#state.spending.contas += n(player.balance);
      player.balance = 0;
      player.loan += restante;
      this.#bus.emit('log:add', { msg: `🧾 ${player.name} parte do IR virou empréstimo: ${fmt(restante)}`, type: 'bad' });
    }
    this.#bus.emit('player:updated', { playerId: player.id });
  }
}
