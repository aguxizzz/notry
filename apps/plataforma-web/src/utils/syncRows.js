// Updates one inventory, client or contract row while preserving concurrent writes.
export function updateSyncRow(snapshot, section, id, update) {
  const rows = snapshot?.[section];
  const index = rows?.findIndex(row => row.id === id) ?? -1;
  // An edit or rollback must not reinsert a row that was removed meanwhile.
  if (index < 0) return snapshot;
  const updated = rows.with(index, update(rows[index]));
  return { ...snapshot, [section]: updated };
}

function withRows(snapshot, section, rows) {
  // Keep the dashboard's client count in step with inserts, deletes and rollbacks.
  const dashboard = snapshot.dashboard;
  return {
    ...snapshot,
    [section]: rows,
    ...(section === 'prospectos' && dashboard && { dashboard: { ...dashboard, total_prospectos: rows.length } }),
  };
}

export function removeSyncRow(snapshot, section, id) {
  const rows = snapshot?.[section];
  if (!rows?.some(row => row.id === id)) return snapshot;
  return withRows(snapshot, section, rows.filter(row => row.id !== id));
}

export function insertSyncRow(snapshot, section, row, index) {
  const rows = snapshot?.[section];
  if (!rows || rows.some(item => item.id === row.id)) return snapshot;
  // A failed delete restores only its row. Inserting at the prior position keeps the list stable.
  return withRows(snapshot, section, rows.toSpliced(index ?? rows.length, 0, row));
}
