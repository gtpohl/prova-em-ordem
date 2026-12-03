"use strict";

const RoomReport = (() => {
  const ink = "#142c28";
  const green = "#185644";
  const muted = "#50635d";
  const line = "#a8bcae";
  const colors = {1: "#d5efdc", 2: "#f9e9a4", 3: "#ffffff"};
  const heading = (text, pageBreak) => ({text, style: "heading", pageBreak});
  const small = text => ({text, color: muted, margin: [0, 0, 0, 7]});
  const rule = {
    hLineWidth: () => 0.5, vLineWidth: () => 0.5,
    hLineColor: () => line, vLineColor: () => line
  };

  function attendance(page) {
    const body = [];
    for (const row of page.querySelectorAll("tr")) {
      const cells = [];
      for (const cell of row.cells) {
        const entry = {text: cell.textContent, bold: cell.tagName === "TH"};
        if (cell.classList.contains("number-col") || cell.classList.contains("origin-col") || cell.classList.contains("itinerary-col")) entry.alignment = "center";
        if (cell.tagName === "TH") entry.fillColor = "#eaf3ea";
        if (cell.colSpan > 1) entry.colSpan = cell.colSpan;
        cells.push(entry);
        for (let index = 1; index < cell.colSpan; index++) cells.push({});
      }
      body.push(cells);
    }

    const widths = page.querySelector(".itinerary-col") ? [28, 62, "*", 68, 108] : [28, 70, "*", 114];
    return [
      heading(page.querySelector("h1").textContent, "before"),
      small([...page.querySelectorAll(".attendance-metadata span")].map(el => el.textContent).join("   ·   ")),
      {text: page.querySelector("p:last-of-type").textContent, bold: true, margin: [0, 0, 0, 8]},
      {
        fontSize: 8.5,
        table: {headerRows: 1, dontBreakRows: true, widths, heights: 12, body},
        layout: {...rule, paddingTop: () => 1.25, paddingBottom: () => 1.25}
      }
    ];
  }

  function map(page, columns) {
    const contents = [heading(page.querySelector("h1").textContent, "before")];
    const seats = [...page.querySelectorAll(".seat-grid .seat")];
    if (!seats.length) {
      contents.push(small(page.querySelector("p").textContent));
      return contents;
    }

    contents.push(small(page.querySelector(".muted").textContent));
    const legend = [...page.querySelectorAll(".map-legend li")].map(label => ({
      text: label.textContent,
      color: ink,
      background: colors[label.dataset.series] ?? "#ffffff",
      margin: [0, 0, 0, 2]
    }));
    contents.push({columns: legend, columnGap: 6, fontSize: 7.5, margin: [0, 0, 0, 8]});
    for (const note of page.querySelectorAll(".map-note, .map-removal-note")) contents.push(small(note.textContent));
    contents.push({text: page.querySelector(".board").textContent, bold: true, color: green, alignment: "center", margin: [0, 3, 0, 8]});

    const removed = page.querySelector(".map-removed-column");
    const gap = {4: 15, 5: 9, 6: 4}[columns];
    const widths = [];
    for (let column = 0; column < columns; column++) {
      if (column) widths.push(gap);
      widths.push("*");
    }
    if (removed) widths.push(9, 58);

    const rowCount = Math.ceil(seats.length / columns);
    const body = [];
    for (let row = 0; row < rowCount; row++) {
      const cells = [];
      for (let column = 0; column < columns; column++) {
        if (column) cells.push("");
        const seat = seats[row * columns + column];
        const name = seat?.querySelector(".seat-name");
        const itinerary = seat?.querySelector(".seat-itinerary");
        cells.push(seat ? {
          stack: [
            {text: name?.textContent ?? seat.textContent},
            ...(itinerary ? [{text: itinerary.textContent, bold: false, fontSize: 7.5, margin: [0, 1, 0, 0]}] : [])
          ],
          fontSize: seat.querySelector(".compact") ? 7.5 : 8.5,
          bold: true,
          alignment: "center",
          margin: itinerary ? [4, 5, 4, 5] : [4, 8, 4, 8],
          fillColor: colors[seat.dataset.series] ?? "#ffffff",
          border: [true, true, true, true]
        } : "");
      }
      if (removed) {
        cells.push("", row === 0 ? {
          text: removed.textContent,
          alignment: "center",
          bold: true,
          fontSize: 7.5,
          color: "#234257",
          fillColor: "#edf3f7",
          border: [true, true, true, true],
          margin: [2, 8, 2, 0],
          rowSpan: rowCount
        } : "");
      }
      body.push(cells);
    }
    contents.push({
      table: {widths, heights: 36, dontBreakRows: true, body},
      layout: {...rule, defaultBorder: false, paddingLeft: () => 0, paddingRight: () => 0}
    });
    return contents;
  }

  function create({result, assessment, date, attendancePages, maps}) {
    const total = result.rooms.reduce((sum, room) => sum + room.students.length, 0);
    const rooms = result.rooms.map(room => [`Sala ${room.number}`, String(room.students.length)]);
    return pdfMake.createPdf({
      pageSize: "A4",
      pageMargins: [34, 34, 34, 38],
      info: {title: "Prova em Ordem · Sorteio, listas e mapas", author: "Prova em Ordem"},
      defaultStyle: {fontSize: 10, color: ink},
      styles: {heading: {bold: true, fontSize: 18, color: green, margin: [0, 0, 0, 12]}},
      footer: (current, count) => ({text: `${current} / ${count}`, alignment: "right", fontSize: 8, color: muted, margin: [34, 5, 34, 0]}),
      content: [
        heading("Resultado do sorteio"),
        small(assessment ? `Avaliação: ${assessment}` : "Avaliação _________________________________"),
        small(`Data: ${date}`),
        small(`Planilha: ${result.filename}`),
        small(`Turmas: ${result.classes.join(", ")}`),
        {text: `${total} alunos distribuídos em ${rooms.length} sala(s)`, bold: true, margin: [0, 4, 0, 10]},
        {
          table: {headerRows: 1, widths: [200, 120], body: [[
            {text: "Sala", bold: true, fillColor: "#eaf3ea"},
            {text: "Alunos alocados", bold: true, fillColor: "#eaf3ea"}
          ], ...rooms]},
          layout: rule
        },
        ...attendancePages.flatMap(attendance),
        ...maps.flatMap(({page, columns}) => map(page, columns))
      ]
    });
  }

  return {create};
})();
