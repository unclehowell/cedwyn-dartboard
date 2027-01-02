/** Merge append rows without admitting duplicate EV identifiers for different Gmail messages. */
export function mergeCatalogueRows(indexRows, appendParts) {
  const rows = [...indexRows];
  const byMessage = new Set(rows.map((r) => r[10] || r[0]));
  const byId = new Map(rows.map((r) => [r[0], r[10] || r[0]]));
  const idConflicts = [];
  let appended = 0;
  for (const part of appendParts) {
    for (const r of part.records || []) {
      const messageKey = r[10] || r[0];
      if (byMessage.has(messageKey)) continue;
      if (byId.has(r[0])) {
        idConflicts.push({ id: r[0], part: part.part ?? null });
        continue;
      }
      rows.push(r);
      byMessage.add(messageKey);
      byId.set(r[0], messageKey);
      appended++;
    }
  }
  return { rows, idConflicts, appended };
}
