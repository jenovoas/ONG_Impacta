import axios from 'axios';

export type DonationForAdmin = {
  id: string;
  amount: number | string;
  currency?: string;
  status: string;
  recurringStatus?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  subscriptionId?: string | null;
  campaignId?: string | null;
  p2pPageId?: string | null;
  createdAt: string;
  updatedAt?: string;
  gatewayRef?: string | null;
  captureId?: string | null;
  memberId?: string | null;
  member?: { firstName: string; lastName: string; email: string; phone?: string | null; rut?: string | null } | null;
  campaign?: { name: string } | null;
  p2pPage?: { title: string; slug: string } | null;
};

export type CampaignForAdmin = {
  id: string;
  name: string;
  description: string | null;
  goalAmount: number | string;
  currentAmount: number | string;
  status: string;
  startDate?: string;
  endDate: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count?: { donations: number };
};

export type P2PPageRef = {
  key: string;
  pageId: string;
  campaignId: string;
  title: string;
  slug: string;
  registeredDonations: number;
  totalSucceeded: number;
};

export type DonorSummary = {
  key: string;
  memberId: string | null;
  name: string;
  email: string | null;
  registeredCount: number;
  succeededCount: number;
  totalSucceeded: number;
  recurringCount: number;
  lastDonationAt: string | null;
};

export const formatCLP = (value: number | string | null | undefined): string => {
  const numeric = Number(value ?? 0);
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(numeric) ? numeric : 0);
};

export const formatDate = (value: string | null | undefined, fallback = '—'): string => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium' }).format(date);
};

export const formatDateTime = (value: string | null | undefined, fallback = '—'): string => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export const donationStatusLabel = (status: string): string => {
  switch (status) {
    case 'SUCCEEDED':
      return 'Completada';
    case 'PENDING':
      return 'Pendiente';
    case 'FAILED':
      return 'Fallida';
    default:
      return status;
  }
};

export const recurringStatusLabel = (status: string | null | undefined): string => {
  switch ((status ?? '').toUpperCase()) {
    case 'ACTIVE':
      return 'Activa';
    case 'PAUSED':
      return 'Pausada';
    case 'CANCELLED':
      return 'Cancelada';
    default:
      return status || 'Sin estado';
  }
};

export const campaignStatusLabel = (status: string): string => {
  switch (status) {
    case 'ACTIVE':
      return 'Activa';
    case 'COMPLETED':
      return 'Completada';
    case 'CANCELLED':
      return 'Cancelada';
    default:
      return status;
  }
};

export const sourceTypeLabel = (sourceType: string | null | undefined): string => {
  switch (sourceType) {
    case 'DIRECT':
      return 'Aporte directo';
    case 'P2P':
      return 'Página P2P';
    case 'SUBSCRIPTION':
      return 'Suscripción';
    default:
      return sourceType || 'Origen no informado';
  }
};

export const roleLabel = (role: string): string => {
  switch (role) {
    case 'SUPERADMIN':
      return 'Superadministrador';
    case 'ADMIN':
      return 'Administrador';
    case 'OPERATOR':
      return 'Operador';
    case 'MEMBER':
      return 'Miembro';
    case 'VIEWER':
      return 'Lector';
    default:
      return role;
  }
};

export const isRecurringDonation = (donation: Pick<DonationForAdmin, 'recurringStatus' | 'subscriptionId' | 'sourceType'>): boolean =>
  Boolean(donation.recurringStatus) ||
  Boolean(donation.subscriptionId) ||
  donation.sourceType === 'SUBSCRIPTION';

export const campaignProgress = (currentAmount: number | string, goalAmount: number | string): number => {
  const current = Number(currentAmount ?? 0);
  const goal = Number(goalAmount ?? 0);
  if (!Number.isFinite(current) || !Number.isFinite(goal) || goal <= 0) return 0;
  return Math.min(100, Math.max(0, (current / goal) * 100));
};

export const buildDonors = (donations: DonationForAdmin[]): DonorSummary[] => {
  const groups = new Map<string, DonorSummary>();

  for (const donation of donations) {
    const memberId = donation.memberId ?? null;
    const key = memberId ?? 'anonymous';
    const existing = groups.get(key);
    const succeeded = donation.status === 'SUCCEEDED';
    const amount = Number(donation.amount ?? 0);
    const recurring = isRecurringDonation(donation);
    const createdAt = donation.createdAt;

    if (!existing) {
      const name = donation.member
        ? `${donation.member.firstName} ${donation.member.lastName}`.trim()
        : 'Donantes anónimos';
      groups.set(key, {
        key,
        memberId,
        name: name || 'Donante sin nombre',
        email: donation.member?.email ?? null,
        registeredCount: 1,
        succeededCount: succeeded ? 1 : 0,
        totalSucceeded: succeeded && Number.isFinite(amount) ? amount : 0,
        recurringCount: recurring ? 1 : 0,
        lastDonationAt: createdAt ?? null,
      });
      continue;
    }

    existing.registeredCount += 1;
    if (succeeded) {
      existing.succeededCount += 1;
      if (Number.isFinite(amount)) existing.totalSucceeded += amount;
    }
    if (recurring) existing.recurringCount += 1;
    if (createdAt && (!existing.lastDonationAt || new Date(createdAt).getTime() > new Date(existing.lastDonationAt).getTime())) {
      existing.lastDonationAt = createdAt;
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (b.totalSucceeded !== a.totalSucceeded) return b.totalSucceeded - a.totalSucceeded;
    return a.name.localeCompare(b.name, 'es');
  });
};

export const buildP2PPageRefs = (donations: DonationForAdmin[]): P2PPageRef[] => {
  const pages = new Map<string, P2PPageRef>();

  for (const donation of donations) {
    if (!donation.p2pPageId || !donation.p2pPage || !donation.campaignId) continue;
    const existing = pages.get(donation.p2pPageId);
    const succeeded = donation.status === 'SUCCEEDED';
    const amount = Number(donation.amount ?? 0);

    if (!existing) {
      pages.set(donation.p2pPageId, {
        key: donation.p2pPageId,
        pageId: donation.p2pPageId,
        campaignId: donation.campaignId,
        title: donation.p2pPage.title,
        slug: donation.p2pPage.slug,
        registeredDonations: 1,
        totalSucceeded: succeeded && Number.isFinite(amount) ? amount : 0,
      });
      continue;
    }

    existing.registeredDonations += 1;
    if (succeeded && Number.isFinite(amount)) existing.totalSucceeded += amount;
  }

  return Array.from(pages.values()).sort((a, b) => a.title.localeCompare(b.title, 'es'));
};

export const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: string | string[] } | undefined)?.message;
    if (Array.isArray(message) && message.length > 0) return message.join(', ');
    if (typeof message === 'string' && message.trim()) return message;
    if (error.response?.status === 403) return 'No tienes permisos para realizar esta acción.';
    if (error.response?.status === 404) return 'No encontramos el recurso solicitado.';
  }
  return fallback;
};
