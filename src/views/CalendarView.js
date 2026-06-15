import { BaseView } from './BaseView.js';
import { MESES } from '../data/questions.data.js';

export class CalendarView extends BaseView {
  #state;

  constructor(el, bus, state) {
    super(el, bus);
    this.#state = state;

    this.bus.on('calendar:update', () => this.render());
    this.bus.on('turn:started', () => this.render());
    this.bus.on('month:ended', () => this.render());
  }

  render() {
    const state = this.#state;
    const cp = state.currentPlayer;
    const wk = cp ? (cp.weeksPassed % 4) + 1 : 1;

    const monthEl = this.el.querySelector('#cal-month');
    const roundEl = this.el.querySelector('#cal-round');
    const currentEl = this.el.querySelector('#cal-current');
    const weekNumEl = this.el.querySelector('#week-num');

    if (monthEl) monthEl.textContent = `${MESES[state.month]} / ${state.year}`;
    if (roundEl) roundEl.textContent = state.round;
    if (currentEl) currentEl.textContent = cp ? `${cp.pawn.icon} ${cp.name}` : '—';
    if (weekNumEl) weekNumEl.textContent = `${wk}/4`;

    this.el.querySelectorAll('.week-dot').forEach((d, i) => {
      d.classList.toggle('active', i < wk);
    });
  }
}
