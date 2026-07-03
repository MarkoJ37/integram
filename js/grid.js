// Logic-grid model: staircase of blocks crossing every pair of categories exactly once.
// Band algorithm (matches the printed integram layout):
//   band 1: row = categories[0] (primary), cols = categories[1..n-1] (fixed left-to-right order)
//   band k+1: row = last category still only used as a column, cols = the remaining prefix
// This covers every category pair exactly once with no duplicates.

export function buildBands(categories) {
  const colOrder = categories.slice(1);
  const bands = [{ rowCategory: categories[0], cols: colOrder.slice() }];
  let cols = colOrder.slice();
  while (cols.length > 1) {
    const rowCategory = cols[cols.length - 1];
    cols = cols.slice(0, cols.length - 1);
    bands.push({ rowCategory, cols: cols.slice() });
  }
  return { colOrder, bands };
}

// catId -> itemIndex -> truth-line index (into puzzle.solution). Two items from
// different categories belong together ('O') iff they share a truth-line index.
export function buildSolutionIndex(puzzle) {
  const index = {};
  for (const cat of puzzle.categories) {
    index[cat.id] = cat.items.map((item) =>
      puzzle.solution.findIndex((line) => line[cat.id] === item)
    );
  }
  return index;
}

export function solutionValue(solutionIndex, rowCat, rowIdx, colCat, colIdx) {
  return solutionIndex[rowCat.id][rowIdx] === solutionIndex[colCat.id][colIdx] ? "o" : "x";
}

export function cellKey(rowCat, rowIdx, colCat, colIdx) {
  return `${rowCat.id}:${rowIdx}|${colCat.id}:${colIdx}`;
}

// 'x' | 'o' | 'autox' | 'hint-o' | 'hint-x' | 'empty'
export function effectiveState(progress, rowCat, rowIdx, colCat, colIdx, rowCount, colCount) {
  const key = cellKey(rowCat, rowIdx, colCat, colIdx);
  const hint = progress.hints[key];
  if (hint) return hint === "o" ? "hint-o" : "hint-x";

  const manual = progress.cells[key];
  if (manual) return manual;

  for (let c = 0; c < colCount; c++) {
    if (c === colIdx) continue;
    const k = cellKey(rowCat, rowIdx, colCat, c);
    if (progress.cells[k] === "o" || progress.hints[k] === "o") return "autox";
  }
  for (let r = 0; r < rowCount; r++) {
    if (r === rowIdx) continue;
    const k = cellKey(rowCat, r, colCat, colIdx);
    if (progress.cells[k] === "o" || progress.hints[k] === "o") return "autox";
  }
  return "empty";
}

export function isLocked(progress, rowCat, rowIdx, colCat, colIdx) {
  return Boolean(progress.hints[cellKey(rowCat, rowIdx, colCat, colIdx)]);
}

// Empty -> X -> O -> empty. No-op on locked (hint-revealed) cells.
export function toggleCell(progress, rowCat, rowIdx, colCat, colIdx) {
  const key = cellKey(rowCat, rowIdx, colCat, colIdx);
  if (progress.hints[key]) return;
  const current = progress.cells[key] || "empty";
  const next = current === "empty" ? "x" : current === "x" ? "o" : "empty";
  if (next === "empty") delete progress.cells[key];
  else progress.cells[key] = next;
}

function forEachCell(bandsInfo, callback) {
  for (const band of bandsInfo.bands) {
    const rowCat = band.rowCategory;
    for (let rowIdx = 0; rowIdx < rowCat.items.length; rowIdx++) {
      for (const colCat of band.cols) {
        for (let colIdx = 0; colIdx < colCat.items.length; colIdx++) {
          callback(rowCat, rowIdx, colCat, colIdx);
        }
      }
    }
  }
}

// Manually-set cells that disagree with the solution (for the "Proveri" button).
export function findWrongCells(bandsInfo, solutionIndex, progress) {
  const wrong = [];
  forEachCell(bandsInfo, (rowCat, rowIdx, colCat, colIdx) => {
    const key = cellKey(rowCat, rowIdx, colCat, colIdx);
    const manual = progress.cells[key];
    if (!manual) return;
    if (manual !== solutionValue(solutionIndex, rowCat, rowIdx, colCat, colIdx)) {
      wrong.push(key);
    }
  });
  return wrong;
}

// Priority 1: fix a wrong manual cell. Priority 2: reveal one empty 'O' cell.
export function applyHint(bandsInfo, solutionIndex, progress) {
  let target = null;

  forEachCell(bandsInfo, (rowCat, rowIdx, colCat, colIdx) => {
    if (target) return;
    const key = cellKey(rowCat, rowIdx, colCat, colIdx);
    const manual = progress.cells[key];
    if (!manual) return;
    const correct = solutionValue(solutionIndex, rowCat, rowIdx, colCat, colIdx);
    if (manual !== correct) target = { key, value: correct };
  });

  if (!target) {
    forEachCell(bandsInfo, (rowCat, rowIdx, colCat, colIdx) => {
      if (target) return;
      const key = cellKey(rowCat, rowIdx, colCat, colIdx);
      if (progress.cells[key] || progress.hints[key]) return;
      if (solutionValue(solutionIndex, rowCat, rowIdx, colCat, colIdx) === "o") {
        target = { key, value: "o" };
      }
    });
  }

  if (!target) return false;

  delete progress.cells[target.key];
  progress.hints[target.key] = target.value;
  progress.hintsUsed = (progress.hintsUsed || 0) + 1;
  return true;
}

export function isSolved(bandsInfo, solutionIndex, progress) {
  let solved = true;
  forEachCell(bandsInfo, (rowCat, rowIdx, colCat, colIdx) => {
    if (!solved) return;
    const expected = solutionValue(solutionIndex, rowCat, rowIdx, colCat, colIdx);
    const actual = effectiveState(
      progress,
      rowCat,
      rowIdx,
      colCat,
      colIdx,
      rowCat.items.length,
      colCat.items.length
    );
    const actualSimplified = actual === "hint-o" ? "o" : actual === "hint-x" || actual === "autox" ? "x" : actual;
    if (actualSimplified !== expected) solved = false;
  });
  return solved;
}
