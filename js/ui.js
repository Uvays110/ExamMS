// Small DOM helpers shared by views and exercises.

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// Build one element from an HTML string (dynamic values must be escaped).
export function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let toastTimer;
export function toast(text, ms = 2800) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = text;
  t.hidden = false;
  t.classList.remove("show");
  void t.offsetWidth;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

export function starsHtml(n, max = 3) {
  let s = "";
  for (let i = 0; i < max; i++) s += `<svg class="star ${i < n ? "on" : ""}" aria-hidden="true"><use href="#i-star"/></svg>`;
  return `<span class="stars" role="img" aria-label="${n} из ${max}">${s}</span>`;
}

// Bottom-sheet dialog with arbitrary content. Resolves with the returned value.
export function openSheet(render) {
  const dlg = document.getElementById("sheet");
  const body = dlg.querySelector(".sheet-body");
  body.replaceChildren();
  return new Promise((resolve) => {
    const close = (value) => {
      dlg.removeEventListener("close", onClose);
      if (dlg.open) dlg.close();
      resolve(value);
    };
    const onClose = () => resolve(undefined);
    dlg.addEventListener("close", onClose, { once: true });
    render(body, close);
    if (dlg.open) return;
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  });
}

export function confirmSheet({ title, text, ok = "Да", cancel = "Отмена", danger = false }) {
  return openSheet((body, close) => {
    body.append(
      el(`<div class="confirm">
        <h2 class="sheet-title">${esc(title)}</h2>
        <p class="muted">${esc(text)}</p>
        <div class="row-2">
          <button class="btn" type="button" data-v="0">${esc(cancel)}</button>
          <button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="button" data-v="1">${esc(ok)}</button>
        </div>
      </div>`),
    );
    body.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => close(b.dataset.v === "1")));
  });
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return "Доброе утро";
  if (h >= 12 && h < 18) return "Добрый день";
  if (h >= 18 && h < 23) return "Добрый вечер";
  return "Доброй ночи";
}

export function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
