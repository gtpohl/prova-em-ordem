"use strict";

const Excel = (() => {
  const decoder = new TextDecoder();
  const normalize = value => String(value ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const localElements = (root, tag) => Array.from(root.getElementsByTagNameNS("*", tag));
  const xlsxError = () => new Error("Não foi possível ler este arquivo. Use uma planilha Excel .xlsx sem senha.");

  function unzip(buffer) {
    const view = new DataView(buffer);
    let end = view.byteLength - 22;
    const limit = Math.max(0, end - 65535);
    while (end >= limit) {
      if (view.getUint32(end, true) === 0x06054b50 && end + 22 + view.getUint16(end + 20, true) === view.byteLength) break;
      end--;
    }
    if (end < limit) throw xlsxError();
    const entries = new Map();
    const count = view.getUint16(end + 10, true);
    let offset = view.getUint32(end + 16, true);
    let expandedSize = 0;
    for (let index = 0; index < count; index++) {
      if (view.getUint32(offset, true) !== 0x02014b50) throw xlsxError();
      const method = view.getUint16(offset + 10, true);
      const bytes = view.getUint32(offset + 20, true);
      const expanded = view.getUint32(offset + 24, true);
      const length = view.getUint16(offset + 28, true);
      const local = view.getUint32(offset + 42, true);
      const name = decoder.decode(new Uint8Array(buffer, offset + 46, length));
      entries.set(name, {method, bytes, expanded, local});
      offset += 46 + length + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    }
    return async name => {
      const entry = entries.get(name);
      if (!entry) return null;
      const {method, bytes, expanded, local} = entry;
      expandedSize += expanded;
      if (expandedSize > 75 * 1024 * 1024) throw new Error("A planilha é grande demais. Divida-a em arquivos menores.");
      if (view.getUint32(local, true) !== 0x04034b50) throw xlsxError();
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const raw = new Uint8Array(buffer, start, bytes);
      if (method === 0) return decoder.decode(raw);
      if (method !== 8) throw xlsxError();
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
  }

  async function xml(read, path) {
    const content = await read(path);
    if (content === null) return null;
    const doc = new DOMParser().parseFromString(content, "application/xml");
    if (localElements(doc, "parsererror").length) throw xlsxError();
    return doc;
  }

  function cellIndex(cell, fallback) {
    const letters = cell.getAttribute("r")?.match(/^[A-Z]+/i)?.[0];
    if (!letters) return fallback;
    return Array.from(letters.toUpperCase()).reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1;
  }

  function cellText(cell, shared) {
    const type = cell.getAttribute("t");
    if (type === "inlineStr") return localElements(cell, "t").map(t => t.textContent).join("");
    const value = localElements(cell, "v")[0]?.textContent ?? "";
    return type === "s" && value !== "" ? shared[Number(value)] ?? "" : value;
  }

  function worksheet(doc, shared, name) {
    const items = [];
    let nameIndex = -1;
    let callIndex = -1;
    let idIndex = -1;
    let classIndex = -1;
    let itineraryIndex = -1;
    const isItinerarySheet = /^itinerarios?$/.test(normalize(name));
    for (const row of localElements(doc, "row")) {
      const values = [];
      for (const [index, cell] of localElements(row, "c").entries()) {
        values[cellIndex(cell, index)] = cellText(cell, shared).trim();
      }
      const headers = values.map(normalize);
      const found = headers.findIndex(value => /^(nome( completo)?( d[oa] (alun[oa]|estudante))?|alun[oa]|estudante)$/.test(value));
      if (found !== -1) {
        nameIndex = found;
        callIndex = headers.findIndex(value => /^(?:n(?:[º°o.]|umero)?(?:[ .º°o]+)?(?:da chamada|de chamada|chamada)?|chamada)$/.test(value));
        idIndex = headers.findIndex(value => ["matricula", "ra", "registro", "id", "codigo"].includes(value));
        if (isItinerarySheet) {
          classIndex = headers.indexOf("turma");
          itineraryIndex = headers.findIndex(value => /^(tipo de )?itinerario(s| formativo)?$/.test(value));
        }
        continue;
      }
      if (nameIndex === -1) continue;
      const fullName = values[nameIndex];
      if (!fullName || /^(total|total de alunos|assinatura)(\s|:|$)/.test(normalize(fullName))) continue;
      const enrollment = values[idIndex] ?? "";
      const rawCallNumber = values[callIndex] ?? "";
      const callNumber = /^\d+$/.test(rawCallNumber) ? Number(rawCallNumber) : 0;
      const student = {name: fullName, enrollment, origin: name, callNumber: Number.isSafeInteger(callNumber) && callNumber > 0 ? callNumber : null};
      if (itineraryIndex !== -1) {
        student.itinerary = values[itineraryIndex] ?? "";
        student.className = values[classIndex] || name;
      }
      items.push(student);
    }
    return items;
  }

  async function read(buffer) {
    const open = unzip(buffer);
    const workbook = await xml(open, "xl/workbook.xml");
    const relationships = await xml(open, "xl/_rels/workbook.xml.rels");
    if (!workbook || !relationships) throw xlsxError();
    const targets = new Map(localElements(relationships, "Relationship").filter(rel => rel.getAttribute("TargetMode") !== "External").map(rel => [
      rel.getAttribute("Id"), new URL(rel.getAttribute("Target"), "https://xlsx.invalid/xl/workbook.xml").pathname.slice(1)
    ]));
    const strings = await xml(open, "xl/sharedStrings.xml");
    const shared = strings ? localElements(strings, "si").map(si => localElements(si, "t").map(t => t.textContent).join("")) : [];
    const students = [];
    const skipped = [];
    for (const sheet of localElements(workbook, "sheet")) {
      const id = Array.from(sheet.attributes).find(attr => attr.localName === "id")?.value;
      const name = sheet.getAttribute("name");
      const doc = targets.has(id) ? await xml(open, targets.get(id)) : null;
      const roster = doc ? worksheet(doc, shared, name) : [];
      if (roster.length) students.push(...roster);
      else skipped.push(name);
    }
    if (!students.length) throw new Error("Nenhum aluno encontrado. Confira se as abas têm uma coluna NOME com os alunos abaixo.");
    return {students, skipped};
  }

  return {read, normalize};
})();
