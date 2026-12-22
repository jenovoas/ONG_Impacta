import { describe, expect, it } from 'vitest';
import {
  buildDonors,
  buildP2PPageRefs,
  campaignProgress,
  formatCLP,
  getApiErrorMessage,
  getForbiddenErrorMessage,
  isRecurringDonation,
  type DonationForAdmin,
} from './admin';

const baseDonation = (overrides: Partial<DonationForAdmin>): DonationForAdmin => ({
  id: 'donation-1',
  amount: 10000,
  status: 'SUCCEEDED',
  createdAt: '2026-12-01T12:00:00.000Z',
  memberId: 'member-1',
  member: { firstName: 'Camila', lastName: 'Valenzuela', email: 'camila@example.com' },
  ...overrides,
});

describe('admin helpers', () => {
  it('formats CLP amounts without decimals', () => {
    expect(formatCLP(1500000)).toContain('1.500.000');
    expect(formatCLP(null)).toContain('0');
  });

  it('calculates campaign progress with safe clamping', () => {
    expect(campaignProgress(500, 1000)).toBe(50);
    expect(campaignProgress(1500, 1000)).toBe(100);
    expect(campaignProgress(100, 0)).toBe(0);
    expect(campaignProgress(-50, 1000)).toBe(0);
  });

  it('identifies recurring donations from any real backend marker', () => {
    expect(isRecurringDonation({ sourceType: 'DIRECT' })).toBe(false);
    expect(isRecurringDonation({ recurringStatus: 'ACTIVE' })).toBe(true);
    expect(isRecurringDonation({ subscriptionId: 'sub-1' })).toBe(true);
    expect(isRecurringDonation({ sourceType: 'SUBSCRIPTION' })).toBe(true);
  });

  it('groups donations into honest donor summaries', () => {
    const donations: DonationForAdmin[] = [
      baseDonation({ id: 'd1', amount: 250000 }),
      baseDonation({ id: 'd2', amount: 500000, status: 'PENDING', createdAt: '2026-12-10T12:00:00.000Z' }),
      baseDonation({ id: 'd3', amount: 100000, recurringStatus: 'ACTIVE', sourceType: 'SUBSCRIPTION' }),
      baseDonation({
        id: 'd4',
        amount: 75000,
        memberId: null,
        member: null,
        createdAt: '2026-12-05T12:00:00.000Z',
      }),
      baseDonation({
        id: 'd5',
        amount: 300000,
        memberId: 'member-2',
        member: { firstName: 'Gonzalo', lastName: 'Pérez', email: 'gonzalo@example.com' },
      }),
    ];

    const donors = buildDonors(donations);
    expect(donors).toHaveLength(3);

    const camila = donors.find((donor) => donor.memberId === 'member-1');
    expect(camila).toMatchObject({
      name: 'Camila Valenzuela',
      registeredCount: 3,
      succeededCount: 2,
      totalSucceeded: 350000,
      recurringCount: 1,
    });
    expect(camila?.lastDonationAt).toBe('2026-12-10T12:00:00.000Z');

    const anonymous = donors.find((donor) => donor.memberId === null);
    expect(anonymous).toMatchObject({ name: 'Donantes anónimos', totalSucceeded: 75000 });

    expect(donors[0].memberId).toBe('member-1');
  });

  it('derives unique P2P page references from real donations', () => {
    const donations: DonationForAdmin[] = [
      baseDonation({
        id: 'd1',
        p2pPageId: 'page-1',
        campaignId: 'campaign-1',
        p2pPage: { title: 'Reto de Camila', slug: 'reto-camila' },
        amount: 20000,
      }),
      baseDonation({
        id: 'd2',
        p2pPageId: 'page-1',
        campaignId: 'campaign-1',
        p2pPage: { title: 'Reto de Camila', slug: 'reto-camila' },
        amount: 30000,
      }),
      baseDonation({
        id: 'd3',
        p2pPageId: 'page-2',
        campaignId: 'campaign-1',
        p2pPage: { title: 'Reto de Gonzalo', slug: 'reto-gonzalo' },
        status: 'PENDING',
        amount: 5000,
      }),
    ];

    const pages = buildP2PPageRefs(donations);
    expect(pages).toHaveLength(2);
    const first = pages.find((page) => page.pageId === 'page-1');
    expect(first).toMatchObject({
      title: 'Reto de Camila',
      registeredDonations: 2,
      totalSucceeded: 50000,
    });
    const second = pages.find((page) => page.pageId === 'page-2');
    expect(second).toMatchObject({ registeredDonations: 1, totalSucceeded: 0 });
  });

  it('maps forbidden API errors to clear actionable Spanish messages', () => {
    const apiError = (status: number, message?: string) =>
      Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        response: { status, data: message ? { message } : {} },
      });

    expect(getApiErrorMessage(apiError(403, 'No puedes asignar ese rol'), 'fallback')).toContain(
      'No tienes permisos suficientes para asignar ese rol',
    );
    expect(
      getApiErrorMessage(
        apiError(403, 'No puedes gestionar un usuario de igual o mayor privilegio'),
        'fallback',
      ),
    ).toContain('rol es igual o superior al tuyo');
    expect(getApiErrorMessage(apiError(403, 'Acceso cross-tenant denegado'), 'fallback')).toContain(
      'organización solicitada no coincide con la organización de tu sesión',
    );
    expect(getApiErrorMessage(apiError(403), 'fallback')).toContain('No tienes permisos suficientes');
    expect(getApiErrorMessage(apiError(404), 'fallback')).toContain('No encontramos el recurso');
    expect(getForbiddenErrorMessage('Otro motivo')).toContain('tu rol y la organización de tu sesión');
  });
});
