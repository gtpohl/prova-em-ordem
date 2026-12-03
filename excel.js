"use strict";

const ROOMS = [13, 14, 16, 17, 18, 19, 20];
const CAPACITY = 35;
const DEFAULT_COLUMNS = 5;
const mapCache = new WeakMap();
const mapFilters = new WeakMap();
const STORAGE_KEY = "sala-de-prova:v2";
const LEGACY_KEY = "sala-de-prova:v1";
const $ = id => document.getElementById(id);
const collator = new Intl.Collator("pt-BR", {sensitivity: "base", numeric: true});
let importing = false;

function byOrigin(students, groupBy = student => student.origin) {
  const groups = new Map();
  for (const student of students) {
    const key = groupBy(student);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(student);
  }
  return groups;
}

function shuffle(values) {
  const shuffled = values.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function distribute(students, roomNumbers) {
  const rooms = shuffle(roomNumbers).map(number => ({number, students: []}));
  let next = 0;
  // Balance classes and spread the grade levels represented in the Itinerários sheet.
  const groups = byOrigin(students, student => student.itinerary === undefined
    ? student.origin
    : JSON.stringify([student.origin, Seating.studentSeries(student)]));
  for (const group of shuffle([...groups.values()])) {
    for (const student of shuffle(group)) {
      const {enrollment, ...placement} = student;
      rooms[next].students.push(placement);
      next = (next + 1) % rooms.length;
    }
  }
  for (const room of rooms) {
    room.students.sort((a, b) => collator.compare(a.name, b.name) ||
      collator.compare(a.origin, b.origin) || (a.callNumber ?? 0) - (b.callNumber ?? 0));
  }
  return rooms.sort((a, b) => a.number - b.number);
}

function duplicateEnrollments(students) {
  const seen = new Set();
  const duplicates = new Set();
  for (const student of students) {
    const enrollment = String(student.enrollment ?? "").trim();
    if (!enrollment) continue;
    if (seen.has(enrollment)) duplicates.add(enrollment);
    seen.add(enrollment);
  }
  return duplicates.size;
}

function restore() {
  const initial = {roster: null, rooms: ROOMS.slice(), classes: [], result: null};
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "null");
    if (old?.students?.length && !old.demo) {
      initial.roster = {
        id: "previous-import",
        filename: old.files?.join(" · ") || "Planilha importada anteriormente",
        students: old.students,
        skipped: []
      };
      initial.classes = [...byOrigin(old.students).keys()];
    }
  } catch {
    // The current session remains usable if storage is unavailable.
  }
  return initial;
}

let state = restore();

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function quantity(count, singular, plural = singular + "s") {
  return `${count} ${count === 1 ? singular : plural}`;
}

function notify(message = "", isError = false) {
  const notice = $("notice");
  notice.textContent = message;
  notice.classList.toggle("error", isError);
  notice.hidden = !message;
}

function save(snapshot = state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    const message = snapshot === state
      ? "Seu navegador não conseguiu salvar os dados. As escolhas continuam disponíveis enquanto a página estiver aberta."
      : "O navegador não conseguiu salvar o backup restaurado. Os dados atuais foram mantidos.";
    notify(message, true);
    return false;
  }
}

function isBackupState(snapshot) {
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const strings = value => Array.isArray(value) && value.every(item => typeof item === "string");
  const roomNumbers = numbers => Array.isArray(numbers) && numbers.every(number => ROOMS.includes(number)) &&
    new Set(numbers).size === numbers.length;
  const students = list => Array.isArray(list) && list.every(student => record(student) &&
    typeof student.name === "string" && typeof student.origin === "string" &&
    (student.itinerary === undefined || typeof student.itinerary === "string") &&
    (student.className === undefined || typeof student.className === "string"));
  if (!record(snapshot) || !roomNumbers(snapshot.rooms) || !strings(snapshot.classes)) return false;
  const {roster, result, mapColumns, assessmentName, assessmentDate} = snapshot;
  if (roster !== null && !(record(roster) && typeof roster.id === "string" &&
    typeof roster.filename === "string" && students(roster.students) && strings(roster.skipped))) return false;
  if (result !== null && !(record(result) && typeof result.stamp === "string" &&
    typeof result.filename === "string" && strings(result.classes) && Array.isArray(result.rooms) &&
    result.rooms.every(room => record(room) && students(room.students) && room.students.length <= CAPACITY) &&
    roomNumbers(result.rooms.map(room => room.number)))) return false;
  if (mapColumns !== undefined && !(record(mapColumns) &&
    Object.entries(mapColumns).every(([room, columns]) => ROOMS.includes(Number(room)) && [4, 5, 6].includes(columns)))) return false;
  if (assessmentName !== undefined && typeof assessmentName !== "string") return false;
  return assessmentDate === undefined || (typeof assessmentDate === "string" &&
    (assessmentDate === "" || /^\d{4,}-\d{2}-\d{2}$/.test(assessmentDate)));
}

function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function saveBackup() {
  const contents = JSON.stringify({format: "prova-em-ordem", version: 1, state});
  downloadFile(new Blob([contents], {type: "application/json"}), "prova-em-ordem-backup.json");
  notify("Download do backup iniciado.");
}

async function restoreBackup(file) {
  if (!file || $("restore-backup").disabled) return;
  $("restore-backup").disabled = true;
  try {
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      return notify("Não foi possível ler o backup. Selecione um arquivo salvo pelo Prova em Ordem.", true);
    }
    if (backup?.format !== "prova-em-ordem" || backup.version !== 1 || !isBackupState(backup.state)) {
      return notify("Arquivo de backup inválido ou incompatível. Os dados atuais foram mantidos.", true);
    }
    if (importing) return notify("Aguarde a importação da planilha terminar para restaurar o backup.", true);
    if ((state.roster || state.result) && !window.confirm("Restaurar este backup e substituir os dados atuais deste navegador?")) return;
    if (!save(backup.state)) return;
    state = backup.state;
    assessmentNameInput.value = state.assessmentName ?? "";
    assessmentDateInput.value = state.assessmentDate ?? "";
    $("printout").replaceChildren();
    renderSetup();
    renderResults();
    renderMapTools();
    notify("Backup restaurado.");
  } finally {
    $("restore-backup").disabled = false;
    $("backup-file").value = "";
  }
}

function changeSelection(key, value, checked) {
  if (checked) state[key].push(value);
  else state[key] = state[key].filter(item => item !== value);
  notify();
  renderCapacity();
  save();
}

function option(key, value, title, count) {
  const label = el("label", undefined, "option");
  const check = el("input");
  check.type = "checkbox";
  check.checked = state[key].includes(value);
  check.addEventListener("change", () => changeSelection(key, value, check.checked));
  label.append(check, el("strong", title));
  if (count !== undefined) label.append(el("small", quantity(count, "aluno")));
  return label;
}

function renderSetup() {
  $("room-options").replaceChildren(...ROOMS.map(number => option("rooms", number, `Sala ${number}`)));
  const roster = state.roster;
  const groups = byOrigin(roster?.students ?? []);
  const classes = $("class-options");
  classes.replaceChildren(...[...groups].map(([name, students]) => option("classes", name, name, students.length)));
  $("classes-empty").hidden = !!groups.size;
  $("all-classes").disabled = $("none-classes").disabled = !groups.size;
  $("file-summary").textContent = roster
    ? `${roster.filename} · ${quantity(roster.students.length, "aluno")} em ${quantity(groups.size, "turma")}`
    : "Importe um Excel .xlsx com uma aba por turma e uma coluna Nome.";
  $("choose-file").textContent = roster ? "Trocar planilha" : "Importar Excel";
  $("demo").hidden = !!roster;
  const skipped = roster?.skipped ?? [];
  $("skipped").hidden = !skipped.length;
  $("skipped").textContent = skipped.length ? `Sem alunos reconhecidos nas abas ${skipped.join(", ")}.` : "";
  renderCapacity();
}

function selectedStudents() {
  const classes = new Set(state.classes);
  return (state.roster?.students ?? []).filter(student => classes.has(student.origin));
}

function selectionStamp() {
  return JSON.stringify([state.roster?.id, ROOMS.filter(number => state.rooms.includes(number)), state.classes.slice().sort()]);
}

function renderCapacity() {
  const students = selectedStudents().length;
  const seats = state.rooms.length * CAPACITY;
  const summary = $("capacity-summary");
  summary.textContent = `${quantity(students, "aluno selecionado", "alunos selecionados")} · ${quantity(seats, "lugar", "lugares")} em ${quantity(state.rooms.length, "sala")}`;
  let detail = "Os alunos serão distribuídos entre as salas selecionadas.";
  if (!state.roster) detail = "Importe a planilha para começar.";
  else if (!state.rooms.length) detail = "Selecione ao menos uma sala de aplicação.";
  else if (!students) detail = "Selecione ao menos uma turma.";
  else if (students > seats) {
    const needed = Math.ceil(students / CAPACITY);
    detail = needed > ROOMS.length
      ? `Faltam ${quantity(students - seats, "lugar", "lugares")}. Faça a aplicação em etapas, escolhendo menos turmas por sorteio.`
      : `Faltam ${quantity(students - seats, "lugar", "lugares")}. Selecione pelo menos ${quantity(needed, "sala")} ou reduza o número de turmas.`;
  }
  $("capacity-detail").textContent = detail;
  summary.closest(".action-bar").classList.toggle("over", students > seats);
  $("draw").disabled = importing || !students || !seats || students > seats;
  $("previous-result").hidden = !state.result || state.result.stamp === selectionStamp();
}

function setSelection(key, values) {
  state[key] = values;
  notify();
  renderSetup();
  save();
}

function setRoster(filename, students, skipped) {
  state.roster = {id: crypto.randomUUID(), filename, students, skipped};
  state.classes = [...byOrigin(students).keys()];
  notify();
  renderSetup();
  save();
}

async function loadWorkbook(file) {
  if (!file || importing) return;
  if (!/\.xlsx$/i.test(file.name)) return notify("Escolha um arquivo no formato .xlsx.", true);
  if (file.size > 25 * 1024 * 1024) return notify("Escolha uma planilha de até 25 MB.", true);
  importing = true;
  $("choose-file").disabled = true;
  $("demo").disabled = true;
  renderCapacity();
  notify("Lendo a planilha…");
  try {
    const {students, skipped} = await Excel.read(await file.arrayBuffer());
    setRoster(file.name, students, skipped);
  } catch (error) {
    const message = error instanceof RangeError ? "O arquivo está incompleto ou não é uma planilha .xlsx válida." : error.message;
    notify(message, true);
  } finally {
    importing = false;
    $("choose-file").disabled = false;
    $("demo").disabled = false;
    $("file").value = "";
    renderCapacity();
  }
}

function runDraw() {
  const students = selectedStudents();
  if (importing || !students.length || !state.rooms.length || students.length > state.rooms.length * CAPACITY) return;
  const duplicates = duplicateEnrollments(students);
  if (duplicates) {
    return notify(`Há ${quantity(duplicates, "matrícula repetida", "matrículas repetidas")} nas abas selecionadas. Confira a planilha antes de sortear.`, true);
  }
  const stamp = selectionStamp();
  if (state.result?.stamp === stamp && !window.confirm("Fazer um novo sorteio e substituir a distribuição atual?")) return;
  state.result = {
    stamp,
    filename: state.roster.filename,
    classes: state.classes.slice(),
    rooms: distribute(students, state.rooms)
  };
  notify();
  renderResults();
  renderMapTools();
  renderCapacity();
  save();
  $("results-title").focus();
}

const attendanceSeries = [1, 2, 3];

function attendanceSummary(students) {
  const counts = new Map(attendanceSeries.map(series => [series, 0]));
  for (const student of students) {
    const series = Seating.studentSeries(student);
    counts.set(series, (counts.get(series) ?? 0) + 1);
  }
  return [...counts].map(([series, count]) =>
    `${series ? `${series}ª série` : "Série não identificada"}: ${quantity(count, "aluno")}`
  ).join(" · ");
}

function attendanceTable(room) {
  const table = el("table");
  table.setAttribute("aria-label", `Lista de presença da sala ${room.number}`);
  const hasItinerary = room.students.some(student => student.itinerary !== undefined);
  const columns = [["", "number-col"], ["Turma", "origin-col"], ["Nome do aluno"]];
  if (hasItinerary) columns.push(["Itinerário", "itinerary-col"]);
  columns.push(["Assinatura", "signature-col"]);
  const heading = el("tr");
  for (const [title, className] of columns) {
    const column = el("th", title, className);
    column.scope = "col";
    if (className === "number-col") column.setAttribute("aria-label", "Ordem na sala");
    heading.append(column);
  }
  const head = el("thead");
  head.append(heading);
  const body = el("tbody");
  for (const [index, student] of room.students.entries()) {
    const row = el("tr");
    row.append(
      el("td", String(index + 1), "number-col"),
      el("td", student.className || student.origin, "origin-col"),
      el("td", student.name)
    );
    if (hasItinerary) row.append(el("td", student.itinerary || (student.itinerary === "" ? "Não informado" : ""), "itinerary-col"));
    row.append(el("td"));
    body.append(row);
  }
  if (!room.students.length) {
    const row = el("tr");
    const empty = el("td", "Nenhum aluno alocado.");
    empty.colSpan = columns.length;
    row.append(empty);
    body.append(row);
  }
  const footer = el("tfoot", undefined, "attendance-absences");
  for (const series of attendanceSeries) {
    const row = el("tr");
    const label = el("th", `Faltas ${series}ª série`);
    label.scope = "row";
    label.colSpan = 2;
    const space = el("td");
    space.colSpan = columns.length - 2;
    row.append(label, space);
    footer.append(row);
  }
  table.append(head, body, footer);
  return table;
}

function attendanceMetadata() {
  return {
    assessment: (state.assessmentName ?? "").trim(),
    date: state.assessmentDate?.split("-").reverse().join("/") || "____ / ____ / ______"
  };
}

function attendancePage(room, {assessment, date}) {
  const page = el("section", undefined, "print-room print-attendance");
  const metadata = el("p", undefined, "attendance-metadata");
  metadata.append(
    el("span", assessment ? `Avaliação: ${assessment}` : "Avaliação _________________________________"),
    el("span", `Data: ${date}`)
  );
  page.append(
    el("h1", `Lista de presença · Sala ${room.number}`),
    metadata,
    el("p", attendanceSummary(room.students)),
    attendanceTable(room)
  );
  return page;
}

function printRooms(rooms) {
  const metadata = attendanceMetadata();
  $("printout").replaceChildren(...rooms.map(room => attendancePage(room, metadata)));
  window.print();
}

function saveAll() {
  const result = state.result;
  if (!result) return notify("Faça o sorteio antes de salvar os documentos.", true);
  const metadata = attendanceMetadata();
  const button = $("save-all");
  button.disabled = true;
  notify("Preparando o PDF…");
  try {
    const attendancePages = result.rooms.map(room => attendancePage(room, metadata));
    const maps = result.rooms.map(room => {
      const columns = columnsFor(room);
      return {page: roomMap(room, columns, true), columns};
    });
    const unavailable = maps.filter(({page}, index) =>
      result.rooms[index].students.length && !page.querySelector(".seat-grid")).length;
    RoomReport.create({result, ...metadata, attendancePages, maps}).getBlob(blob => {
      downloadFile(blob, "prova-em-ordem.pdf");
      button.disabled = false;
      notify(unavailable
        ? "PDF gerado. As salas sem um mapa válido foram sinalizadas no arquivo."
        : "Download do PDF iniciado.");
    });
  } catch {
    button.disabled = false;
    notify("Não foi possível gerar o PDF. Tente novamente.", true);
  }
}

function renderResults() {
  const result = state.result;
  $("results").hidden = !result;
  if (!result) return;
  const total = result.rooms.reduce((sum, room) => sum + room.students.length, 0);
  $("results-summary").textContent = `${quantity(total, "aluno")} em ${quantity(result.rooms.length, "sala")} · ${result.filename} · ${result.classes.join(", ")}`;
  $("room-results").replaceChildren(...result.rooms.map((room, index) => {
    const details = el("details", undefined, "room-result");
    details.open = index === 0;
    const summary = el("summary", `Sala ${room.number}`);
    summary.append(el("span", ` · ${room.students.length}/${CAPACITY} lugares ocupados`));
    const actions = el("div", undefined, "room-summary");
    const print = el("button", `Imprimir sala ${room.number}`, "button secondary");
    print.type = "button";
    print.addEventListener("click", () => printRooms([room]));
    actions.append(el("p", attendanceSummary(room.students)), print);
    const table = el("div", undefined, "table-wrap");
    table.append(attendanceTable(room));
    details.append(summary, actions, table);
    return details;
  }));
}

function columnsFor(room) {
  const columns = state.mapColumns?.[room.number];
  return [4, 5, 6].includes(columns) ? columns : DEFAULT_COLUMNS;
}

function roomSeating(room, columns) {
  if (!mapCache.has(room)) mapCache.set(room, new Map());
  const cache = mapCache.get(room);
  if (!cache.has(columns)) cache.set(columns, Seating.arrangement(room, columns));
  return cache.get(columns);
}

function printedSeatName(name, columns, measure) {
  const words = name.trim().split(/\s+/);
  // Available text width in the A4 map after the gaps, borders and padding.
  const width = {4: 33, 5: 31, 6: 26}[columns] * 96 / 25.4;

  function fits(fontSize) {
    if (measure) measure.font = `bold ${fontSize}pt system-ui, sans-serif`;
    const textWidth = text => measure ? measure.measureText(text).width : text.length * fontSize * .75;
    let lines = 1;
    let line = "";
    for (const word of words) {
      if (textWidth(word) > width) return false;
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next) <= width) {
        line = next;
      } else {
        lines++;
        line = word;
      }
      if (lines > 3) return false;
    }
    return true;
  }

  if (fits(8.5)) return el("strong", name, "seat-name");
  if (words.length <= 2 || fits(7.5)) return el("strong", name, "seat-name compact");
  const middle = words.slice(1, -1).map(word => `${Array.from(word)[0]}.`);
  const shortName = [words[0], ...middle, words.at(-1)].join(" ");
  return el("strong", shortName, "seat-name compact");
}

function connectMapFilters(room, buttons, cards, reset, status) {
  if (!mapFilters.has(room)) mapFilters.set(room, new Set());
  const selected = mapFilters.get(room);

  function update() {
    let visible = 0;
    for (const [origin, seats] of cards) {
      const show = !selected.size || selected.has(origin);
      if (show) visible += seats.length;
      for (const seat of seats) seat.classList.toggle("seat-filtered", !show);
    }
    for (const [origin, button] of buttons) {
      button.setAttribute("aria-pressed", String(selected.has(origin)));
    }
    status.textContent = selected.size
      ? `${visible} de ${room.students.length} alunos visíveis.`
      : "Todas as turmas visíveis.";
  }

  for (const [origin, button] of buttons) {
    button.addEventListener("click", () => {
      if (selected.has(origin)) selected.delete(origin);
      else selected.add(origin);
      update();
    });
  }
  reset.addEventListener("click", () => {
    selected.clear();
    update();
  });
  update();
}

function roomMap(room, columns, printing = false) {
  const page = el(printing ? "section" : "div", undefined, printing ? "print-room map-sheet" : "map-sheet");
  const seats = roomSeating(room, columns);
  const heading = el(printing ? "h1" : "h3", `Mapa de sala · Sala ${room.number}`);
  page.append(heading);
  if (!seats) {
    page.append(el("p", "O site não encontrou um mapa sem alunos da mesma série em carteiras imediatamente vizinhas, mesmo com uma carteira livre. Tente outra quantidade de colunas ou redistribua os alunos entre mais salas.", "empty"));
    return page;
  }
  if (!seats.length) {
    page.append(el("p", "Nenhum aluno alocado nesta sala.", "empty"));
    return page;
  }

  const rows = Math.ceil(seats.length / columns);
  const free = seats.length - room.students.length;
  const caption = `${quantity(room.students.length, "aluno")} · ${quantity(rows, "fileira")} · ${quantity(columns, "coluna")}`;
  page.append(el("p", free ? `${caption} · 1 carteira livre` : caption, "muted"));
  const legend = el("ul", undefined, printing ? "map-legend" : "map-legend map-legend-interactive");
  const origins = [...new Set(room.students.map(student => student.origin))].sort(collator.compare);
  const buttons = new Map();
  const cards = new Map();
  if (!printing) legend.setAttribute("aria-label", "Filtrar o mapa por turma");
  const studentsByOrigin = byOrigin(room.students);
  for (const origin of origins) {
    const group = studentsByOrigin.get(origin);
    const series = Seating.seriesFor(origin);
    const text = group.some(student => student.itinerary !== undefined)
      ? origin
      : `${origin} · ${series ? `${series}ª série` : "série sem identificação"}`;
    const label = el("li", printing ? text : undefined);
    if (series) label.dataset.series = series;
    if (!printing) {
      const button = el("button", text);
      button.type = "button";
      buttons.set(origin, button);
      cards.set(origin, []);
      label.append(button);
    }
    legend.append(label);
  }
  page.append(legend);
  const reset = el("button", "Mostrar todas", "link-button");
  const status = el("span", undefined, "muted");
  if (!printing) {
    const actions = el("div", undefined, "map-filter-actions");
    reset.type = "button";
    status.setAttribute("role", "status");
    actions.append(reset, status);
    page.append(actions);
  }
  if (room.students.some(student => !Seating.studentSeries(student))) {
    page.append(el("p", "Abas com série sem identificação são tratadas como uma única série. Use nomes como M-1M1 ou 1º A para identificá-las.", "map-note"));
  }
  const scroll = el("div", undefined, "map-scroll");
  const suggestRemoval = columns === 4;
  if (suggestRemoval) {
    const note = el("p", undefined, "map-removal-note");
    note.append(
      el("strong", "Retire uma das colunas."),
      " A coluna tracejada é apenas uma sugestão."
    );
    page.append(note);
  }
  const layout = el("div", undefined, suggestRemoval ? "map-layout has-removal" : "map-layout");
  layout.style.setProperty("--columns", columns);
  const grid = el("ol", undefined, "seat-grid");
  const measure = printing ? document.createElement("canvas").getContext("2d") : null;
  for (const student of seats) {
    const seat = el("li", undefined, student ? "seat" : "seat seat-empty");
    if (student) {
      const series = Seating.studentSeries(student);
      if (series) seat.dataset.series = series;
      seat.append(printing
        ? printedSeatName(student.name, columns, measure)
        : el("strong", student.name, "seat-name"));
      if (student.itinerary !== undefined) {
        seat.append(el("span", student.itinerary || "Não informado", "seat-itinerary"));
      }
      if (!printing) cards.get(student.origin).push(seat);
    } else {
      seat.append(el("strong", "Livre"));
    }
    grid.append(seat);
  }
  layout.append(el("div", "Lousa · frente da sala", "board"), grid);
  if (suggestRemoval) {
    const removedColumn = el("div", undefined, "map-removed-column");
    removedColumn.append(el("span", "Coluna"), " ", el("span", "a retirar"));
    layout.append(removedColumn);
  }
  scroll.append(layout);
  page.append(scroll);
  if (!printing) connectMapFilters(room, buttons, cards, reset, status);
  return page;
}

function currentMapRoom() {
  const number = Number($("map-room").value);
  return state.result?.rooms.find(room => room.number === number);
}

function renderMapPreview() {
  const room = currentMapRoom();
  if (!room) return;
  const columns = columnsFor(room);
  $("map-columns").value = String(columns);
  $("map-notice").hidden = true;
  $("print-map").disabled = roomSeating(room, columns) === null;
  $("map-preview").replaceChildren(roomMap(room, columns));
}

function renderMapTools() {
  const result = state.result;
  $("maps").hidden = !result;
  if (!result) return;
  const select = $("map-room");
  const previous = select.value;
  select.replaceChildren(...result.rooms.map(room => new Option(`Sala ${room.number}`, String(room.number))));
  if (result.rooms.some(room => String(room.number) === previous)) select.value = previous;
  renderMapPreview();
}

function printMaps(rooms) {
  const missing = rooms.filter(room => roomSeating(room, columnsFor(room)) === null);
  const notice = $("map-notice");
  notice.hidden = !missing.length;
  if (missing.length) {
    notice.textContent = `A impressão completa requer mapas válidos. Revise ${missing.map(room => `Sala ${room.number}`).join(", ")}.`;
    return;
  }
  $("printout").replaceChildren(...rooms.map(room => roomMap(room, columnsFor(room), true)));
  window.print();
}

$("map-room").addEventListener("change", renderMapPreview);
$("map-columns").addEventListener("change", event => {
  const room = currentMapRoom();
  if (!room) return;
  state.mapColumns ??= {};
  state.mapColumns[room.number] = Number(event.target.value);
  renderMapPreview();
  save();
});
$("print-map").addEventListener("click", () => {
  const room = currentMapRoom();
  if (room) printMaps([room]);
});
$("print-all-maps").addEventListener("click", () => printMaps(state.result.rooms));

$("choose-file").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", event => loadWorkbook(event.target.files[0]));
$("all-rooms").addEventListener("click", () => setSelection("rooms", ROOMS.slice()));
$("none-rooms").addEventListener("click", () => setSelection("rooms", []));
$("all-classes").addEventListener("click", () => setSelection("classes", [...byOrigin(state.roster.students).keys()]));
$("none-classes").addEventListener("click", () => setSelection("classes", []));
$("draw").addEventListener("click", runDraw);
const assessmentNameInput = $("assessment-name");
assessmentNameInput.value = state.assessmentName ?? "";
assessmentNameInput.addEventListener("input", () => {
  state.assessmentName = assessmentNameInput.value;
  save();
});
const assessmentDateInput = $("assessment-date");
assessmentDateInput.value = state.assessmentDate ?? "";
assessmentDateInput.addEventListener("input", () => {
  state.assessmentDate = assessmentDateInput.value;
  save();
});
$("save-all").addEventListener("click", saveAll);
$("save-backup").addEventListener("click", saveBackup);
$("restore-backup").addEventListener("click", () => $("backup-file").click());
$("backup-file").addEventListener("change", event => restoreBackup(event.target.files[0]));
$("print-all").addEventListener("click", () => printRooms(state.result.rooms));
$("demo").addEventListener("click", () => {
  const names = ["Ana", "Bruno", "Célia", "Daniel", "Eva", "Fábio", "Gabriela", "Hugo"];
  const students = ["1º A", "1º B", "2º A", "2º B", "3º A", "3º B", "3º C"].flatMap((origin, index) =>
    names.map((name, position) => ({name: `${name} Exemplo ${index + 1}`, origin, callNumber: position + 1})));
  setRoster("Dados fictícios", students, []);
});

renderSetup();
renderResults();
renderMapTools();
