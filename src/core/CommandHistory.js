export class CommandHistory {
  #stack = [];

  execute(cmd) {
    cmd.execute();
    this.#stack.push(cmd);
  }

  undo() {
    this.#stack.pop()?.undo();
  }

  clear() {
    this.#stack = [];
  }

  get canUndo() {
    return this.#stack.length > 0;
  }
}

export class BuyCommand {
  #player;
  #amount;
  #item;
  #method;
  #snapshot = null;

  constructor(player, amount, item, method) {
    this.#player = player;
    this.#amount = amount;
    this.#item = item;
    this.#method = method;
  }

  execute() {
    this.#snapshot = JSON.parse(JSON.stringify({
      balance: this.#player.balance,
      cardBill: this.#player.cardBill,
      loan: this.#player.loan,
      loanPrincipal: this.#player.loanPrincipal,
    }));
  }

  undo() {
    if (!this.#snapshot) return;
    Object.assign(this.#player, this.#snapshot);
  }

  get description() {
    return `${this.#item} via ${this.#method} — R$ ${this.#amount.toFixed(2)}`;
  }
}
