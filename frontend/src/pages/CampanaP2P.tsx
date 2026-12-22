import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { ArrowLeft, ExternalLink, LoaderCircle, QrCode, Save, Share2 } from 'lucide-react';
import client from '../api/client';

interface Campaign { id: string; name: string; status: string; }
interface Member { id: string; firstName: string; lastName: string; status: string; }
interface MemberResponse { items: Member[]; }
interface P2PPage { id: string; title: string; slug: string; status: string; memberId: string; personalGoal: number | string | null; }

export function CampanaP2P() {
  const { campaignId, pageId } = useParams<{ campaignId: string; pageId?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [qr, setQr] = useState('');
  const [formError, setFormError] = useState('');
  const campaignQuery = useQuery({
    queryKey: ['campaign', campaignId],
    queryFn: async () => (await client.get<Campaign>(`/campaigns/${campaignId}`)).data,
    enabled: Boolean(campaignId),
  });
  const membersQuery = useQuery({
    queryKey: ['members', 'p2p'],
    queryFn: async () => (await client.get<MemberResponse>('/members', { params: { page: 1, pageSize: 100 } })).data.items,
  });
  const pageQuery = useQuery({
    queryKey: ['p2p-page', campaignId, pageId],
    queryFn: async () => (await client.get<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`)).data,
    enabled: Boolean(campaignId && pageId),
  });
  const createMutation = useMutation({
    mutationFn: async (values: { title: string; memberId: string; personalGoal?: number }) =>
      (await client.post<P2PPage>(`/campaigns/${campaignId}/p2p`, values)).data,
    onSuccess: (page) => {
      queryClient.setQueryData(['p2p-page', campaignId, page.id], page);
      navigate(`/dashboard/campaigns/${campaignId}/p2p/${page.id}`, { replace: true });
      queryClient.invalidateQueries({ queryKey: ['p2p-page', campaignId] });
    },
  });
  const updateMutation = useMutation({
    mutationFn: async (values: { title: string; memberId: string; personalGoal?: number | null }) =>
      (await client.patch<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`, values)).data,
    onSuccess: (updatedPage) => {
      queryClient.setQueryData(['p2p-page', campaignId, pageId], updatedPage);
      setFormError('');
    },
  });
  const statusMutation = useMutation({
    mutationFn: async (status: 'ACTIVE' | 'CANCELLED') =>
      (await client.patch<P2PPage>(`/campaigns/${campaignId}/p2p/${pageId}`, { status })).data,
    onSuccess: (page) => queryClient.setQueryData(['p2p-page', campaignId, pageId], page),
  });
  const page = pageQuery.data ?? createMutation.data;
  const publicUrl = page ? `${window.location.origin}/p2p/${page.slug}` : '';

  useEffect(() => {
    let active = true;
    if (publicUrl) QRCode.toDataURL(publicUrl, { width: 240, margin: 2, errorCorrectionLevel: 'M' }).then((data) => { if (active) setQr(data); }).catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [publicUrl]);

  if (campaignQuery.isLoading || (pageId && pageQuery.isLoading)) return <div role="status" className="flex justify-center p-16"><LoaderCircle aria-hidden="true" className="h-8 w-8 animate-spin text-tertiary" /><span className="sr-only">Cargando página P2P…</span></div>;
  if (campaignQuery.isError || (pageId && pageQuery.isError) || !campaignQuery.data) return <p role="alert" className="rounded-2xl bg-error-container/40 p-5 text-sm text-error">No pudimos cargar la campaña o la página P2P. Revisa el enlace e inténtalo de nuevo.</p>;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    const data = new FormData(event.currentTarget);
    const memberId = String(data.get('memberId') ?? '');
    if (!memberId) { setFormError('Selecciona un miembro activo para continuar.'); return; }
    const goal = String(data.get('personalGoal') ?? '');
    const title = String(data.get('title') ?? '').trim();
    const personalGoal = goal ? Number(goal) : null;
    if (page) {
      updateMutation.mutate({ title, memberId, personalGoal });
    } else {
      createMutation.mutate({ title, memberId, ...(personalGoal !== null ? { personalGoal } : {}) });
    }
  }

  return <section className="space-y-7">
    <Link to="/dashboard/campaigns" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-primary-fixed-dim hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Volver a campañas</Link>
    <header><p className="text-sm font-semibold text-tertiary">Página de recaudación personal</p><h1 className="mt-2 font-headline text-3xl font-semibold text-white">{page ? 'Gestionar página P2P' : 'Crear página P2P'}</h1><p className="mt-2 text-on-surface-variant">Campaña: {campaignQuery.data.name}</p></header>
    {!page ? <section className="glass-card max-w-2xl rounded-2xl p-5 sm:p-8">
      {membersQuery.isLoading ? <p role="status" className="text-sm text-on-surface-variant">Cargando miembros…</p> : membersQuery.isError ? <p role="alert" className="text-sm text-error">No pudimos cargar los miembros. Inténtalo de nuevo.</p> : membersQuery.data?.filter((m) => m.status === 'ACTIVE').length === 0 ? <p className="rounded-xl bg-surface-container-high p-4 text-sm text-on-surface-variant">No hay miembros activos disponibles para crear una página P2P.</p> : <form onSubmit={submit} className="space-y-5">
        <div><label htmlFor="p2p-title" className="mb-2 block text-sm font-medium text-on-surface">Título de la página</label><input id="p2p-title" name="title" required maxLength={120} className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary" /></div>
        <div><label htmlFor="p2p-member" className="mb-2 block text-sm font-medium text-on-surface">Miembro responsable</label><select id="p2p-member" name="memberId" required defaultValue="" className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary"><option value="" disabled>Selecciona un miembro</option>{membersQuery.data?.filter((m) => m.status === 'ACTIVE').map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}</select></div>
        <div><label htmlFor="p2p-goal" className="mb-2 block text-sm font-medium text-on-surface">Meta personal en pesos chilenos <span className="text-on-surface-variant">(opcional)</span></label><input id="p2p-goal" name="personalGoal" type="number" min="0" step="1" className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary" /></div>
        {(formError || createMutation.isError) && <p role="alert" className="text-sm text-error">{formError || 'No pudimos crear la página. Revisa los datos e inténtalo de nuevo.'}</p>}
        <button disabled={createMutation.isPending} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-tertiary px-5 py-3 font-semibold text-on-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary disabled:opacity-60">{createMutation.isPending ? <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" /> : <Save aria-hidden="true" className="h-5 w-5" />}Crear página P2P</button>
      </form>}
    </section> : <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]"><div className="glass-card rounded-2xl p-5 sm:p-8"><h2 className="font-headline text-xl font-semibold text-white">Editar página P2P</h2><p className="mt-2 text-sm text-on-surface-variant">Estado: <span className="font-semibold text-white">{page.status === 'ACTIVE' ? 'Activa' : page.status === 'CANCELLED' ? 'Cancelada' : 'Completada'}</span></p><form onSubmit={submit} className="mt-5 space-y-5"><div><label htmlFor="p2p-title" className="mb-2 block text-sm font-medium text-on-surface">Título de la página</label><input id="p2p-title" name="title" required maxLength={120} defaultValue={page.title} className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary" /></div><div><label htmlFor="p2p-member" className="mb-2 block text-sm font-medium text-on-surface">Miembro responsable</label><select id="p2p-member" name="memberId" required defaultValue={page.memberId} className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary"><option value="" disabled>Selecciona un miembro</option>{membersQuery.data?.filter((m) => m.status === 'ACTIVE').map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}</select>{membersQuery.isError && <p role="alert" className="mt-2 text-sm text-error">No pudimos cargar los miembros para editar la persona responsable.</p>}</div><div><label htmlFor="p2p-goal" className="mb-2 block text-sm font-medium text-on-surface">Meta personal en pesos chilenos <span className="text-on-surface-variant">(opcional)</span></label><input id="p2p-goal" name="personalGoal" type="number" min="0" step="1" defaultValue={page.personalGoal ?? ''} className="min-h-12 w-full rounded-xl bg-surface-container-high px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary" /></div>{(formError || updateMutation.isError) && <p role="alert" className="text-sm text-error">{formError || 'No pudimos guardar los cambios. Revisa los datos e inténtalo de nuevo.'}</p>}<button disabled={updateMutation.isPending || membersQuery.isError} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-tertiary px-5 py-3 font-semibold text-on-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary disabled:opacity-60">{updateMutation.isPending ? <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" /> : <Save aria-hidden="true" className="h-5 w-5" />}Guardar cambios</button></form><div className="mt-4 flex flex-col gap-3 sm:flex-row"><a href={publicUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-surface-container-high px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-primary"><ExternalLink aria-hidden="true" className="h-4 w-4" />Abrir página pública</a>{page.status !== 'COMPLETED' && <button disabled={statusMutation.isPending} onClick={() => statusMutation.mutate(page.status === 'ACTIVE' ? 'CANCELLED' : 'ACTIVE')} className="min-h-11 rounded-xl border border-outline px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60">{page.status === 'ACTIVE' ? 'Cancelar página' : 'Activar página'}</button>}</div>{statusMutation.isError && <p role="alert" className="mt-3 text-sm text-error">No pudimos actualizar el estado. Inténtalo de nuevo.</p>}</div><aside className="glass-card flex flex-col items-center rounded-2xl p-5 text-center"><QrCode aria-hidden="true" className="h-5 w-5 text-tertiary" /><h2 className="mt-2 font-semibold text-white">Comparte tu página</h2>{qr ? <img src={qr} alt={`Código QR para ${publicUrl}`} className="mt-4 h-48 w-48 rounded-lg bg-white p-2" /> : <p role="status" className="mt-4 text-sm text-on-surface-variant">Generando código QR…</p>}<a href={publicUrl} className="mt-3 break-all text-sm text-primary-fixed-dim underline focus-visible:outline-2 focus-visible:outline-primary">{publicUrl}</a><button type="button" onClick={() => navigator.clipboard?.writeText(publicUrl)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface-container-high px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-primary"><Share2 aria-hidden="true" className="h-4 w-4" />Copiar enlace</button></aside></section>}
  </section>;
}
