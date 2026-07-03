import { buildBands, effectiveState, isLocked, cellKey } from "./grid.js";

const STATE_TEXT = { x: "X", autox: "X", "hint-x": "X", o: "O", "hint-o": "O", empty: "" };

function countItems(categories) {
  return categories.reduce((sum, cat) => sum + cat.items.length, 0);
}

function buildHeaderRows(thead, bandsInfo) {
  const { colOrder } = bandsInfo;

  const catRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.colSpan = 2;
  corner.rowSpan = 2;
  corner.className = "corner-cell";
  catRow.appendChild(corner);

  const itemRow = document.createElement("tr");

  for (const cat of colOrder) {
    const catCell = document.createElement("th");
    catCell.colSpan = cat.items.length;
    catCell.className = "col-cat-label";
    catCell.textContent = cat.label;
    catRow.appendChild(catCell);

    cat.items.forEach((item, idx) => {
      const itemCell = document.createElement("th");
      itemCell.className = "col-item-label";
      if (idx === cat.items.length - 1) itemCell.classList.add("cat-end-col");
      const span = document.createElement("span");
      span.textContent = item;
      itemCell.appendChild(span);
      itemRow.appendChild(itemCell);
    });
  }

  thead.appendChild(catRow);
  thead.appendChild(itemRow);
}

function buildCell(puzzle, progress, rowCat, rowIdx, colCat, colIdx, cellElements, onCellClick) {
  const td = document.createElement("td");
  const key = cellKey(rowCat, rowIdx, colCat, colIdx);
  const state = effectiveState(
    progress,
    rowCat,
    rowIdx,
    colCat,
    colIdx,
    rowCat.items.length,
    colCat.items.length
  );

  td.className = `cell state-${state}`;
  if (colIdx === colCat.items.length - 1) td.classList.add("cat-end-col");
  td.textContent = STATE_TEXT[state];
  td.dataset.cellKey = key;

  if (!isLocked(progress, rowCat, rowIdx, colCat, colIdx)) {
    td.addEventListener("click", () => onCellClick(rowCat, rowIdx, colCat, colIdx));
  } else {
    td.classList.add("is-locked");
  }

  cellElements.set(key, td);
  return td;
}

function buildBodyRows(tbody, puzzle, bandsInfo, progress, cellElements, onCellClick) {
  const totalColItems = countItems(bandsInfo.colOrder);

  bandsInfo.bands.forEach((band, bandIdx) => {
    const rowCat = band.rowCategory;
    const liveColItems = countItems(band.cols);
    const deadColItems = totalColItems - liveColItems;

    for (let rowIdx = 0; rowIdx < rowCat.items.length; rowIdx++) {
      const tr = document.createElement("tr");
      if (rowIdx === 0 && bandIdx > 0) tr.classList.add("band-start");

      if (rowIdx === 0) {
        const catCell = document.createElement("td");
        catCell.rowSpan = rowCat.items.length;
        catCell.className = "row-cat-label";
        const span = document.createElement("span");
        span.textContent = rowCat.label;
        catCell.appendChild(span);
        tr.appendChild(catCell);
      }

      const itemCell = document.createElement("td");
      itemCell.className = "row-item-label";
      itemCell.textContent = rowCat.items[rowIdx];
      tr.appendChild(itemCell);

      for (const colCat of band.cols) {
        for (let colIdx = 0; colIdx < colCat.items.length; colIdx++) {
          tr.appendChild(
            buildCell(puzzle, progress, rowCat, rowIdx, colCat, colIdx, cellElements, onCellClick)
          );
        }
      }

      if (deadColItems > 0) {
        const dead = document.createElement("td");
        dead.className = "dead";
        dead.colSpan = deadColItems;
        tr.appendChild(dead);
      }

      tbody.appendChild(tr);
    }
  });
}

export function renderGrid(container, puzzle, progress, onCellClick) {
  const bandsInfo = buildBands(puzzle.categories);
  const cellElements = new Map();

  const table = document.createElement("table");
  table.className = "puzzle-grid";

  const thead = document.createElement("thead");
  buildHeaderRows(thead, bandsInfo);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  buildBodyRows(tbody, puzzle, bandsInfo, progress, cellElements, onCellClick);
  table.appendChild(tbody);

  container.innerHTML = "";
  container.appendChild(table);

  return { bandsInfo, cellElements };
}
