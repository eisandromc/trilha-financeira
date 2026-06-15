import { BaseView } from './BaseView.js';
import { MESES } from '../data/questions.data.js';

export class LogView extends BaseView {
  #state;
  #maxEntries = 50;

  constructor(el, bus, state) {
    super(el, bus);
    this.#state = state;

    this.bus.on('log:add', ({ msg, type }) => this.add(msg, type));
    this.bus.on('log:clear', () => this.clear());
  }

  add(msg, type = '') {
    const state = this.#state;
    const entry = document.createElement('div');
    entry.className = 'log-entry' + (type ? ` log-entry--${type}` : '');
    entry.innerHTML = `<span class="log-entry__time">[${MESES[state.month].substring(0, 3)}/R${state.round}]</span> ${msg}`;
    this.el.insertBefore(entry, this.el.firstChild);
    while (this.el.children.length > this.#maxEntries) {
      this.el.removeChild(this.el.lastChild);
    }
  }

  clear() {
    this.el.innerHTML = '';
  }

  render() {}
}
