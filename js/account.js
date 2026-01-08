import {
  apiHasKey,
  deleteOrder,
  getCourses,
  getOrderById,
  getOrders,
  getTutors,
  setApiKey,
  updateOrder
} from "./api.js";
import { CONFIG } from "./config.js";
import { addHoursToTime, computeCoursePrice, computeCourseDurationHours } from "./pricing.js";
import { formatDateTimeRu, formatMoneyRub, initBootstrapTooltips, paginate, qs, renderPagination, showAlert } from "./utils.js";

const state = {
  courses: [],
  tutors: [],
  orders: [],
  ordersPage: 1
};

function getNotificationArea() {
  return qs("#notificationArea");
}

function openApiKeyModal() {
  // eslint-disable-next-line no-undef
  const modal = new bootstrap.Modal(qs("#apiKeyModal"));
  modal.show();
}

function ensureApiKey() {
  if (!apiHasKey()) openApiKeyModal();
}

function courseById(id) {
  return state.courses.find((c) => c.id === id) || null;
}

function tutorById(id) {
  return state.tutors.find((t) => t.id === id) || null;
}

function orderTitle(order) {
  if (order.course_id) {
    const c = courseById(order.course_id);
    return c ? c.name : `Курс #${order.course_id}`;
  }
  if (order.tutor_id) {
    const t = tutorById(order.tutor_id);
    return t ? t.name : `Репетитор #${order.tutor_id}`;
  }
  return "Заявка";
}

function renderOrders() {
  const tbody = qs("#ordersTbody");
  const paged = paginate(state.orders, state.ordersPage, CONFIG.ORDERS_PER_PAGE);

  tbody.innerHTML = paged.slice
    .map((o, idx) => {
      const title = orderTitle(o);
      const date = formatDateTimeRu(o.date_start, o.time_start);
      return `
        <tr>
          <td>${(paged.page - 1) * CONFIG.ORDERS_PER_PAGE + idx + 1}</td>
          <td class="fw-semibold">${title}</td>
          <td>${date}</td>
          <td>${formatMoneyRub(o.price)}</td>
          <td class="text-end">
            <div class="btn-group btn-group-sm" role="group" aria-label="Actions">
              <button class="btn btn-outline-primary btn-details" data-order-id="${o.id}">Подробнее</button>
              <button class="btn btn-outline-warning btn-edit" data-order-id="${o.id}" ${o.course_id ? "" : "disabled"}>Изменить</button>
              <button class="btn btn-outline-danger btn-delete" data-order-id="${o.id}">Удалить</button>
            </div>
          </td>
        </tr>
      `.trim();
    })
    .join("");

  if (!paged.slice.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="text-center small-muted py-4">
          У вас пока нет заявок. Создайте заявку на главной странице.
        </td>
      </tr>
    `.trim();
  }

  renderPagination(qs("#ordersPagination"), paged.page, paged.totalPages, (p) => {
    state.ordersPage = p;
    renderOrders();
  });

  initBootstrapTooltips();
}

async function loadAll() {
  try {
    const [courses, tutors, orders] = await Promise.all([getCourses(), getTutors(), getOrders()]);
    state.courses = courses;
    state.tutors = tutors;
    state.orders = orders.sort((a, b) => b.id - a.id);
    state.ordersPage = 1;
    renderOrders();
  } catch (err) {
    showAlert(getNotificationArea(), `Не удалось загрузить данные: ${err.message}`, "danger");
  }
}

function buildCourseStartDates(course) {
  const raw = Array.isArray(course.start_dates) ? course.start_dates : [];
  const parsed = raw
    .map((dt) => {
      const [datePart, timePart] = String(dt).split("T");
      const time = (timePart || "").slice(0, 5);
      return { date: datePart, time };
    })
    .filter((x) => x.date && x.time);

  const dates = Array.from(new Set(parsed.map((x) => x.date))).sort();
  const timesByDate = new Map();
  parsed.forEach((x) => {
    const arr = timesByDate.get(x.date) || [];
    arr.push(x.time);
    timesByDate.set(x.date, arr);
  });
  timesByDate.forEach((times, date) => {
    timesByDate.set(date, Array.from(new Set(times)).sort());
  });

  return { dates, timesByDate };
}

function resetEditForm() {
  qs("#editForm").reset();
  qs("#editOrderId").value = "";
  qs("#editCourseId").value = "";
  qs("#editCourseName").value = "";
  qs("#editTeacher").value = "";
  qs("#editDurationWeeks").value = "";
  qs("#editStartDate").innerHTML = '<option value="">Выберите дату…</option>';
  qs("#editStartTime").innerHTML = '<option value="">Сначала выберите дату…</option>';
  qs("#editStartTime").disabled = true;
  qs("#editAutoBadges").innerHTML = "";
  qs("#editTotalCost").textContent = formatMoneyRub(0);
}

function updateEditCostPreview() {
  const courseId = Number.parseInt(qs("#editCourseId").value, 10);
  const course = courseById(courseId);
  if (!course) return;

  const dateStart = qs("#editStartDate").value;
  const timeStart = qs("#editStartTime").value;
  const persons = qs("#editPersons").value;

  const options = {
    supplementary: qs("#editOptSupplementary").checked,
    personalized: qs("#editOptPersonalized").checked,
    excursions: qs("#editOptExcursions").checked,
    assessment: qs("#editOptAssessment").checked,
    interactive: qs("#editOptInteractive").checked
  };

  const badgesEl = qs("#editAutoBadges");
  badgesEl.innerHTML = "";

  if (!dateStart || !timeStart) {
    qs("#editTotalCost").textContent = formatMoneyRub(0);
    return;
  }

  const calc = computeCoursePrice({ course, dateStart, timeStart, persons, options });
  qs("#editTotalCost").textContent = formatMoneyRub(calc.price);

  const addBadge = (text, kind) => {
    const span = document.createElement("span");
    span.className = `badge text-bg-${kind} me-2 mb-1`;
    span.textContent = text;
    badgesEl.appendChild(span);
  };

  if (calc.flags.earlyRegistration) addBadge("−10% ранняя регистрация", "success");
  if (calc.flags.groupEnrollment) addBadge("−15% групповая запись", "success");
  if (calc.flags.intensiveCourse) addBadge("+20% интенсив", "warning");
}

async function openEditModal(orderId) {
  resetEditForm();

  let order;
  try {
    order = await getOrderById(orderId);
  } catch (err) {
    showAlert(getNotificationArea(), `Не удалось получить заявку: ${err.message}`, "danger");
    return;
  }

  if (!order.course_id) {
    showAlert(getNotificationArea(), "Редактирование реализовано для заявок на курсы.", "warning");
    return;
  }

  const course = courseById(order.course_id);
  if (!course) {
    showAlert(getNotificationArea(), "Курс для заявки не найден.", "warning");
    return;
  }

  qs("#editOrderId").value = String(order.id);
  qs("#editCourseId").value = String(course.id);
  qs("#editCourseName").value = course.name;
  qs("#editTeacher").value = course.teacher;
  qs("#editDurationWeeks").value = `${course.total_length} недель`;

  // Поля
  qs("#editPersons").value = String(order.persons);

  qs("#editOptSupplementary").checked = Boolean(order.supplementary);
  qs("#editOptPersonalized").checked = Boolean(order.personalized);
  qs("#editOptExcursions").checked = Boolean(order.excursions);
  qs("#editOptAssessment").checked = Boolean(order.assessment);
  qs("#editOptInteractive").checked = Boolean(order.interactive);

  const { dates, timesByDate } = buildCourseStartDates(course);

  const dateSelect = qs("#editStartDate");
  dateSelect.innerHTML = '<option value="">Выберите дату…</option>' + dates.map((d) => `<option value="${d}">${d}</option>`).join("");

  const timeSelect = qs("#editStartTime");

  const fillTimes = (date) => {
    const times = timesByDate.get(date) || [];
    timeSelect.disabled = !times.length;
    timeSelect.innerHTML =
      (times.length ? '<option value="">Выберите время…</option>' : '<option value="">Нет доступного времени</option>') +
      times
        .map((t) => {
          const tEnd = addHoursToTime(t, course.week_length);
          return `<option value="${t}">${t} – ${tEnd}</option>`;
        })
        .join("");
  };

  dateSelect.addEventListener("change", () => {
    fillTimes(dateSelect.value);
    updateEditCostPreview();
  });

  // Установим текущие значения из заявки
  if (order.date_start) {
    dateSelect.value = order.date_start;
    fillTimes(order.date_start);
  }
  if (order.time_start) {
    timeSelect.disabled = false;
    timeSelect.value = String(order.time_start).slice(0, 5);
  }

  updateEditCostPreview();

  ["#editStartDate", "#editStartTime", "#editPersons", "#editOptSupplementary", "#editOptPersonalized", "#editOptExcursions", "#editOptAssessment", "#editOptInteractive"]
    .forEach((sel) => qs(sel).addEventListener("input", updateEditCostPreview));

  // eslint-disable-next-line no-undef
  const modal = new bootstrap.Modal(qs("#editModal"));
  modal.show();
}

async function submitEdit(e) {
  e.preventDefault();

  const orderId = Number.parseInt(qs("#editOrderId").value, 10);
  const courseId = Number.parseInt(qs("#editCourseId").value, 10);
  const course = courseById(courseId);

  if (!orderId || !course) return;

  const dateStart = qs("#editStartDate").value;
  const timeStart = qs("#editStartTime").value;

  if (!dateStart || !timeStart) {
    showAlert(getNotificationArea(), "Выберите дату и время.", "warning");
    return;
  }

  const persons = qs("#editPersons").value;

  const options = {
    supplementary: qs("#editOptSupplementary").checked,
    personalized: qs("#editOptPersonalized").checked,
    excursions: qs("#editOptExcursions").checked,
    assessment: qs("#editOptAssessment").checked,
    interactive: qs("#editOptInteractive").checked
  };

  const calc = computeCoursePrice({ course, dateStart, timeStart, persons, options });

  const payload = {
    tutor_id: 0,
    course_id: course.id,
    date_start: dateStart,
    time_start: timeStart,
    duration: calc.durationInHours,
    persons: Number.parseInt(persons, 10),
    price: calc.price,
    early_registration: calc.flags.earlyRegistration,
    group_enrollment: calc.flags.groupEnrollment,
    intensive_course: calc.flags.intensiveCourse,
    supplementary: calc.flags.supplementary,
    personalized: calc.flags.personalized,
    excursions: calc.flags.excursions,
    assessment: calc.flags.assessment,
    interactive: calc.flags.interactive
  };

  try {
    qs("#editSaveBtn").disabled = true;
    await updateOrder(orderId, payload);
    showAlert(getNotificationArea(), "Заявка обновлена.", "success");
    // eslint-disable-next-line no-undef
    bootstrap.Modal.getInstance(qs("#editModal")).hide();
    await loadAll();
  } catch (err) {
    showAlert(getNotificationArea(), `Ошибка: ${err.message}`, "danger");
  } finally {
    qs("#editSaveBtn").disabled = false;
  }
}

async function openDetailsModal(orderId) {
  let order;
  try {
    order = await getOrderById(orderId);
  } catch (err) {
    showAlert(getNotificationArea(), `Не удалось получить заявку: ${err.message}`, "danger");
    return;
  }

  const title = orderTitle(order);
  qs("#detailsTitle").textContent = `Заявка #${order.id}`;
  qs("#detailsSubtitle").textContent = title;

  const lines = [];

  lines.push(`<li class="list-group-item"><strong>Дата и время:</strong> ${formatDateTimeRu(order.date_start, order.time_start)}</li>`);
  lines.push(`<li class="list-group-item"><strong>Количество студентов:</strong> ${order.persons}</li>`);
  lines.push(`<li class="list-group-item"><strong>Длительность:</strong> ${order.duration} ч</li>`);
  lines.push(`<li class="list-group-item"><strong>Итоговая стоимость:</strong> ${formatMoneyRub(order.price)}</li>`);

  // Если это курс — покажем расчёт/пояснения
  if (order.course_id) {
    const course = courseById(order.course_id);
    if (course) {
      const options = {
        supplementary: Boolean(order.supplementary),
        personalized: Boolean(order.personalized),
        excursions: Boolean(order.excursions),
        assessment: Boolean(order.assessment),
        interactive: Boolean(order.interactive)
      };
      const calc = computeCoursePrice({
        course,
        dateStart: order.date_start,
        timeStart: String(order.time_start).slice(0, 5),
        persons: order.persons,
        options
      });

      const durHours = computeCourseDurationHours(course);
      lines.push(`<li class="list-group-item"><strong>Курс:</strong> ${course.name}</li>`);
      lines.push(`<li class="list-group-item"><strong>Преподаватель:</strong> ${course.teacher}</li>`);
      lines.push(`<li class="list-group-item"><strong>Продолжительность курса:</strong> ${course.total_length} недель (${durHours} ч)</li>`);
      lines.push(`<li class="list-group-item"><strong>Выходной/праздник:</strong> ${calc.weekendMultiplier > 1 ? "Да (×1.5)" : "Нет (×1)"}</li>`);
      lines.push(`<li class="list-group-item"><strong>Утро/вечер доплата:</strong> ${formatMoneyRub(calc.morningSurcharge + calc.eveningSurcharge)}</li>`);

      const flags = calc.flags;
      const flagsText = [
        flags.earlyRegistration ? "Ранняя регистрация (−10%)" : null,
        flags.groupEnrollment ? "Группа 5+ (−15%)" : null,
        flags.intensiveCourse ? "Интенсив (+20%)" : null,
        flags.supplementary ? "Доп. материалы (+2000 ₽/студент)" : null,
        flags.personalized ? "Индивидуальные (+1500 ₽/нед)" : null,
        flags.excursions ? "Экскурсии (+25%)" : null,
        flags.assessment ? "Оценка уровня (+300 ₽)" : null,
        flags.interactive ? "Интерактивная платформа (+50%)" : null
      ].filter(Boolean);

      lines.push(
        `<li class="list-group-item"><strong>Опции:</strong> ${flagsText.length ? flagsText.join("; ") : "нет"}</li>`
      );
    }
  }

  qs("#detailsList").innerHTML = lines.join("");

  // eslint-disable-next-line no-undef
  const modal = new bootstrap.Modal(qs("#detailsModal"));
  modal.show();
}

function openDeleteModal(orderId) {
  qs("#deleteOrderId").value = String(orderId);
  // eslint-disable-next-line no-undef
  const modal = new bootstrap.Modal(qs("#deleteModal"));
  modal.show();
}

async function confirmDelete() {
  const id = Number.parseInt(qs("#deleteOrderId").value, 10);
  if (!id) return;

  try {
    qs("#deleteYesBtn").disabled = true;
    await deleteOrder(id);
    showAlert(getNotificationArea(), "Заявка удалена.", "success");
    // eslint-disable-next-line no-undef
    bootstrap.Modal.getInstance(qs("#deleteModal")).hide();
    await loadAll();
  } catch (err) {
    showAlert(getNotificationArea(), `Ошибка: ${err.message}`, "danger");
  } finally {
    qs("#deleteYesBtn").disabled = false;
  }
}

function wireEvents() {
  qs("#ordersTbody").addEventListener("click", (e) => {
    const btnDetails = e.target.closest(".btn-details");
    const btnEdit = e.target.closest(".btn-edit");
    const btnDelete = e.target.closest(".btn-delete");

    if (btnDetails) openDetailsModal(Number.parseInt(btnDetails.dataset.orderId, 10));
    if (btnEdit) openEditModal(Number.parseInt(btnEdit.dataset.orderId, 10));
    if (btnDelete) openDeleteModal(Number.parseInt(btnDelete.dataset.orderId, 10));
  });

  qs("#deleteYesBtn").addEventListener("click", confirmDelete);

  qs("#editForm").addEventListener("submit", submitEdit);

  // API key
  qs("#apiKeySaveBtn").addEventListener("click", () => {
    const key = qs("#apiKeyInput").value.trim();
    if (!key) return;
    setApiKey(key);
    showAlert(getNotificationArea(), "API Key сохранён в браузере (localStorage).", "success");
    // eslint-disable-next-line no-undef
    bootstrap.Modal.getInstance(qs("#apiKeyModal")).hide();
    loadAll();
  });

  qs("#changeApiKeyBtn").addEventListener("click", (e) => {
    e.preventDefault();
    openApiKeyModal();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  ensureApiKey();
  wireEvents();
  if (apiHasKey()) loadAll();
});
