// Updates one row and reconciles its collection after concurrent writes settle.
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queryClient';
import { insertSyncRow, removeSyncRow, updateSyncRow } from '../utils/syncRows';

const refreshTimers = new WeakMap();

export function useOptimisticMutation({ orgId, section, activeId, operation = 'edit', mutationFn, getUpdates, onSuccess, onError }) {
  const client = useQueryClient();
  // The portfolio has its own refresh cycle, independent of inventory polling.
  const portfolio = section === 'contracts';
  const queryKey = portfolio ? queryKeys.contracts(orgId) : queryKeys.sync(orgId);
  const orgMutationKey = portfolio ? queryKeys.contractMutation(orgId) : queryKeys.syncMutation(orgId);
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

      const rows = query.state.data?.[section];
      const index = rows?.findIndex(row => row.id === variables.id) ?? -1;
      const previousRow = rows?.[index];
      client.setQueryData(queryKey, current => {
        if (operation === 'create') {
          return insertSyncRow(current, section, { ...getUpdates(variables, null, current), id: variables.id });
        }
        if (operation === 'delete') return removeSyncRow(current, section, variables.id);
        return updateSyncRow(current, section, variables.id, row => ({
          ...row,
          ...getUpdates(variables, row, current),
        }));
      });
      return { query, previousRow, index };
    },
    onSuccess: (data, variables, context) => {
      if (!context || context.query !== findQuery()) return;
      if (operation === 'create' && data?.id) {
        // Accept normalized fields and the server-generated ID on older API deployments.
        client.setQueryData(queryKey, current => updateSyncRow(current, section, variables.id, row => ({ ...row, ...data })));
      }
      if (context.query.isActive()) onSuccess?.(data, variables);
    },
    onError: (error, { id }, context) => {
      // Logout can remove the old query and create another for the same org.
      if (!context || context.query !== findQuery()) return;
      if (operation === 'create') {
        client.setQueryData(queryKey, current => removeSyncRow(current, section, id));
      } else if (context.previousRow) {
        client.setQueryData(queryKey, current => operation === 'delete'
          ? insertSyncRow(current, section, context.previousRow, context.index)
          : updateSyncRow(current, section, id, () => context.previousRow));
      }
      if (context.query.isActive()) onError?.(error);
    },
    onSettled: (_data, _error, _variables, context) => {
      const query = context?.query;
      if (!query || query !== findQuery()) return;
      // Wait for TanStack to mark writes complete. Two writes can settle in the same turn.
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
      // Keep same-row writes in order so rollback cannot undo a newer write.
      if (operation === 'create' && findQuery()?.state.data?.[section]?.some(row => row.id === variables.id)) return false;
      if (client.isMutating(forRow(variables.id))) return false;
      mutate(variables);
      return true;
    },
  };
}
