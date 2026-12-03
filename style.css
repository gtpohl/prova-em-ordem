"use strict";

const Seating = (() => {
  function seriesFor(origin) {
    const name = origin.trim().toLocaleLowerCase("pt-BR").replace(/^turma\s*/, "");
    // Accept names such as M-1M1, 1º A, 2EM and EM3A.
    const match = name.match(/^(?:(?:em|ef|m|f)\s*[-_.]?\s*)?(1[0-2]|[1-9])(?=[a-z\sº°ª._-]|$)/);
    return match ? Number(match[1]) : null;
  }

  function studentSeries(student) {
    return seriesFor(student.className || student.origin);
  }

  function shuffle(values, random) {
    const output = values.slice();
    for (let index = output.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [output[index], output[other]] = [output[other], output[index]];
    }
    return output;
  }

  function seededRandom(text) {
    let seed = 2166136261;
    for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  function placeSeries(groups, cols, count, random) {
    const points = Array.from({length: count}, (_, index) => [Math.floor(index / cols), index % cols]);
    const limit = Math.ceil(count / 2);
    if (groups.some(group => group.length > limit)) return null;

    const related = points.map(([row, col], index) => points.slice(0, index).flatMap(([r, c], other) => {
      const distance = Math.abs(row - r) + Math.abs(col - c);
      return distance === 1 ? [other] : [];
    }));
    const seats = new Array(count);
    const vacancies = count - groups.reduce((sum, group) => sum + group.length, 0);
    for (let attempt = 0; attempt < 6; attempt++) {
      const remaining = [...groups.map(group => group.length), vacancies];
      const vacancyIndex = groups.length;
      const priority = shuffle(remaining.map((_, index) => index), random);
      let budget = 12000;

      function fill(index) {
        if (index === count) return true;
        if (--budget < 0) return false;
        const candidates = priority.filter(group => remaining[group] &&
          (group === vacancyIndex || related[index].every(other => seats[other] !== group)));
        candidates.sort((a, b) => remaining[b] - remaining[a]);
        for (const group of candidates) {
          seats[index] = group;
          remaining[group]--;
          if (fill(index + 1)) return true;
          remaining[group]++;
          if (budget < 0) break;
        }
        return false;
      }

      if (fill(0)) {
        const students = groups.map(group => shuffle(group, random));
        return seats.map(group => group === vacancyIndex ? null : students[group].pop());
      }
    }
    return null;
  }

  function arrangement(room, cols) {
    if (!room.students.length) return [];
    const grouped = new Map();
    for (const student of room.students) {
      const series = studentSeries(student);
      if (!grouped.has(series)) grouped.set(series, []);
      grouped.get(series).push(student);
    }
    const groups = [...grouped.values()];
    // Preserve the seating order of maps previously generated in neighbor mode.
    const random = seededRandom(JSON.stringify([room.number, cols, "neighbors", room.students]));
    return placeSeries(groups, cols, room.students.length, random) ??
      placeSeries(groups, cols, room.students.length + 1, random);
  }

  return {arrangement, seriesFor, studentSeries};
})();
