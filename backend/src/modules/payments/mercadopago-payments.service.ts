import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { DonationsService } from '../donations/donations.service';
import { MercadoPagoConfigService } from './mercadopago-config.service';
import {
  MercadoPagoClient,
  MercadoPagoClientError,
  type MercadoPagoPayment,
} from './mercadopago.client';
import {
  normalizeMercadoPagoDataId,
  normalizeReturnSignature,
  verifyMercadoPagoReturnSignature,
  verifyMercadoPagoWebhookSignature,
} from './mercadopago-signature';

export type LocalDonationStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

export interface ReconcileResult {
  donationId: string;
  status: LocalDonationStatus;
  applied: boolean;
  duplicate?: boolean;
}

const PAYMENT_ID_RE = /^\d{1,32}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function queryString(
  query: Record<string, unknown>,
  key: string,
): string | undefined {
  const direct = query[key];
  if (typeof direct === 'string') return direct;
  if (Array.isArray(direct) && typeof direct[0] === 'string') return direct[0];
  return undefined;
}

function parseIntegerClp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function mapPaymentStatus(
  status: string,
): 'SUCCEEDED' | 'FAILED' | 'PENDING' | null {
  switch (status) {
    case 'approved':
      return 'SUCCEEDED';
    case 'rejected':
    case 'cancelled':
    case 'canceled':
    case 'failed':
      return 'FAILED';
    case 'pending':
    case 'in_process':
    case 'authorized':
      return 'PENDING';
    default:
      return null;
  }
}

@Injectable()
export class MercadoPagoPaymentsService {
  private readonly logger = new Logger(MercadoPagoPaymentsService.name);

  constructor(
    private readonly prisma: DatabaseService,
    private readonly donationsService: DonationsService,
    private readonly configService: MercadoPagoConfigService,
    private readonly cliente: MercadoPagoClient,
  ) {}

  private logSafeWarning(event: string, code: string): void {
    this.logger.warn(`${event} code=${code.slice(0, 80)}`);
  }

  private extractNotificationDataId(
    body: unknown,
    query: Record<string, unknown>,
  ): string | null {
    const bodyData = isRecord(body) && isRecord(body.data) ? body.data : null;
    const bodyId = bodyData?.id as string | number | undefined;
    const queryId =
      queryString(query, 'data.id') ??
      (isRecord(query.data)
        ? (query.data.id as string | number | undefined)
        : undefined);

    const normalizedBodyId = normalizeMercadoPagoDataId(bodyId);
    const normalizedQueryId = normalizeMercadoPagoDataId(queryId);

    if (
      normalizedBodyId &&
      normalizedQueryId &&
      normalizedBodyId !== normalizedQueryId
    ) {
      throw new BadRequestException('Aviso inválido');
    }
    return normalizedBodyId ?? normalizedQueryId ?? null;
  }

  private notificationType(
    body: unknown,
    query: Record<string, unknown>,
  ): string {
    const bodyType = isRecord(body) ? body.type : undefined;
    const bodyTopic = isRecord(body) ? body.topic : undefined;
    const raw =
      (typeof bodyType === 'string' ? bodyType : '') ||
      (typeof bodyTopic === 'string' ? bodyTopic : '') ||
      queryString(query, 'type') ||
      queryString(query, 'topic') ||
      '';
    return raw.trim().toLowerCase();
  }

  async handleWebhook(input: {
    signatureHeader?: string;
    requestIdHeader?: string;
    body: unknown;
    query: Record<string, unknown>;
  }) {
    const secret = this.configService.getWebhookSecret();
    if (!secret.ok) {
      this.logSafeWarning('mercadopago_webhook_not_configured', secret.reason);
      throw new ServiceUnavailableException({
        message: 'Webhook de Mercado Pago no configurado',
        error: 'WEBHOOK_NOT_CONFIGURED',
      });
    }

    const dataId = this.extractNotificationDataId(input.body, input.query);
    if (!dataId) {
      throw new BadRequestException('Aviso inválido');
    }

    const signatureValid = verifyMercadoPagoWebhookSignature({
      secret: secret.secret,
      signatureHeader: input.signatureHeader,
      requestIdHeader: input.requestIdHeader,
      dataId,
    });
    if (!signatureValid) {
      throw new UnauthorizedException('Firma de aviso inválida');
    }

    const type = this.notificationType(input.body, input.query);
    if (type && type !== 'payment') {
      return { received: true, ignored: true };
    }

    if (!PAYMENT_ID_RE.test(dataId)) {
      throw new BadRequestException('Aviso inválido');
    }

    const api = this.configService.getTestApiConfig();
    if (!api.ok) {
      this.logSafeWarning('mercadopago_webhook_api_disabled', api.reason);
      throw new ServiceUnavailableException({
        message: 'Pagos de Mercado Pago no disponibles',
        error: 'PAYMENTS_UNAVAILABLE',
      });
    }

    let payment: MercadoPagoPayment;
    try {
      payment = await this.cliente.getPayment(api.config, dataId);
    } catch (error) {
      if (error instanceof MercadoPagoClientError) {
        if (error.code === 'mercadopago_invalid_payment_id') {
          throw new BadRequestException('Aviso inválido');
        }
        this.logSafeWarning(
          'mercadopago_webhook_payment_fetch_failed',
          error.code,
        );
        throw new ServiceUnavailableException({
          message: 'No fue posible verificar el pago con Mercado Pago',
          error: 'PAYMENTS_GATEWAY_UNAVAILABLE',
        });
      }
      throw error;
    }

    const result = await this.reconcileVerifiedPayment(payment, {
      eventPrefix: 'mp_payment',
    });
    return {
      received: true,
      status: result.status,
      applied: result.applied,
      duplicate: result.duplicate ?? false,
    };
  }

  private async reconcileVerifiedPayment(
    payment: MercadoPagoPayment,
    options: { expectedDonationId?: string; eventPrefix: string },
  ): Promise<ReconcileResult> {
    const externalReference = payment.externalReference?.trim();
    if (!externalReference) {
      this.logSafeWarning('payment_reconcile_rejected', 'reference_mismatch');
      throw new UnprocessableEntityException({
        message: 'El pago no coincide con una donación local',
        code: 'reference_mismatch',
      });
    }

    const donation = await this.prisma.donation.findUnique({
      where: { id: externalReference },
      select: {
        id: true,
        organizationId: true,
        amount: true,
        currency: true,
        status: true,
      },
    });
    if (
      !donation ||
      (options.expectedDonationId && donation.id !== options.expectedDonationId)
    ) {
      this.logSafeWarning('payment_reconcile_rejected', 'reference_mismatch');
      throw new UnprocessableEntityException({
        message: 'El pago no coincide con una donación local',
        code: 'reference_mismatch',
      });
    }

    const localAmount = Number(donation.amount);
    const providerAmount = parseIntegerClp(payment.transactionAmount);
    if (
      !Number.isSafeInteger(localAmount) ||
      localAmount < 1 ||
      providerAmount === null ||
      providerAmount !== localAmount
    ) {
      this.logSafeWarning('payment_reconcile_rejected', 'amount_mismatch');
      throw new UnprocessableEntityException({
        message: 'El monto del pago no coincide con la donación',
        code: 'amount_mismatch',
      });
    }

    if (
      donation.currency.toUpperCase() !== 'CLP' ||
      payment.currencyId !== 'CLP'
    ) {
      this.logSafeWarning('payment_reconcile_rejected', 'currency_mismatch');
      throw new UnprocessableEntityException({
        message: 'La moneda del pago no coincide con la donación',
        code: 'currency_mismatch',
      });
    }

    const targetStatus = mapPaymentStatus(payment.status);
    if (targetStatus === null || targetStatus === 'PENDING') {
      const currentStatus: LocalDonationStatus =
        donation.status === 'SUCCEEDED' || donation.status === 'FAILED'
          ? donation.status
          : 'PENDING';
      return {
        donationId: donation.id,
        status: currentStatus,
        applied: false,
      };
    }

    // Un rechazo/cancelación posterior nunca baja una donación ya SUCCEEDED.
    if (targetStatus === 'FAILED' && donation.status === 'SUCCEEDED') {
      return {
        donationId: donation.id,
        status: 'SUCCEEDED',
        applied: false,
      };
    }

    // Estado ya en el destino (incluye aviso repetido): no re-confirmar.
    if (donation.status === targetStatus) {
      return {
        donationId: donation.id,
        status: donation.status as LocalDonationStatus,
        applied: false,
        duplicate: true,
      };
    }

    const eventId = `${options.eventPrefix}:${payment.id}:${targetStatus}`;
    try {
      const updated = await this.donationsService.confirmDonation(
        {
          donationId: donation.id,
          captureId: payment.id,
          organizationId: donation.organizationId,
        },
        targetStatus,
        { eventId },
      );
      const resultingStatus = (updated?.status ??
        donation.status ??
        targetStatus) as LocalDonationStatus;
      const applied =
        updated?.status === targetStatus && donation.status !== targetStatus;
      return {
        donationId: donation.id,
        status: resultingStatus,
        applied,
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        const current = await this.prisma.donation.findUnique({
          where: { id: donation.id },
          select: { status: true },
        });
        return {
          donationId: donation.id,
          status: (current?.status ?? donation.status) as LocalDonationStatus,
          applied: false,
          duplicate: true,
        };
      }
      throw error;
    }
  }

  async handleReturn(input: {
    donationId: string;
    signature: string | undefined;
    query: Record<string, unknown>;
  }): Promise<
    | {
        ok: true;
        donationId: string;
        signature: string;
        status: LocalDonationStatus;
      }
    | { ok: false }
  > {
    const secret = this.configService.getWebhookSecret();
    if (!secret.ok) {
      this.logSafeWarning('mercadopago_return_not_configured', secret.reason);
      return { ok: false };
    }

    const signature = normalizeReturnSignature(input.signature);
    if (
      !signature ||
      !verifyMercadoPagoReturnSignature({
        secret: secret.secret,
        donationId: input.donationId,
        signature,
      })
    ) {
      return { ok: false };
    }

    const donation = await this.prisma.donation.findUnique({
      where: { id: input.donationId },
      select: { id: true, captureId: true, status: true },
    });
    if (!donation) return { ok: false };

    const rawPaymentId =
      queryString(input.query, 'payment_id') ??
      queryString(input.query, 'collection_id');
    const queryPaymentId =
      typeof rawPaymentId === 'string' ? rawPaymentId.trim() : '';
    const paymentId = PAYMENT_ID_RE.test(queryPaymentId)
      ? queryPaymentId
      : donation.captureId && PAYMENT_ID_RE.test(donation.captureId)
        ? donation.captureId
        : null;

    if (paymentId) {
      const api = this.configService.getTestApiConfig();
      if (api.ok) {
        try {
          const payment = await this.cliente.getPayment(api.config, paymentId);
          await this.reconcileVerifiedPayment(payment, {
            expectedDonationId: donation.id,
            eventPrefix: 'mp_payment',
          });
        } catch (error) {
          const code =
            error instanceof MercadoPagoClientError
              ? error.code
              : error instanceof Error
                ? error.name
                : 'unknown';
          this.logSafeWarning('mercadopago_return_reconcile_failed', code);
        }
      } else {
        this.logSafeWarning('mercadopago_return_api_disabled', api.reason);
      }
    }

    const current = await this.prisma.donation.findUnique({
      where: { id: donation.id },
      select: { status: true },
    });
    const status: LocalDonationStatus =
      current?.status === 'SUCCEEDED' || current?.status === 'FAILED'
        ? current.status
        : 'PENDING';
    return { ok: true, donationId: donation.id, signature, status };
  }

  async getPublicStatus(input: {
    donationId: string;
    signature: string | undefined;
  }): Promise<{ id: string; status: LocalDonationStatus; p2pSlug?: string }> {
    const secret = this.configService.getWebhookSecret();
    if (!secret.ok) {
      throw new UnauthorizedException('Enlace de retorno inválido');
    }
    if (
      !verifyMercadoPagoReturnSignature({
        secret: secret.secret,
        donationId: input.donationId,
        signature: input.signature,
      })
    ) {
      throw new UnauthorizedException('Enlace de retorno inválido');
    }

    const donation = await this.prisma.donation.findUnique({
      where: { id: input.donationId },
      select: {
        id: true,
        status: true,
        p2pPage: { select: { slug: true, status: true } },
      },
    });
    if (!donation) {
      throw new NotFoundException('Donación no encontrada');
    }
    const status: LocalDonationStatus =
      donation.status === 'SUCCEEDED' || donation.status === 'FAILED'
        ? donation.status
        : 'PENDING';
    const result: {
      id: string;
      status: LocalDonationStatus;
      p2pSlug?: string;
    } = { id: donation.id, status };
    if (donation.p2pPage?.status === 'ACTIVE' && donation.p2pPage.slug) {
      result.p2pSlug = donation.p2pPage.slug;
    }
    return result;
  }
}
