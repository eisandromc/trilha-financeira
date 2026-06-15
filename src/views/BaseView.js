export class BaseView {
  constructor(el, bus) {
    if (!el) throw new Error(`${this.constructor.name}: elemento DOM não encontrado`);
    this.el = el;
    this.bus = bus;
  }

  render(_data) {
    throw new Error(`${this.constructor.name}.render() não implementado`);
  }

  html(strings, ...values) {
    return String.raw({ raw: strings }, ...values.map(v =>
      v == null ? '' : String(v)
    ));
  }

  fmt(v) {
    return 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR');
  }

  clamp(v, min = 0, max = 100) {
    return Math.max(min, Math.min(max, Math.round(v)));
  }

  safeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
}
