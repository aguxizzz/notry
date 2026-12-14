// Applies an edit to the org snapshot, rolls back that row on failure,
// and refreshes /sync after the last optimistic edit for the org.
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queryClient';
import { updateSyncRow } from '../utils/syncRows';

const refreshTimers = new WeakMap();

export function useOptimisticMutation({ orgId, section, activeId, mutationFn, getUpdates, onSuccess, onError }) {
  const client = useQueryClient();
  const queryKey = queryKeys.sync(orgId);
  const orgMutationKey = queryKeys.syncMutation(orgId);
  const mutationKey = [...orgMutationKey, section];
  const findQuery = () => client.getQueryCache().find({ queryKey, exact: true });
  const forRow = id => ({
    mutationKey,
    exact: true,
    predicate: mutation => mutation.state.variables?.id === id,
  });
  const updatedRowCount = useIsMutating(forRow(activeId));

  const { mutate } = useMutation({
    mutationKey,
    mutationFn,
    // An offline save must fail and roll back immediately instead of queuing.
    networkMode: 'always',
    onMutate: async (variables) => {
      const query = findQuery();
      await client.cancelQueries({ queryKey, exact: true });
      if (!query || findQuery() !== query) return;

      const snapshot = query.state.data;
      const previousRow = snapshot?.[section]?.find(row => row.id === variables.id);
      client.setQueryData(queryKey, current => updateSyncRow(current, section, variables.id, row => ({
        ...row,
        ...getUpdates(variables, row, current),
      })));
      return { query, previousRow };
    },
    onSuccess: (data, variables, context) => {
      if (context?.query === findQuery() && context?.query?.isActive()) onSuccess?.(data, variables);
    },
    onError: (error, { id }, context) => {
      // Logout can remove the old query and create another for the same org.
      if (!context || context.query !== findQuery()) return;
      if (context.previousRow) {
        client.setQueryData(queryKey, current => updateSyncRow(current, section, id, () => context.previousRow));
      }
      if (context.query.isActive()) onError?.(error);
    },
    onSettled: (_data, _error, _variables, context) => {
      const query = context?.query;
      if (!query || query !== findQuery()) return;
      // Wait for TanStack to mark settled edits complete. Two edits can settle in the same turn.
      clearTimeout(refreshTimers.get(query));
      refreshTimers.set(query, setTimeout(() => {
        refreshTimers.delete(query);
        if (query === findQuery() && !client.isMutating({ mutationKey: orgMutationKey })) {
          void client.invalidateQueries({ queryKey, exact: true });
        }
      }, 0));
    },
  });

  return {
    isUpdating: updatedRowCount > 0,
    submit: (variables) => {
      // Keep same-row saves in order so an older rollback cannot undo a new edit.
      if (client.isMutating(forRow(variables.id))) return false;
      mutate(variables);
      return true;
    },
  };
}
