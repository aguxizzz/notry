// Deletes one entry of the activity feed. The row leaves the /sync cache at once
// (useOptimisticMutation), so the feed drops it, and comes back only if the request fails.
import { useState } from 'react';
import { deleteActivityLog } from '../api/activityLogs';
import { useOptimisticMutation } from './useOptimisticMutation';

export function useActivityDelete({ apiFetch, orgId, addToast }) {
  // The entry waiting for confirmation in the modal.
  const [entry, setEntry] = useState(null);
  const { submit } = useOptimisticMutation({
    orgId,
    section: 'activityLogs',
    activeId: entry?.id,
    operation: 'delete',
    mutationFn: ({ id }) => deleteActivityLog({ apiFetch, id }),
    onError: error => addToast?.(`No se pudo borrar la actividad. ${error.message}`, 'error'),
  });

  return {
    entry,
    open: setEntry,
    close: () => setEntry(null),
    confirm: () => {
      if (entry && submit({ id: entry.id })) setEntry(null);
    },
  };
}
