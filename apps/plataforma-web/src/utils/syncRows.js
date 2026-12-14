// Updates a row in the shared snapshot while preserving unrelated cache entries.
export function updateSyncRow(snapshot, section, id, update) {
  const rows = snapshot?.[section];
  const index = rows?.findIndex(row => row.id === id) ?? -1;
  // An edit or rollback must not reinsert a row that was removed meanwhile.
  if (index < 0) return snapshot;
  const updated = rows.with(index, update(rows[index]));
  return { ...snapshot, [section]: updated };
}
