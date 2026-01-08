import { apiHasKey, createOrder, getCourses, getTutors, setApiKey } from "./api.js";
import { CONFIG } from "./config.js";
import { addHoursToTime, computeCoursePrice, computeLastLessonDate } from "./pricing.js";
import {
  formatMoneyRub,
  initBootstrapTooltips,
  paginate,
  qs,
  renderPagination,
  showAlert,
  uniqueBy
} from "./utils.js";

const state = {
  courses: [],
  tutors: [],
  filteredCourses: [],
  filteredTutors: [],
  coursesPage: 1,
  selectedCourseId: null,
  selectedTutorId: null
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

function detectCourseLanguage(courseName) {
  const name = String(courseName || "").toLowerCase();
  const mapping = [
    { lang: "English", keys: ["english", "англ", "англий"] },
    { lang: "Spanish", keys: ["spanish", "исп", "испан"] },
    { lang: "German", keys: ["german", "нем", "немец"] },
    { lang: "French", keys: ["french", "франц"] },
    { lang: "Russian", keys: ["russian", "рус"] },
    { lang: "Chinese", keys: ["chinese", "китай"] },
    { lang: "Japanese", keys: ["japanese", "япон"] }
  ];
  const found = mapping.find((m) => m.keys.some((k) => name.includes(k)));
  return found ? found.lang : null;
}

function applyCourseFilters() {
  const q = qs("#courseQuery").value.trim().toLowerCase();
  const level = qs("#courseLevel").value;

  state.filteredCourses = state.courses.filter((c) => {
    const byName = !q || String(c.name).toLowerCase().includes(q);
    const byLevel = !level || String(c.level).toLowerCase() === level.toLowerCase();
    return byName && byLevel;
  });

  state.coursesPage = 1;
  renderCourses();
}

function courseRowHtml(course, indexOnPage) {
  const isSelected = state.selectedCourseId === course.id;
  const tooltip = String(course.description || "").replaceAll('"', "&quot;");
  const levelBadge = `<span class="badge text-bg-primary">${course.level}</span>`;
  return `
    <tr class="tr-selectable ${isSelected ? "tr-selected" : ""}" data-course-id="${course.id}">
      <td>${indexOnPage}</td>
      <td>
        <div class="fw-semibold">${course.name}</div>
        <div class="small-muted" data-bs-toggle="tooltip" data-bs-title="${tooltip}">
          ${String(course.description || "").slice(0, 70)}${String(course.description || "").length > 70 ? "…" : ""}
        </div>
      </td>
      <td>${levelBadge}</td>
      <td>${course.teacher}</td>
      <td>${course.total_length} нед.</td>
      <td>${course.week_length} ч/нед</td>
      <td>${formatMoneyRub(course.course_fee_per_hour)}</td>
      <td class="text-end">
        <button class="btn btn-sm btn-outline-primary me-2 btn-select-course" data-course-id="${course.id}">
          Выбрать
        </button>
        <button class="btn btn-sm btn-success btn-apply-course" data-course-id="${course.id}">
          Подать заявку
        </button>
      </td>
    </tr>
  `.trim();
}

function renderCourses() {
  const tbody = qs("#coursesTbody");
  const paged = paginate(state.filteredCourses, state.coursesPage, CONFIG.COURSES_PER_PAGE);

  tbody.innerHTML = paged.slice
    .map((c, idx) => courseRowHtml(c, (paged.page - 1) * CONFIG.COURSES_PER_PAGE + idx + 1))
    .join("");

  renderPagination(qs("#coursesPagination"), paged.page, paged.totalPages, (p) => {
    state.coursesPage = p;
    renderCourses();
  });

  initBootstrapTooltips();
}

function tutorMatchesFilters(tutor) {
  const lang = qs("#tutorLanguage").value;
  const level = qs("#tutorLevel").value;
  const expMinRaw = qs("#tutorExperience").value;
  const expMin = expMinRaw ? Number.parseInt(expMinRaw, 10) : null;

  const byLang =
    !lang ||
    (Array.isArray(tutor.languages_offered) && tutor.languages_offered.includes(lang)) ||
    (Array.isArray(tutor.languages_spoken) && tutor.languages_spoken.includes(lang));

  const byLevel = !level || String(tutor.language_level).toLowerCase() === level.toLowerCase();
  const byExp = expMin === null || (Number(tutor.work_experience) || 0) >= expMin;

  return byLang && byLevel && byExp;
}

function tutorMatchesSelectedCourse(tutor) {
  const course = state.courses.find((c) => c.id === state.selectedCourseId);
  if (!course) return true;

  const lang = detectCourseLanguage(course.name);
  if (!lang) return true;

  const offered = Array.isArray(tutor.languages_offered) ? tutor.languages_offered : [];
  const spoken = Array.isArray(tutor.languages_spoken) ? tutor.languages_spoken : [];
  return offered.includes(lang) || spoken.includes(lang);
}

function renderTutors() {
  const tbody = qs("#tutorsTbody");
  state.filteredTutors = state.tutors
    .filter(tutorMatchesSelectedCourse)
    .filter(tutorMatchesFilters);

  const rows = state.filteredTutors
    .map((t) => {
      const isSelected = state.selectedTutorId === t.id;
      const langsOffered = (t.languages_offered || []).join(", ");
      const langsSpoken = (t.languages_spoken || []).join(", ");
      return `
        <tr class="${isSelected ? "tr-selected" : ""}" data-tutor-id="${t.id}">
          <td class="align-middle">
            <div class="d-flex align-items-center gap-2">
              <img src="assets/tutor-placeholder.svg" width="34" height="34" alt="Tutor" class="rounded" />
              <div>
                <div class="fw-semibold">${t.name}</div>
                <div class="small-muted">${t.language_level}</div>
              </div>
            </div>
          </td>
          <td class="align-middle">${langsOffered || "-"}</td>
          <td class="align-middle">${langsSpoken || "-"}</td>
          <td class="align-middle">${t.work_experience}</td>
          <td class="align-middle">${formatMoneyRub(t.price_per_hour)} / час</td>
          <td class="align-middle text-end">
            <button class="btn btn-sm btn-outline-secondary btn-select-tutor" data-tutor-id="${t.id}">
              Выбрать
            </button>
          </td>
        </tr>
      `.trim();
    })
    .join("");

  tbody.innerHTML = rows || `
    <tr>
      <td colspan="6" class="text-center small-muted py-4">
        По заданным фильтрам репетиторы не найдены.
      </td>
    </tr>
  `.trim();
}

function setSelectedCourse(courseId) {
  state.selectedCourseId = courseId;
  state.selectedTutorId = null;
  renderCourses();
  renderTutors();

  const course = state.courses.find((c) => c.id === courseId);
  qs("#selectedCourseHint").textContent = course
    ? `Выбран курс: ${course.name} (${course.level})`
    : "Курс не выбран.";
}

function setSelectedTutor(tutorId) {
  state.selectedTutorId = tutorId;
  renderTutors();

  const tutor = state.tutors.find((t) => t.id === tutorId);
  qs("#selectedTutorHint").textContent = tutor
    ? `Выбран репетитор: ${tutor.name} (${tutor.language_level})`
    : "Репетитор не выбран.";
}

function buildCourseStartDates(course) {
  // start_dates: Array[DateTime] (строки вида YYYY-MM-DDTHH:MM:SS)
  const raw = Array.isArray(course.start_dates) ? course.start_dates : [];
  const parsed = raw
    .map((dt) => {
      const [datePart, timePart] = String(dt).split("T");
      const time = (timePart || "").slice(0, 5);
      return { date: datePart, time };
    })
    .filter((x) => x.date && x.time);

  // Уникальные даты
  const dates = uniqueBy(parsed, (x) => x.date).map((x) => x.date);
  const timesByDate = new Map();
  parsed.forEach((x) => {
    const arr = timesByDate.get(x.date) || [];
    arr.push(x.time);
    timesByDate.set(x.date, arr);
  });

  // Уникализируем и сортируем время
  timesByDate.forEach((times, date) => {
    const uniqueTimes = Array.from(new Set(times)).sort();
    timesByDate.set(date, uniqueTimes);
  });

  return { dates, timesByDate };
}

function resetOrderForm() {
  qs("#orderForm").reset();
  qs("#orderId").value = "";
  qs("#orderCourseId").value = "";
  qs("#orderCourseName").value = "";
  qs("#orderTeacher").value = "";
  qs("#orderDurationWeeks").value = "";
  qs("#orderLastLesson").value = "";
  qs("#orderStartDate").innerHTML = '<option value="">Выберите дату…</option>';
  qs("#orderStartTime").innerHTML = '<option value="">Сначала выберите дату…</option>';
  qs("#orderStartTime").disabled = true;
  qs("#orderAutoBadges").innerHTML = "";
  qs("#orderTotalCost").textContent = formatMoneyRub(0);
}

function openOrderModalForCourse(course) {
  resetOrderForm();

  qs("#orderModalTitle").textContent = "Оформление заявки";
  qs("#orderSubmitBtn").textContent = "Отправить";

  qs("#orderCourseId").value = String(course.id);
  qs("#orderCourseName").value = course.name;
  qs("#orderTeacher").value = course.teacher;

  const { dates, timesByDate } = buildCourseStartDates(course);

  const dateSelect = qs("#orderStartDate");
  dateSelect.innerHTML = '<option value="">Выберите дату…</option>' + dates.map((d) => `<option value="${d}">${d}</option>`).join("");

  dateSelect.addEventListener(
    "change",
    () => {
      const date = dateSelect.value;
      const timeSelect = qs("#orderStartTime");

      if (!date) {
        timeSelect.disabled = true;
        timeSelect.innerHTML = '<option value="">Сначала выберите дату…</option>';
        updateOrderCostPreview();
        return;
      }

      const times = timesByDate.get(date) || [];
      if (!times.length) {
        timeSelect.disabled = true;
        timeSelect.innerHTML = '<option value="">Нет доступного времени</option>';
        updateOrderCostPreview();
        return;
      }

      timeSelect.disabled = false;
      timeSelect.innerHTML =
        '<option value="">Выберите время…</option>' +
        times
          .map((t) => {
            const tEnd = addHoursToTime(t, course.week_length);
            return `<option value="${t}">${t} – ${tEnd}</option>`;
          })
          .join("");

      updateOrderCostPreview();
    },
    { once: true }
  );

  // Длительность курса
  qs("#orderDurationWeeks").value = `${course.total_length} недель`;
  // Последнее занятие (после выбора даты — станет точным)
  qs("#orderLastLesson").value = "-";

  // eslint-disable-next-line no-undef
  const modal = new bootstrap.Modal(qs("#orderModal"));
  modal.show();

  updateOrderCostPreview();

  // Пересчёт цены в реальном времени
  ["#orderStartDate", "#orderStartTime", "#orderPersons", "#optSupplementary", "#optPersonalized", "#optExcursions", "#optAssessment", "#optInteractive"]
    .forEach((sel) => qs(sel).addEventListener("input", updateOrderCostPreview));
}

function updateOrderCostPreview() {
  const courseId = Number.parseInt(qs("#orderCourseId").value, 10);
  const course = state.courses.find((c) => c.id === courseId);
  if (!course) return;

  const dateStart = qs("#orderStartDate").value;
  const timeStart = qs("#orderStartTime").value;
  const persons = qs("#orderPersons").value;

  const options = {
    supplementary: qs("#optSupplementary").checked,
    personalized: qs("#optPersonalized").checked,
    excursions: qs("#optExcursions").checked,
    assessment: qs("#optAssessment").checked,
    interactive: qs("#optInteractive").checked
  };

  const badgesEl = qs("#orderAutoBadges");
  badgesEl.innerHTML = "";

  // Пока нет даты/времени — показываем 0
  if (!dateStart || !timeStart) {
    qs("#orderTotalCost").textContent = formatMoneyRub(0);
    qs("#orderLastLesson").value = "-";
    return;
  }

  const calc = computeCoursePrice({ course, dateStart, timeStart, persons, options });
  qs("#orderTotalCost").textContent = formatMoneyRub(calc.price);

  // Авто-опции показываем бейджами
  const addBadge = (text, kind) => {
    const span = document.createElement("span");
    span.className = `badge text-bg-${kind} me-2 mb-1`;
    span.textContent = text;
    badgesEl.appendChild(span);
  };

  if (calc.flags.earlyRegistration) addBadge("−10% ранняя регистрация", "success");
  if (calc.flags.groupEnrollment) addBadge("−15% групповая запись", "success");
  if (calc.flags.intensiveCourse) addBadge("+20% интенсив", "warning");

  // Последнее занятие
  const last = computeLastLessonDate(dateStart, course.total_length);
  if (last) {
    const iso = last.toISOString().slice(0, 10);
    qs("#orderLastLesson").value = iso;
  }
}

async function onOrderSubmit(e) {
  e.preventDefault();
  const courseId = Number.parseInt(qs("#orderCourseId").value, 10);
  const course = state.courses.find((c) => c.id === courseId);

  if (!course) {
    showAlert(getNotificationArea(), "Не выбран курс.", "warning");
    return;
  }

  const dateStart = qs("#orderStartDate").value;
  const timeStart = qs("#orderStartTime").value;
  const persons = qs("#orderPersons").value;

  if (!dateStart || !timeStart) {
    showAlert(getNotificationArea(), "Выберите дату и время начала.", "warning");
    return;
  }

  const options = {
    supplementary: qs("#optSupplementary").checked,
    personalized: qs("#optPersonalized").checked,
    excursions: qs("#optExcursions").checked,
    assessment: qs("#optAssessment").checked,
    interactive: qs("#optInteractive").checked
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
    qs("#orderSubmitBtn").disabled = true;
    const res = await createOrder(payload);
    showAlert(getNotificationArea(), `Заявка успешно создана (ID: ${res.id}).`, "success");
    // eslint-disable-next-line no-undef
    bootstrap.Modal.getInstance(qs("#orderModal")).hide();
    resetOrderForm();
  } catch (err) {
    showAlert(getNotificationArea(), `Ошибка: ${err.message}`, "danger");
  } finally {
    qs("#orderSubmitBtn").disabled = false;
  }
}

async function initData() {
  try {
    const [courses, tutors] = await Promise.all([getCourses(), getTutors()]);
    state.courses = courses;
    state.tutors = tutors;

    // Фильтры
    state.filteredCourses = [...state.courses];

    // Заполним список языков из tutors
    const languages = new Set();
    tutors.forEach((t) => {
      (t.languages_offered || []).forEach((x) => languages.add(x));
      (t.languages_spoken || []).forEach((x) => languages.add(x));
    });

    const langSelect = qs("#tutorLanguage");
    const sorted = Array.from(languages).sort();
    langSelect.innerHTML = '<option value="">Любой язык</option>' + sorted.map((l) => `<option value="${l}">${l}</option>`).join("");

    renderCourses();
    renderTutors();
  } catch (err) {
    showAlert(getNotificationArea(), `Не удалось загрузить данные: ${err.message}`, "danger");
  }
}

function wireEvents() {
  qs("#courseSearchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    applyCourseFilters();
  });
  qs("#courseLevel").addEventListener("change", applyCourseFilters);

  // Реальное время для поиска репетиторов
  ["#tutorLanguage", "#tutorLevel", "#tutorExperience"].forEach((sel) => {
    qs(sel).addEventListener("input", renderTutors);
    qs(sel).addEventListener("change", renderTutors);
  });

  // Делегирование событий таблиц
  qs("#coursesTbody").addEventListener("click", (e) => {
    const btnSelect = e.target.closest(".btn-select-course");
    const btnApply = e.target.closest(".btn-apply-course");
    const row = e.target.closest("tr[data-course-id]");
    const id = row ? Number.parseInt(row.dataset.courseId, 10) : null;

    if (btnSelect && id) {
      setSelectedCourse(id);
      return;
    }

    if (btnApply && id) {
      const course = state.courses.find((c) => c.id === id);
      if (course) {
        setSelectedCourse(id);
        openOrderModalForCourse(course);
      }
      return;
    }

    // Клик по строке — выбрать курс
    if (row && id) setSelectedCourse(id);
  });

  qs("#tutorsTbody").addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-select-tutor");
    if (!btn) return;
    const id = Number.parseInt(btn.dataset.tutorId, 10);
    if (id) setSelectedTutor(id);
  });

  // Быстрая подача заявки по выбранному курсу
  qs("#quickApplyBtn").addEventListener("click", () => {
    const course = state.courses.find((c) => c.id === state.selectedCourseId);
    if (!course) {
      showAlert(getNotificationArea(), "Сначала выберите курс.", "warning");
      return;
    }
    openOrderModalForCourse(course);
  });

  // API key save
  qs("#apiKeySaveBtn").addEventListener("click", () => {
    const key = qs("#apiKeyInput").value.trim();
    if (!key) return;
    setApiKey(key);
    showAlert(getNotificationArea(), "API Key сохранён в браузере (localStorage).", "success");
    // eslint-disable-next-line no-undef
    bootstrap.Modal.getInstance(qs("#apiKeyModal")).hide();
    initData();
  });

  // Change API key from navbar
  qs("#changeApiKeyBtn").addEventListener("click", (e) => {
    e.preventDefault();
    openApiKeyModal();
  });

  // Order form submit
  qs("#orderForm").addEventListener("submit", onOrderSubmit);
}

document.addEventListener("DOMContentLoaded", () => {
  ensureApiKey();
  wireEvents();

  if (apiHasKey()) initData();
});
