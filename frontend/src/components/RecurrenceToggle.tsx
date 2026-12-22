import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Pause, Play, XCircle, Loader2, Repeat } from 'lucide-react';
import client from '../api/client';
import { getApiErrorMessage } from '../lib/admin';

export type RecurrenceStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED';

export interface RecurrenceToggleProps {
  donationId: string;
  currentStatus?: RecurrenceStatus | string | null;
  isRecurring?: boolean;
}

export const RecurrenceToggle: React.FC<RecurrenceToggleProps> = ({
  donationId,
  currentStatus,
  isRecurring = true,
}) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (status: RecurrenceStatus) => {
      const response = await client.patch(`/donations/recurring/${donationId}`, { status });
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['donations-me'] });
      void queryClient.invalidateQueries({ queryKey: ['donations'] });
      void queryClient.invalidateQueries({ queryKey: ['donation', donationId] });
    },
  });

  if (!isRecurring || !currentStatus) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#aeb8c4]">
        Puntual
      </span>
    );
  }

  const normalizedStatus = (currentStatus.toUpperCase() as RecurrenceStatus) || 'ACTIVE';

  const handleUpdate = (nextStatus: RecurrenceStatus) => {
    if (mutation.isPending) return;
    mutation.mutate(nextStatus);
  };

  const getStatusBadge = () => {
    switch (normalizedStatus) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-secondary/20 bg-secondary/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-secondary">
            <Repeat className="h-3 w-3" aria-hidden="true" />
            Activa
          </span>
        );
      case 'PAUSED':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-tertiary/20 bg-tertiary/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-tertiary">
            <Pause className="h-3 w-3" aria-hidden="true" />
            Pausada
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-error/20 bg-error/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-error">
            <XCircle className="h-3 w-3" aria-hidden="true" />
            Cancelada
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#aeb8c4]">
            {normalizedStatus}
          </span>
        );
    }
  };

  const errorMessage = mutation.isError
    ? axios.isAxiosError(mutation.error) && (mutation.error.response?.status === 404 || mutation.error.response?.status === 403)
      ? 'No se pudo actualizar la recurrencia con tu usuario actual.'
      : getApiErrorMessage(mutation.error, 'No pudimos actualizar la recurrencia. Inténtalo de nuevo.')
    : null;

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {getStatusBadge()}
        {mutation.isPending && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-primary" />}
        {!mutation.isPending && (
          <div className="flex items-center gap-2">
            {normalizedStatus === 'ACTIVE' && (
              <>
                <button
                  type="button"
                  aria-label="Pausar donación recurrente"
                  onClick={() => handleUpdate('PAUSED')}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-on-surface-variant transition-colors hover:bg-tertiary/20 hover:text-tertiary"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Cancelar donación recurrente"
                  onClick={() => handleUpdate('CANCELLED')}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-on-surface-variant transition-colors hover:bg-error/20 hover:text-error"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
            {normalizedStatus === 'PAUSED' && (
              <>
                <button
                  type="button"
                  aria-label="Reanudar donación recurrente"
                  onClick={() => handleUpdate('ACTIVE')}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-on-surface-variant transition-colors hover:bg-secondary/20 hover:text-secondary"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Cancelar donación recurrente"
                  onClick={() => handleUpdate('CANCELLED')}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-on-surface-variant transition-colors hover:bg-error/20 hover:text-error"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
            {normalizedStatus === 'CANCELLED' && (
              <button
                type="button"
                aria-label="Reactivar donación recurrente"
                onClick={() => handleUpdate('ACTIVE')}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-on-surface-variant transition-colors hover:bg-secondary/20 hover:text-secondary"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
      {errorMessage && (
        <p role="alert" className="max-w-56 text-xs leading-relaxed text-[#ffd7d2]">
          {errorMessage}
        </p>
      )}
    </div>
  );
};
