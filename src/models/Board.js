export class Board {
  #cells;
  #positions;

  constructor(cells, gridSize = 10) {
    this.#cells = cells;
    this.#positions = Board.buildPerimeter(gridSize);
    this.gridSize = gridSize;
  }

  static buildPerimeter(n) {
    const pos = [];
    pos.push([1, 1]);
    for (let c = 2; c <= n - 1; c++) pos.push([1, c]);
    pos.push([1, n]);
    for (let r = 2; r <= n - 1; r++) pos.push([r, n]);
    pos.push([n, n]);
    for (let c = n - 1; c >= 2; c--) pos.push([n, c]);
    pos.push([n, 1]);
    for (let r = n - 1; r >= 2; r--) pos.push([r, 1]);
    return pos;
  }

  get cells() { return this.#cells; }
  get positions() { return this.#positions; }
  get size() { return this.#cells.length; }

  getCell(idx) {
    return this.#cells[((idx % this.size) + this.size) % this.size];
  }

  getPosition(idx) {
    return this.#positions[((idx % this.#positions.length) + this.#positions.length) % this.#positions.length];
  }

  stepsToNext(fromIdx, type) {
    for (let i = 1; i < this.size; i++) {
      const cell = this.getCell(fromIdx + i);
      if (cell.type === type || cell.action === type) return i;
    }
    return -1;
  }
}
