/* eslint-disable no-console */
export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function clampInt(value, min, max, fallback = min) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function formatMoneyRub(value) {
  const n = Number(value) || 0;
  return new Intl.NumberFormat("ru-RU").format(n) + " ₽";
}

export function formatDateRu(isoDate) {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat("ru-RU", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function formatDateTimeRu(dateStr, timeStr) {
  const time = timeStr ? String(timeStr).slice(0, 5) : "";
  return `${formatDateRu(dateStr)} ${time}`.trim();
}

export function uniqueBy(arr, keyFn) {
  const seen = new Set();
  const out = [];
  arr.forEach((item) => {
    const key = keyFn(item);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  });
  return out;
}

export function showAlert(containerEl, message, type = "info") {
  const id = `a_${Math.random().toString(16).slice(2)}`;
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <div id="${id}" class="alert alert-${type} alert-dismissible fade show mb-2" role="alert">
      <div>${message}</div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    </div>
  `.trim();
  const alertEl = wrapper.firstElementChild;
  containerEl.prepend(alertEl);

  window.setTimeout(() => {
    // В Bootstrap 5.3 можно закрыть через событие кнопки или удалить напрямую
    try {
      alertEl.classList.remove("show");
      alertEl.classList.add("hide");
    } catch (e) {
      console.warn(e);
    }
    window.setTimeout(() => alertEl.remove(), 250);
  }, 5000);
}

export function paginate(items, page, perPage) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(totalPages, Math.max(1, page));
  const start = (safePage - 1) * perPage;
  const slice = items.slice(start, start + perPage);
  return { slice, total, totalPages, page: safePage };
}

export function renderPagination(ulEl, currentPage, totalPages, onChange) {
  ulEl.innerHTML = "";

  const makeItem = (label, page, disabled = false, active = false) => {
    const li = document.createElement("li");
    li.className = `page-item${disabled ? " disabled" : ""}${active ? " active" : ""}`;
    const a = document.createElement("a");
    a.className = "page-link";
    a.href = "#";
    a.textContent = label;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      if (!disabled && page !== currentPage) onChange(page);
    });
    li.appendChild(a);
    return li;
  };

  ulEl.appendChild(makeItem("Previous", currentPage - 1, currentPage === 1));

  // Окно страниц: 1 ... p-1 p p+1 ... last
  const pages = [];
  for (let p = 1; p <= totalPages; p += 1) pages.push(p);

  const windowSize = 5;
  let start = Math.max(1, currentPage - Math.floor(windowSize / 2));
  let end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);

  if (start > 1) {
    ulEl.appendChild(makeItem("1", 1, false, currentPage === 1));
    if (start > 2) {
      const liDots = document.createElement("li");
      liDots.className = "page-item disabled";
      liDots.innerHTML = '<span class="page-link">…</span>';
      ulEl.appendChild(liDots);
    }
  }

  pages
    .filter((p) => p >= start && p <= end)
    .forEach((p) => {
      ulEl.appendChild(makeItem(String(p), p, false, p === currentPage));
    });

  if (end < totalPages) {
    if (end < totalPages - 1) {
      const liDots = document.createElement("li");
      liDots.className = "page-item disabled";
      liDots.innerHTML = '<span class="page-link">…</span>';
      ulEl.appendChild(liDots);
    }
    ulEl.appendChild(makeItem(String(totalPages), totalPages, false, currentPage === totalPages));
  }

  ulEl.appendChild(makeItem("Next", currentPage + 1, currentPage === totalPages));
}

export function initBootstrapTooltips() {
  const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
  tooltipTriggerList.forEach((triggerEl) => {
    // eslint-disable-next-line no-undef
    new bootstrap.Tooltip(triggerEl);
  });
}
