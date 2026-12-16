// Sends the consultation form through TanStack Query (no automatic retry, see queryClient.js),
// and refreshes the simulator config when the back says the lot is no longer for sale.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitConsultation } from '../api/simulator.js';
import { queryKeys } from '../queryClient.js';

/** 404: the lot was deleted. 409: it was taken off sale while the buyer was looking. */
export const isLotGone = (error) => error?.status === 404 || error?.status === 409;

// A fast answer would flash the sending state for a frame: the buyer never sees it go out.
const MIN_SENDING_MS = 700;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** A success waits at least MIN_SENDING_MS; an error rejects right away (Promise.all doesn't wait). */
async function submitWithMinimumTime(variables) {
  const [result] = await Promise.all([submitConsultation(variables), wait(MIN_SENDING_MS)]);
  return result;
}

/**
 * `onSent(lotId, { name, phone })` records a consultation that went through. It's a hook-level
 * callback on purpose: TanStack runs those even if the form unmounted while sending (modal
 * closed), while the ones passed to mutate() would be skipped and the lot could be sent twice.
 */
export function useConsultation({ onSent } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitWithMinimumTime,
    onSuccess: (_data, { lotId, name, phone }) => onSent?.(lotId, { name, phone }),
    onError: (error) => {
      // The public config only lists available lots, so the refetch drops this one from plan and list.
      if (isLotGone(error)) queryClient.invalidateQueries({ queryKey: queryKeys.configs });
    },
  });
}
