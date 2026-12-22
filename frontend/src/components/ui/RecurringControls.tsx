import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Ban, Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import client from '../../api/client';
import { Modal } from './Modal';
import { Badge, type BadgeTone } from './Primitives';
import { getApiErrorMessage, recurringStatusLabel } from '../../lib/admin';
import { useToast } from '../../lib/toast';

type RecurringControlsProps = {
  donationId: string;
  currentStatus?: string | null;
};

const toneForStatus = (status: string | null): BadgeTone => {
  if (status === 'ACTIVE') return 'success';
  if (status === 'PAUSED') return 'warning';
  if (status === 'CANCELLED') return 'danger';
  return 'neutral';
};

export const RecurringControls: React.FC<RecurringControlsProps> = ({ donationId, currentStatus }) => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const normalized = (currentStatus ?? '').toUpperCase();
  const status = ['ACTIVE', 'PAUSED', 'CANCELLED'].includes(normalized) ? normalized : null;

  const mutation = useMutation({
    mutationFn: async (nextStatus: 'ACTIVE' | 'PAUSED' | 'CANCELLED') => {
      const { data } = await client.patch(`/donations/recurring/${donationId}`, { status: nextStatus });
      return data;
    },
    onSuccess: (_data, nextStatus) => {
      void queryClient.invalidateQueries({ queryKey: ['donations'] });
      void queryClient.invalidateQueries({ queryKey: ['donation', donationId] });
      setConfirmCancel(false);
      showToast(
        nextStatus === 'PAUSED'
          ? 'Suscripción pausada.'
          : nextStatus === 'CANCELLED'
            ? 'Suscripción cancelada.'
            : 'Suscripción activada.',
      );
    },
  });

  const mutationError = mutation.isError
    ? axios.isAxiosError(mutation.error) && (mutation.error.response?.status === 404 || mutation.error.response?.status === 403)
      ? 'No se pudo actualizar la recurrencia. El backend actual solo permite cambios sobre donaciones cuyo miembro coincide con el usuario autenticado; la gestión de recurrencias por administradores queda pendiente en PIN-122.'
      : getApiErrorMessage(mutation.error, 'No pudimos actualizar la suscripción. Inténtalo de nuevo.')
    : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={toneForStatus(status)}>Estado de recurrencia: {recurringStatusLabel(status)}</Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {status === 'ACTIVE' && (
          <>
            <button
              type="button"
              onClick={() => mutation.mutate('PAUSED')}
              disabled={mutation.isPending}
              className="btn btn-ghost"
            >
              {mutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Pause aria-hidden="true" className="h-4 w-4" />}
              Pausar suscripción
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              disabled={mutation.isPending}
              className="btn btn-danger"
            >
              <Ban aria-hidden="true" className="h-4 w-4" />
              Cancelar suscripción
            </button>
          </>
        )}

        {status === 'PAUSED' && (
          <>
            <button
              type="button"
              onClick={() => mutation.mutate('ACTIVE')}
              disabled={mutation.isPending}
              className="btn btn-secondary"
            >
              {mutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Play aria-hidden="true" className="h-4 w-4" />}
              Reanudar suscripción
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              disabled={mutation.isPending}
              className="btn btn-danger"
            >
              <Ban aria-hidden="true" className="h-4 w-4" />
              Cancelar suscripción
            </button>
          </>
        )}

        {status === 'CANCELLED' && (
          <button
            type="button"
            onClick={() => mutation.mutate('ACTIVE')}
            disabled={mutation.isPending}
            className="btn btn-secondary"
          >
            {mutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <RotateCcw aria-hidden="true" className="h-4 w-4" />}
            Reactivar suscripción
          </button>
        )}

        {status === null && (
          <button
            type="button"
            onClick={() => mutation.mutate('ACTIVE')}
            disabled={mutation.isPending}
            className="btn btn-secondary"
          >
            {mutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Play aria-hidden="true" className="h-4 w-4" />}
            Marcar como activa
          </button>
        )}
      </div>

      {mutationError && (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm leading-relaxed text-[#ffd7d2]">
          {mutationError}
        </p>
      )}

      <Modal
        open={confirmCancel}
        onClose={() => {
          if (!mutation.isPending) setConfirmCancel(false);
        }}
        title="Cancelar suscripción recurrente"
        description="La suscripción quedará cancelada y podrás reactivarla manualmente más adelante si es necesario."
        size="sm"
      >
        <div className="space-y-5">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setConfirmCancel(false)} disabled={mutation.isPending} className="btn btn-ghost">
              Mantener activa
            </button>
            <button type="button" onClick={() => mutation.mutate('CANCELLED')} disabled={mutation.isPending} className="btn btn-danger">
              {mutation.isPending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Ban aria-hidden="true" className="h-4 w-4" />}
              Confirmar cancelación
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
