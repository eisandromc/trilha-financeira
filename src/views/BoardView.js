import { BaseView } from './BaseView.js';

export class BoardView extends BaseView {
  #board;
  #resizeObserver;
  #state;
  #markers = new Map();      // player.id -> pawn element

  constructor(el, bus, state) {
    super(el, bus);
    this.#board = el;
    this.#state = state;

    this.bus.on('board:render', () => this.render());
    this.bus.on('pawns:update', () => this.placePawns());
  }

  render() {
    const state = this.#state;
    const size = state.board?.gridSize || 10;

    // Remove apenas células e peões — o hub central (.board-hub) é persistente
    this.#board.querySelectorAll('.cell').forEach(c => c.remove());
    this.#board.querySelectorAll('.pawn-marker').forEach(m => m.remove());
    this.#markers.clear();

    state.board.cells.forEach((cell, idx) => {
      const [row, col] = state.board.getPosition(idx);
      const typeShort = cell.type.replace('corner-', '');
      const edge = this.#edgeOf(row, col, size);

      const div = document.createElement('div');
      div.className = `cell cell--${typeShort}`;
      div.dataset.edge = edge;
      div.style.gridRow = row;
      div.style.gridColumn = col;

      let priceHtml = '';
      if (cell.price) {
        const realPrice = Math.round(cell.price * state.inflacao);
        priceHtml = `<span class="cell__price">R$ ${realPrice}</span>`;
      } else if (cell.billAmt) {
        priceHtml = `<span class="cell__price cell__price--bill">+R$ ${cell.billAmt}</span>`;
      }

      div.innerHTML = `
        <span class="cell__strip"></span>
        <div class="cell__body">
          <span class="cell__icon">${cell.icon}</span>
          <span class="cell__name">${cell.name}</span>
          ${priceHtml}
        </div>`;
      this.#board.appendChild(div);
    });

    this.#syncHub();
    this.fitToViewport();
    this.placePawns();
  }

  /* Atualiza os bits dinâmicos do hub persistente */
  #syncHub() {
    const v = this.#state.currentPlayer?.vehicle || 'pe';

    const rollBtn = this.#board.querySelector('.board-roll-btn');
    if (rollBtn) rollBtn.textContent = this.#getRollLabel();

    const die2 = this.#board.querySelector('#die2');
    if (die2) die2.style.display = this.#getDiceCount() === 2 ? 'flex' : 'none';

    this.#board.querySelectorAll('.v-btn').forEach(b => {
      b.classList.toggle('selected', b.dataset.vehicle === v);
    });
  }

  #edgeOf(row, col, size) {
    const onTop = row === 1, onBottom = row === size;
    const onLeft = col === 1, onRight = col === size;
    if ((onTop || onBottom) && (onLeft || onRight)) return 'corner';
    if (onTop) return 'top';
    if (onBottom) return 'bottom';
    if (onLeft) return 'left';
    if (onRight) return 'right';
    return 'top';
  }

  placePawns() {
    const state = this.#state;
    const board = this.#board;

    const byPos = {};
    state.players.forEach(p => {
      if (p.bankrupt) {
        const m = this.#markers.get(p.id);
        if (m) { m.remove(); this.#markers.delete(p.id); }
        return;
      }
      (byPos[p.position] ||= []).push(p);
    });

    const spread = [
      [0, 0], [-9, -9], [9, 9], [-9, 9], [9, -9],
    ];

    Object.entries(byPos).forEach(([pos, players]) => {
      const [row, col] = state.board.getPosition(parseInt(pos));
      let cellEl = null;
      board.querySelectorAll('.cell').forEach(c => {
        if (c.style.gridRow == row && c.style.gridColumn == col) cellEl = c;
      });
      if (!cellEl) return;

      const cx = cellEl.offsetLeft + cellEl.offsetWidth / 2;
      const cy = cellEl.offsetTop + cellEl.offsetHeight / 2;

      players.forEach((p, i) => {
        const [dx, dy] = spread[i % spread.length];
        let marker = this.#markers.get(p.id);
        const isCurrent = p.id === state.currentPlayer?.id;

        if (!marker) {
          marker = document.createElement('div');
          marker.className = 'pawn-marker';
          marker.style.color = p.pawn.color;
          marker.textContent = p.pawn.icon;
          marker.style.transform = 'translate(-50%, -50%)';
          board.appendChild(marker);
          this.#markers.set(p.id, marker);
        }

        marker.classList.toggle('pawn-marker--current', isCurrent);
        marker.style.left = (cx + dx) + 'px';
        marker.style.top  = (cy + dy) + 'px';

        if (isCurrent && window.anime) {
          window.anime.remove(marker);
          window.anime({
            targets: marker,
            scale: [1, 1.22, 1],
            duration: 360,
            easing: 'easeOutBack',
          });
        }
      });
    });
  }

  fitToViewport() {
    if (this.#resizeObserver) this.#resizeObserver.disconnect();

    const apply = (width, height) => {
      const n = this.#state.board?.gridSize || 10;
      const pad = 10, border = 7, gap = 3;
      const overhead = pad * 2 + border * 2 + gap * (n - 1) + 6;
      const avail = Math.min(width, height);
      const cell = Math.max(28, Math.floor((avail - overhead) / n));
      this.#board.style.setProperty('--cell-w', cell + 'px');
      this.#board.style.setProperty('--cell-h', cell + 'px');
      requestAnimationFrame(() => this.placePawns());
    };

    const container = this.#board.parentElement;
    if (!container) return;

    this.#resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      apply(width, height);
    });
    this.#resizeObserver.observe(container);

    const r = container.getBoundingClientRect();
    apply(r.width, r.height);
  }

  #getDiceCount() {
    const v = this.#state.currentPlayer?.vehicle || 'pe';
    return (v === 'moto' || v === 'carro') ? 2 : 1;
  }

  #getRollLabel() {
    const v = this.#state.currentPlayer?.vehicle || 'pe';
    if (v === 'onibus') return '🚌 Pegar Ônibus';
    if (v === 'aviao') return '✈️ Teleportar';
    return '🎲 Rolar Dado';
  }
}
