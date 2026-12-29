// УКАЖИТЕ ЗДЕСЬ владельца GitHub и название публичного репозитория.
const GITHUB_USER = "YOUR_GITHUB_USERNAME";
const GITHUB_REPO = "YOUR_REPOSITORY_NAME";

const DIRECTIONS = [
  {
    id: "chem_tech",
    title: "Химическая технология",
    icon: "🧪",
    subjects: [
      { id: "hgs", title: "ХГС" },
      { id: "spec_org", title: "Спецглавы органики" },
      { id: "colloid", title: "Коллоидная химия" },
      { id: "fhma", title: "ФХМА" }
    ]
  },
  {
    id: "biotech",
    title: "Биотехнология",
    icon: "🧬",
    subjects: [
      { id: "ecology", title: "Экология" },
      { id: "colloid", title: "Коллоидная химия" },
      { id: "fhma", title: "ФХМА" }
    ]
  },
  {
    id: "mahp",
    title: "МАХП",
    icon: "⚙️",
    subjects: [
      { id: "ecology", title: "Экология" },
      { id: "colloid", title: "Коллоидная химия" },
      { id: "fhma", title: "ФХМА" }
    ]
  }
];

const app = document.getElementById("app");
const installButton = document.getElementById("installButton");
const connectionStatus = document.getElementById("connectionStatus");
const collator = new Intl.Collator("ru", { numeric: true, sensitivity: "base" });

let screen = "directions";
let selectedDirection = null;
let selectedSubject = null;
let lectures = [];
let lectureState = "idle";
let lectureError = "";
let searchTerm = "";
let requestNumber = 0;
let deferredInstallPrompt = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getApiUrl(path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${encodeURIComponent(GITHUB_USER)}/${encodeURIComponent(GITHUB_REPO)}/contents/${encodedPath}`;
}

function isGitHubConfigured() {
  return GITHUB_USER !== "YOUR_GITHUB_USERNAME" &&
    GITHUB_REPO !== "YOUR_REPOSITORY_NAME" &&
    GITHUB_USER.trim() !== "" &&
    GITHUB_REPO.trim() !== "";
}

function showDirections() {
  screen = "directions";
  selectedDirection = null;
  selectedSubject = null;
  requestNumber += 1;
  render();
}

function showSubjects(direction) {
  selectedDirection = direction;
  selectedSubject = null;
  screen = "subjects";
  render();
}

function showLectures(subject) {
  selectedSubject = subject;
  screen = "lectures";
  lectures = [];
  lectureState = "loading";
  lectureError = "";
  searchTerm = "";
  render();
  loadLectures();
}

function goBack() {
  if (screen === "lectures") {
    requestNumber += 1;
    screen = "subjects";
    selectedSubject = null;
    lectures = [];
    lectureState = "idle";
    searchTerm = "";
    render();
  } else if (screen === "subjects") {
    showDirections();
  }
}

function renderBackButton() {
  return `<button class="back-button" type="button" data-action="back"><span class="back-arrow" aria-hidden="true">←</span> Назад</button>`;
}

function renderDirections() {
  return `
    <section class="screen" aria-labelledby="pageTitle">
      <div class="page-intro">
        <p class="eyebrow">Библиотека материалов</p>
        <h1 id="pageTitle">Выберите направление</h1>
        <p class="page-description">Все лекции собраны в одном месте. Выберите своё направление, затем предмет — и откройте нужный PDF.</p>
      </div>
      <div class="direction-grid">
        ${DIRECTIONS.map((direction) => `
          <button class="direction-card" type="button" data-action="direction" data-id="${escapeHtml(direction.id)}">
            <span class="card-icon" aria-hidden="true">${direction.icon}</span>
            <span class="card-bottom">
              <span class="card-title">${escapeHtml(direction.title)}</span>
              <span class="card-arrow" aria-hidden="true">›</span>
            </span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
}

function renderSubjects() {
  if (!selectedDirection) return renderDirections();

  return `
    <section class="screen" aria-labelledby="pageTitle">
      <div class="screen-heading">
        ${renderBackButton()}
        <div class="page-intro">
          <p class="eyebrow">${escapeHtml(selectedDirection.title)}</p>
          <h1 id="pageTitle">Выберите предмет</h1>
          <p class="page-description">Откройте предмет, чтобы увидеть доступные лекции.</p>
        </div>
      </div>
      <div class="subject-list">
        ${selectedDirection.subjects.map((subject) => `
          <button class="subject-card" type="button" data-action="subject" data-id="${escapeHtml(subject.id)}">
            <span>
              <span class="card-title">${escapeHtml(subject.title)}</span>
              <span class="subject-hint">Список PDF-лекций</span>
            </span>
            <span class="card-arrow" aria-hidden="true">›</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
}

function renderLoadingState() {
  return `
    <div class="state-card" role="status">
      <span class="spinner" aria-hidden="true"></span>
      <span class="state-title">Загружаем лекции</span>
      <span class="state-text">Получаем список PDF-файлов из GitHub.</span>
    </div>
  `;
}

function renderErrorState() {
  return `
    <div class="state-card" role="alert">
      <span class="state-icon" aria-hidden="true">⚠️</span>
      <span class="state-title">Не удалось загрузить лекции</span>
      <span class="state-text">${escapeHtml(lectureError)}</span>
      <button class="retry-button" type="button" data-action="retry">Повторить запрос</button>
    </div>
  `;
}

function renderEmptyState() {
  return `
    <div class="state-card">
      <span class="state-icon" aria-hidden="true">📂</span>
      <span class="state-title">Пока нет PDF-файлов</span>
      <span class="state-text">В папке этого предмета пока не найдено PDF-лекций. Добавьте PDF в репозиторий GitHub — список обновится автоматически.</span>
    </div>
  `;
}

function renderLectureList() {
  return `
    <div class="list-toolbar">
      <label class="search-wrap" for="lectureSearch">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.8"/>
          <path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
        <input class="search-input" id="lectureSearch" type="search" placeholder="Найти лекцию по номеру или названию" value="${escapeHtml(searchTerm)}" autocomplete="off">
      </label>
      <span class="list-count">Найдено лекций: ${lectures.length}</span>
    </div>
    <ul class="lecture-list" id="lectureList">
      ${lectures.map((lecture, index) => `
        <li class="lecture-item" data-search="${escapeHtml(`${lecture.name} ${lecture.title}`.toLocaleLowerCase("ru"))}">
          <a class="lecture-link" href="${escapeHtml(lecture.url)}" target="_blank" rel="noopener noreferrer">
            <span class="lecture-number">${String(index + 1).padStart(2, "0")}</span>
            <span class="lecture-title">${escapeHtml(lecture.title)}<span class="lecture-meta">PDF · Открыть для чтения</span></span>
            <span class="lecture-open" aria-hidden="true">↗</span>
          </a>
        </li>
      `).join("")}
    </ul>
    <p class="empty-filter" id="emptyFilter">По вашему запросу ничего не найдено.</p>
  `;
}

function renderLectures() {
  if (!selectedDirection || !selectedSubject) return renderDirections();

  let content = "";
  if (lectureState === "loading") content = renderLoadingState();
  else if (lectureState === "error") content = renderErrorState();
  else if (lectures.length === 0) content = renderEmptyState();
  else content = renderLectureList();

  return `
    <section class="screen" aria-labelledby="pageTitle">
      <div class="screen-heading">
        ${renderBackButton()}
        <div class="page-intro">
          <p class="eyebrow">${escapeHtml(selectedDirection.title)} · ${escapeHtml(selectedSubject.title)}</p>
          <h1 id="pageTitle">Список лекций</h1>
          <p class="page-description">Выберите файл, чтобы открыть его в новой вкладке браузера.</p>
        </div>
      </div>
      ${content}
    </section>
  `;
}

function render() {
  if (screen === "subjects") app.innerHTML = renderSubjects();
  else if (screen === "lectures") app.innerHTML = renderLectures();
  else app.innerHTML = renderDirections();
}

async function loadLectures() {
  const thisRequest = ++requestNumber;

  if (!isGitHubConfigured()) {
    lectureState = "error";
    lectureError = "Сначала откройте app.js и укажите свои данные в константах GITHUB_USER и GITHUB_REPO.";
    render();
    return;
  }

  const folderPath = `lectures/${selectedDirection.id}/${selectedSubject.id}`;

  try {
    const response = await fetch(getApiUrl(folderPath), {
      headers: { Accept: "application/vnd.github+json" }
    });

    if (!response.ok) {
      let apiMessage = "";
      try {
        const body = await response.json();
        apiMessage = body.message || "";
      } catch (_) {
        // Ответ GitHub может быть не в формате JSON.
      }

      if (response.status === 404) {
        throw new Error(`Папка «${folderPath}» не найдена. Проверьте структуру папок в репозитории и убедитесь, что репозиторий публичный.`);
      }
      if (response.status === 403) {
        throw new Error("GitHub временно ограничил количество запросов. Попробуйте обновить список позднее.");
      }
      throw new Error(apiMessage || `GitHub вернул ошибку ${response.status}. Проверьте имя репозитория и подключение к интернету.`);
    }

    const entries = await response.json();
    if (!Array.isArray(entries)) {
      throw new Error("GitHub вернул неожиданный ответ. Убедитесь, что указанный путь ведёт к папке с лекциями.");
    }

    const pdfFiles = entries
      .filter((entry) => entry.type === "file" && typeof entry.name === "string" && entry.name.toLowerCase().endsWith(".pdf"))
      .map((entry) => {
        const title = entry.name.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim();
        const displayTitle = /^\d+$/.test(title) ? `Лекция ${title}` : title;
        return {
          name: entry.name,
          title: displayTitle || entry.name,
          url: entry.download_url || ""
        };
      })
      .filter((entry) => entry.url)
      .sort((a, b) => collator.compare(a.name, b.name));

    if (thisRequest !== requestNumber || screen !== "lectures") return;

    lectures = pdfFiles;
    lectureState = "ready";
    lectureError = "";
    render();
  } catch (error) {
    if (thisRequest !== requestNumber || screen !== "lectures") return;
    lectureState = "error";
    lectureError = error instanceof Error ? error.message : "Неизвестная ошибка при обращении к GitHub.";
    render();
  }
}

app.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;

  const action = control.dataset.action;
  if (action === "back") {
    goBack();
  } else if (action === "direction") {
    const direction = DIRECTIONS.find((item) => item.id === control.dataset.id);
    if (direction) showSubjects(direction);
  } else if (action === "subject") {
    const subject = selectedDirection?.subjects.find((item) => item.id === control.dataset.id);
    if (subject) showLectures(subject);
  } else if (action === "retry") {
    lectureState = "loading";
    lectureError = "";
    render();
    loadLectures();
  }
});

app.addEventListener("input", (event) => {
  if (event.target.id !== "lectureSearch") return;
  searchTerm = event.target.value;
  const query = searchTerm.trim().toLocaleLowerCase("ru");
  const items = app.querySelectorAll(".lecture-item");
  let visibleCount = 0;

  items.forEach((item) => {
    const matches = item.dataset.search.includes(query);
    item.hidden = !matches;
    if (matches) visibleCount += 1;
  });

  const emptyFilter = document.getElementById("emptyFilter");
  if (emptyFilter) emptyFilter.classList.toggle("is-visible", visibleCount === 0);
});

// Возвращение на первый экран при нажатии на логотип.
document.getElementById("homeLink").addEventListener("click", (event) => {
  event.preventDefault();
  showDirections();
});

// Отображаем состояние сети: ранее открытая оболочка приложения доступна и офлайн.
function updateConnectionStatus() {
  const online = navigator.onLine;
  connectionStatus.textContent = online ? "Онлайн" : "Офлайн";
  connectionStatus.classList.toggle("is-offline", !online);
}
window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
updateConnectionStatus();

// Установка PWA в браузерах, поддерживающих стандартный запрос установки.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  deferredInstallPrompt = null;
});

// Service Worker кэширует файлы интерфейса и ответы GitHub API для повторного доступа.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Не удалось зарегистрировать Service Worker:", error);
    });
  });
}

render();
