// Shares contracts across views and isolates optimistic writes by contract.
import { useMutationState, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../queryClient';
import { applyPayment } from '../utils/contractPayment';
import { useOptimisticMutation } from './useOptimisticMutation';
import {
  createContract as createContractRequest,
  deleteContract as deleteContractRequest,
  fetchContractsPortfolio,
  payInstallment as payInstallmentRequest,
} from '../api/contracts';

const EMPTY = [];

export function useContracts({ orgId, apiFetch, addToast, enabled }) {
  const client = useQueryClient();
  const queryKey = queryKeys.contracts(orgId);
  const mutationKey = queryKeys.contractMutation(orgId);
  const pendingIds = useMutationState({
    filters: { mutationKey, status: 'pending' },
    select: mutation => mutation.state.variables.id,
  });
  const canRefresh = () => !client.isMutating({ mutationKey });
  const portfolio = useQuery({
    queryKey,
    enabled,
    queryFn: async ({ signal }) => ({ contracts: await fetchContractsPortfolio(apiFetch, signal) }),
    refetchOnMount: canRefresh,
    refetchOnReconnect: canRefresh,
    refetchOnWindowFocus: canRefresh,
  });

  // The server generates the schedule. Wait for it before opening the detail.
  const create = useMutation({
    networkMode: 'always',
    mutationFn: body => createContractRequest(apiFetch, body),
    onMutate: () => client.getQueryCache().find({ queryKey }),
    onSuccess: async (_, body, query) => {
      if (!query || query !== client.getQueryCache().find({ queryKey })) return;
      if (query.isActive()) addToast('Contrato creado.', 'success');
      // A pending payment will reconcile the entire portfolio on settlement.
      if (canRefresh()) await client.invalidateQueries({ queryKey });
    },
  });
  const shared = { orgId, section: 'contracts' };
  const payment = useOptimisticMutation({
    ...shared,
    mutationFn: ({ installmentId, body }) => payInstallmentRequest(apiFetch, installmentId, body),
    getUpdates: (variables, contract) => applyPayment(contract, variables),
    onSuccess: () => addToast('Pago registrado.', 'success'),
    onError: error => addToast(error.message || 'No pudimos registrar el pago.', 'error'),
  });
  const deletion = useOptimisticMutation({
    ...shared,
    operation: 'delete',
    mutationFn: ({ id }) => deleteContractRequest(apiFetch, id),
    onSuccess: () => addToast('Contrato eliminado definitivamente.', 'success'),
    onError: error => addToast(error.message || 'No pudimos eliminar el contrato.', 'error'),
  });

  return {
    contracts: portfolio.data?.contracts ?? EMPTY,
    loading: enabled && portfolio.isPending,
    pendingIds,
    refreshing: portfolio.isRefetching || pendingIds.length > 0,
    error: portfolio.error?.message,
    reload: () => canRefresh() && portfolio.refetch(),
    createContract: create.mutateAsync,
    deleteContract: id => deletion.submit({ id }),
    payInstallment: (id, installmentId, body) => payment.submit({
      id, installmentId, body, batchId: crypto.randomUUID(),
    }),
  };
}
