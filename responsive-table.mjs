// Keep one native table and the same column associations at every viewport.
export function prepareTable(table, id, labels) {
  table.classList.add("responsive-table");
  table.dataset.table = id;
  table.setAttribute("role", "table");
  if (!table.caption) {
    const caption = table.createCaption();
    caption.className = "visually-hidden";
    caption.textContent = table.getAttribute("aria-label");
  }
  const head = table.tHead;
  head.setAttribute("role", "rowgroup");
  head.rows[0].setAttribute("role", "row");
  Array.from(head.rows[0].cells).forEach((header, i) => {
    header.id = `${id}-col-${i}`;
    header.setAttribute("role", "columnheader");
    const button = header.querySelector("button");
    if (button) {
      const mobileTitle = document.createElement("span");
      mobileTitle.className = "mobile-column-title";
      mobileTitle.textContent = labels[i];
      header.append(mobileTitle);
    }
  });
  for (const body of table.tBodies) body.setAttribute("role", "rowgroup");
  return (row, index) => {
    row.setAttribute("role", "row");
    const rowId = `${id}-row-${index}`;
    Array.from(row.cells).forEach((cell, i) => {
      if (i === 0) {
        cell.id = rowId;
        cell.setAttribute("role", "rowheader");
        cell.scope = "row";
      } else {
        cell.setAttribute("role", "cell");
      }
      cell.setAttribute("headers", i ? `${id}-col-${i} ${rowId}` : `${id}-col-${i}`);
      if (i) {
        const label = document.createElement("span");
        label.className = "mobile-cell-label";
        label.setAttribute("aria-hidden", "true");
        label.textContent = labels[i];
        const value = document.createElement("span");
        value.className = "mobile-cell-value";
        value.append(...cell.childNodes);
        cell.append(label, value);
      }
    });
  };
}
