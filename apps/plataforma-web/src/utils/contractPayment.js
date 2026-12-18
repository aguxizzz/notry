// Shares balance calculations between the payment form and the cached portfolio.
export function installmentRemainingAmount(item) {
  const balance = item?.remaining_amount ?? (Number(item?.amount || 0) - Number(item?.paid_amount || 0));
  return Math.max(Number(balance) || 0, 0);
}

// Carry any excess forward, keeping one batch for the payment history.
export function applyPayment(contract, { installmentId, body, batchId }) {
  let left = Number(body.amount);
  const start = contract.installments.findIndex(item => item.id === installmentId);
  if (start < 0 || !(left > 0)) return contract;
  const installments = contract.installments.map((item, index) => {
    if (index < start || left <= 0) return item;
    const balance = installmentRemainingAmount(item);
    const applied = Math.min(balance, left);
    if (!applied) return item;
    left -= applied;
    return {
      ...item,
      paid_amount: Number(item.paid_amount || 0) + applied,
      remaining_amount: balance - applied,
      status: balance - applied <= 0.01 ? 'paid' : 'pending',
      payments: [...(item.payments || []), {
        ...body, id: `${batchId}-${item.id}`, payment_batch_id: batchId, amount: applied,
      }],
    };
  });
  const paid = installments.filter(item => item.status === 'paid').length;
  return {
    ...contract, installments, paid_count: paid, pending_count: installments.length - paid,
    total_pending_amount: installments.reduce((sum, item) => sum + installmentRemainingAmount(item), 0),
  };
}
