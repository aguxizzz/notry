// Reads the portfolio in parallel and sends financial writes only once.
import { API_BASE } from '../config';

export async function fetchContracts(apiFetch, signal) {
  const data = await apiFetch(`${API_BASE}/contracts`, { signal, retries: 1 });
  return Array.isArray(data?.contracts) ? data.contracts : [];
}

export async function fetchContractInstallments(apiFetch, signal) {
  const data = await apiFetch(`${API_BASE}/contracts/installments`, { signal, retries: 1 });
  return Array.isArray(data?.installments) ? data.installments : [];
}

export async function fetchContractsPortfolio(apiFetch, signal) {
  const [contracts, installments] = await Promise.all([
    fetchContracts(apiFetch, signal),
    fetchContractInstallments(apiFetch, signal),
  ]);
  const installmentsByContract = new Map();

  for (const installment of installments) {
    const contractId = String(installment.contract_id);
    const current = installmentsByContract.get(contractId) || [];
    current.push(installment);
    installmentsByContract.set(contractId, current);
  }

  return contracts.map(contract => ({
    ...contract,
    installments: installmentsByContract.get(String(contract.id)) || [],
    detailAvailable: true,
  }));
}

export async function createContract(apiFetch, body) {
  return apiFetch(`${API_BASE}/contracts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    // Financial writes must not be replayed after an ambiguous network failure.
    retries: 1,
  });
}

export async function deleteContract(apiFetch, contractId) {
  return apiFetch(`${API_BASE}/contracts/${contractId}`, {
    method: 'DELETE',
    // A deletion must not be replayed after an ambiguous network failure.
    retries: 1,
  });
}

export async function payInstallment(apiFetch, installmentId, body) {
  return apiFetch(`${API_BASE}/contracts/installments/${installmentId}/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    // A repeated request could register the same payment twice.
    retries: 1,
  });
}

// Shared by the contract details and Kanban cards.
export async function fetchAdvisors(apiFetch, signal) {
  const data = await apiFetch(`${API_BASE}/advisors`, { signal, retries: 1 });
  return Array.isArray(data) ? data : [];
}
