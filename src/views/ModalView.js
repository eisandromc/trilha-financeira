import { BaseView } from './BaseView.js';

export class ModalView extends BaseView {
  #bg;
  #box;
  #toastContainer;

  constructor(bgEl, bus) {
    super(bgEl, bus);
    this.#bg = bgEl;
    this.#box = bgEl.querySelector('.modal') || this.#createBox();
    this.#toastContainer = document.body;

    this.#bg.addEventListener('click', e => {
      if (e.target === this.#bg) this.close();
    });

    this.bus.on('modal:open', ({ title, body, actions, persistent }) => {
      this.show(title, body, actions, persistent);
    });
    this.bus.on('modal:close', () => this.close());
    this.bus.on('toast', ({ msg, bad }) => this.toast(msg, bad));
  }

  #createBox() {
    const box = document.createElement('div');
    box.className = 'modal';
    this.#bg.appendChild(box);
    return box;
  }

  show(title, body, actions = [], persistent = false) {
    const actionsHtml = actions.map(a =>
      `<button class="action-btn ${a.cls || ''}" onclick="${a.onclick}">${a.label}</button>`
    ).join('');

    this.#box.innerHTML = `
      <div class="modal__header">
        <h2 class="modal__title">${title}</h2>
        ${!persistent ? '<button class="modal__close" onclick="window._modalView.close()">✕</button>' : ''}
      </div>
      <div class="modal__body">${body}</div>
      ${actionsHtml ? `<div class="modal__actions" id="modal-actions">${actionsHtml}</div>` : '<div class="modal__actions" id="modal-actions"></div>'}
    `;

    this.#bg.classList.add('show');
    window._modalView = this;
  }

  close() {
    this.#bg.classList.remove('show');
    this.#box.innerHTML = '';
    this.bus.emit('modal:closed', {});
  }

  toast(msg, bad = false) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' toast--bad' : '');
    t.textContent = msg;
    this.#toastContainer.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  render() {}
}
