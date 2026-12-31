import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
  Logger,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../database/database.service';
import { CreateDonationDto } from './dto/create-donation.dto';
import { CampaignsService } from '../campaigns/campaigns.service';
import { AuthUser } from '../../auth/decorators/current-user.decorator';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Prisma } from '@prisma/client';
import {
  MercadoPagoConfigService,
  type OrganizationPaymentsActivation,
} from '../payments/mercadopago-config.service';
import { MercadoPagoClient } from '../payments/mercadopago.client';
import { signMercadoPagoReturn } from '../payments/mercadopago-signature';
import {
  DONATIONS_WEBHOOK_SECRET_ENV,
  isValidWebhookEventId,
  isValidWebhookTimestamp,
  verifyDonationsWebhookSignature,
} from './webhook-signature';

const receiptDonationInclude = {
  campaign: true,
  organization: true,
  member: true,
  p2pPage: { select: { title: true } },
  subscription: { select: { id: true } },
} satisfies Prisma.DonationInclude;

type ReceiptDonation = Prisma.DonationGetPayload<{
  include: typeof receiptDonationInclude;
}>;

function sanitizePdfText(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x00-\x7F]/g, '');
}

@Injectable()
export class DonationsService {
  private readonly logger = new Logger(DonationsService.name);

  constructor(
    private readonly prisma: DatabaseService,
    private readonly campaignsService: CampaignsService,
    @Optional() private readonly paymentsConfig?: MercadoPagoConfigService,
    @Optional() private readonly mercadoPagoClient?: MercadoPagoClient,
  ) {}

  async create(orgId: string, dto: CreateDonationDto) {
    let memberEmail: string | undefined;
    let campaignName: string | undefined;
    let p2pPageTitle: string | undefined;

    // Si se provee memberId, verificar que exista y pertenezca a la organización
    if (dto.memberId) {
      const member = await this.prisma.member.findUnique({
        where: { id: dto.memberId },
      });
      if (!member || member.organizationId !== orgId) {
        throw new NotFoundException('Member not found in this organization');
      }
      memberEmail = member.email;
    }

    // Si se provee campaignId, verificar que exista
    if (dto.campaignId) {
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: dto.campaignId },
      });
      if (!campaign || campaign.organizationId !== orgId) {
        throw new NotFoundException('Campaign not found in this organization');
      }
      campaignName = campaign.name;
    }

    // Si se provee p2pPageId, verificar que exista y esté activo
    if (dto.p2pPageId) {
      const p2pPage = await this.prisma.campaignP2PPage.findUnique({
        where: { id: dto.p2pPageId },
      });
      if (!p2pPage || p2pPage.organizationId !== orgId) {
        throw new NotFoundException('P2P page not found in this organization');
      }
      if (dto.campaignId && p2pPage.campaignId !== dto.campaignId) {
        throw new NotFoundException('P2P page not found in this organization');
      }
      p2pPageTitle = p2pPage.title;
    }

    const sourceType = dto.sourceType || (dto.p2pPageId ? 'P2P' : 'DIRECT');
    const sourceId = dto.p2pPageId || dto.campaignId || null;
    const currency = (dto.currency || 'CLP').toUpperCase();

    let organizationName = 'Impacta+';
    let activation: OrganizationPaymentsActivation = {
      enabled: false,
      reason: 'payments_not_configured',
    };
    if (this.paymentsConfig) {
      const organization = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, slug: true, config: true, name: true },
      });
      if (organization) {
        organizationName = organization.name;
        activation = this.paymentsConfig.resolveOrganization(organization);
      }
    }

    if (activation.enabled) {
      if (
        !Number.isSafeInteger(dto.amount) ||
        dto.amount < 1 ||
        currency !== 'CLP'
      ) {
        throw new BadRequestException(
          'Los pagos en línea en Mercado Pago requieren un monto entero en CLP',
        );
      }
      // Confirmar la cuenta vendedora ANTES de insertar la donación: si
      // /users/me falla o no confirma test_user, se responde 503 sin dejar
      // una fila PENDING huérfana (revisión PIN-140 Parte 2A).
      if (this.mercadoPagoClient) {
        try {
          await this.mercadoPagoClient.ensureTestAccount(activation.config);
        } catch (error: any) {
          const code = error?.code ?? 'mercadopago_account_check_failed';
          this.logger.warn(
            `payment_account_check_failed code=${String(code).slice(0, 64)}`,
          );
          throw new ServiceUnavailableException({
            message:
              'No pudimos iniciar el pago en línea por un problema técnico. Intenta más tarde o contáctanos.',
            error: 'PAYMENTS_UNAVAILABLE',
          });
        }
      }
    }

    // Referencia local única: nunca simula un identificador de cobro real.
    const donation = await this.prisma.donation.create({
      data: {
        organizationId: orgId,
        memberId: dto.memberId,
        campaignId: dto.campaignId,
        p2pPageId: dto.p2pPageId,
        amount: dto.amount,
        currency,
        status: 'PENDING',
        sourceType,
        sourceId,
        gatewayRef: `local_${randomUUID()}`,
      },
    });

    if (
      !activation.enabled ||
      !activation.config ||
      !this.mercadoPagoClient ||
      !this.paymentsConfig
    ) {
      return donation;
    }

    let paymentUrl: string;
    try {
      const returnSignature = signMercadoPagoReturn(
        activation.config.webhookSecret,
        donation.id,
      );
      const returnUrl = `${this.paymentsConfig.getPublicApiBaseUrl()}/donations/mercadopago/return/${donation.id}/${returnSignature}`;
      const title = p2pPageTitle
        ? `Donación a ${p2pPageTitle}`
        : campaignName
          ? `Donación a ${campaignName}`
          : `Donación a ${organizationName}`;

      const preference = await this.mercadoPagoClient.createPreference(
        activation.config,
        {
          externalReference: donation.id,
          title,
          amount: dto.amount,
          payerEmail: dto.payerEmail || memberEmail,
          notificationUrl: this.paymentsConfig.getWebhookUrl(),
          backUrl: returnUrl,
        },
      );
      paymentUrl = preference.paymentUrl;
    } catch (error: any) {
      const code = error?.code ?? 'mercadopago_preference_failed';
      this.logger.warn(
        `payment_preference_failed code=${String(code).slice(0, 64)}`,
      );
      throw new ServiceUnavailableException({
        message:
          'No pudimos iniciar el pago en línea por un problema técnico. Intenta más tarde o contáctanos.',
        error: 'PAYMENTS_UNAVAILABLE',
      });
    }

    return { ...donation, paymentUrl };
  }

  async createPublicP2PDonation(
    slug: string,
    dto: { amount: number; payerEmail?: string },
  ) {
    const page = await this.prisma.campaignP2PPage.findFirst({
      where: { slug, status: 'ACTIVE' },
      select: {
        id: true,
        organizationId: true,
        campaignId: true,
        organization: { select: { id: true, slug: true, config: true } },
      },
    });
    if (!page) {
      throw new NotFoundException('Public P2P Page not found');
    }

    const activation = this.paymentsConfig
      ? this.paymentsConfig.resolveOrganization({
          id: page.organization.id,
          slug: page.organization.slug,
          config: page.organization.config,
        })
      : { enabled: false, reason: 'payments_not_configured' };
    if (!activation.enabled) {
      throw new ServiceUnavailableException({
        message: 'Las donaciones en línea no están disponibles.',
        error: 'PAYMENTS_UNAVAILABLE',
      });
    }

    const donation = await this.create(page.organizationId, {
      amount: dto.amount,
      currency: 'CLP',
      campaignId: page.campaignId,
      p2pPageId: page.id,
      sourceType: 'P2P',
      payerEmail: dto.payerEmail,
    });
    if (!('paymentUrl' in donation) || !donation.paymentUrl) {
      throw new ServiceUnavailableException({
        message: 'Las donaciones en línea no están disponibles.',
        error: 'PAYMENTS_UNAVAILABLE',
      });
    }
    // Ruta pública: nunca exponer la fila interna (organizationId, ids, etc.).
    return { paymentUrl: donation.paymentUrl };
  }

  async findAll(orgId: string) {
    return this.prisma.donation.findMany({
      where: { organizationId: orgId },
      include: {
        member: { select: { firstName: true, lastName: true, email: true } },
        campaign: { select: { name: true } },
        p2pPage: { select: { title: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(orgId: string, id: string) {
    const donation = await this.prisma.donation.findFirst({
      where: { id, organizationId: orgId },
      include: { member: true, campaign: true },
    });

    if (!donation) {
      throw new NotFoundException(`Donation with ID ${id} not found`);
    }

    return donation;
  }

  async confirmDonation(
    reference: {
      donationId?: string;
      gatewayRef?: string;
      captureId?: string;
      organizationId: string;
    },
    status: 'SUCCEEDED' | 'FAILED',
    options?: { eventId?: string },
  ) {
    if (!reference.organizationId) {
      throw new BadRequestException('organizationId is required');
    }

    const refWhere = reference.donationId
      ? { id: reference.donationId }
      : reference.captureId
        ? { captureId: reference.captureId }
        : reference.gatewayRef
          ? { gatewayRef: reference.gatewayRef }
          : null;

    if (!refWhere) {
      throw new NotFoundException('Payment reference not provided');
    }

    const eventId = options?.eventId;
    let lastConcurrencyError: unknown;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.prisma.$transaction(
          async (tx) => {
            if (eventId) {
              const replay = await tx.donationWebhookEvent.findUnique({
                where: {
                  organizationId_eventId: {
                    organizationId: reference.organizationId,
                    eventId,
                  },
                },
                select: { id: true },
              });
              if (replay) {
                throw new ConflictException('Replay de webhook detectado');
              }
            }

            const existing = await tx.donation.findFirst({
              where: {
                ...refWhere,
                organizationId: reference.organizationId,
              },
              include: { p2pPage: { select: { id: true, campaignId: true } } },
            });

            if (!existing) {
              throw new NotFoundException(
                'Donation not found for this reference',
              );
            }

            if (eventId) {
              await tx.donationWebhookEvent.create({
                data: {
                  organizationId: reference.organizationId,
                  eventId,
                  donationId: existing.id,
                  gatewayRef: reference.gatewayRef ?? existing.gatewayRef,
                  status,
                },
              });
            }

            // Reglas de transición:
            // - PENDING -> SUCCEEDED/FAILED
            // - FAILED -> SUCCEEDED (pago aprobado verificado con otra tarjeta
            //   dentro de la misma preferencia; Checkout Pro puede reintentar)
            // - SUCCEEDED nunca baja a FAILED (rechazo/cancelación posterior se ignora)
            const allowedFrom =
              status === 'SUCCEEDED' ? ['PENDING', 'FAILED'] : ['PENDING'];
            if (!allowedFrom.includes(existing.status)) {
              return existing;
            }

            const transition = await tx.donation.updateMany({
              where: {
                id: existing.id,
                organizationId: reference.organizationId,
                status: { in: allowedFrom },
              },
              data: {
                status,
                ...(reference.captureId
                  ? { captureId: reference.captureId }
                  : {}),
                ...(reference.gatewayRef
                  ? { gatewayRef: reference.gatewayRef }
                  : {}),
              },
            });

            if (transition.count === 0) {
              const current = await tx.donation.findFirst({
                where: {
                  id: existing.id,
                  organizationId: reference.organizationId,
                },
              });
              return current ?? existing;
            }

            if (status === 'SUCCEEDED') {
              const amountToAdd = existing.amount;

              if (existing.p2pPageId && existing.p2pPage?.campaignId) {
                await tx.campaignP2PPage.update({
                  where: {
                    id: existing.p2pPageId,
                    organizationId: reference.organizationId,
                  },
                  data: {
                    currentAmount: { increment: amountToAdd },
                  },
                });

                await tx.campaign.update({
                  where: {
                    id: existing.p2pPage.campaignId,
                    organizationId: reference.organizationId,
                  },
                  data: {
                    currentAmount: { increment: amountToAdd },
                  },
                });
              } else if (existing.campaignId) {
                await tx.campaign.update({
                  where: {
                    id: existing.campaignId,
                    organizationId: reference.organizationId,
                  },
                  data: {
                    currentAmount: { increment: amountToAdd },
                  },
                });
              }
            }

            const updated = await tx.donation.findFirst({
              where: {
                id: existing.id,
                organizationId: reference.organizationId,
              },
            });
            return updated ?? existing;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw new ConflictException('Replay de webhook detectado');
        }
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2034'
        ) {
          lastConcurrencyError = err;
          continue;
        }
        throw err;
      }
    }

    throw lastConcurrencyError;
  }

  async handleCallback(input: {
    organizationId: string;
    gatewayRef: string;
    status: 'SUCCEEDED' | 'FAILED';
    eventId?: string;
    timestamp?: string;
    signature?: string;
    rawBody?: Buffer;
  }) {
    // Se lee en cada request para no cachear un secreto ausente/cambiado.
    const secret = process.env[DONATIONS_WEBHOOK_SECRET_ENV]?.trim();
    if (!secret) {
      throw new ServiceUnavailableException({
        message: 'Webhook de donaciones no configurado',
        error: 'WEBHOOK_NOT_CONFIGURED',
      });
    }

    if (!Buffer.isBuffer(input.rawBody)) {
      throw new UnauthorizedException(
        'Cuerpo crudo requerido para verificar firma',
      );
    }

    const eventId = input.eventId?.trim();
    if (!isValidWebhookEventId(eventId)) {
      throw new UnauthorizedException('x-webhook-event-id inválido o ausente');
    }

    const timestamp = input.timestamp?.trim();
    if (!isValidWebhookTimestamp(timestamp)) {
      throw new UnauthorizedException(
        'x-webhook-timestamp inválido o fuera de ventana',
      );
    }

    const signatureValid = verifyDonationsWebhookSignature({
      secret,
      timestamp: timestamp!,
      eventId,
      rawBody: input.rawBody,
      signature: input.signature,
    });
    if (!signatureValid) {
      throw new UnauthorizedException('Firma de webhook inválida');
    }

    return this.confirmDonation(
      {
        gatewayRef: input.gatewayRef,
        organizationId: input.organizationId,
      },
      input.status,
      { eventId },
    );
  }

  // --- Endpoints para Portal Donante ---

  private isAdminRole(role?: string): boolean {
    return role === 'ADMIN' || role === 'SUPERADMIN';
  }

  private async findMemberForUser(orgId: string, user: AuthUser) {
    if (!user || (!user.email && !user.rut)) {
      return null;
    }

    const conditions: any[] = [];
    if (user.email) {
      conditions.push({ email: user.email });
    }
    if (user.rut) {
      conditions.push({ rut: user.rut });
    }

    return this.prisma.member.findFirst({
      where: {
        organizationId: orgId,
        OR: conditions,
      },
    });
  }

  async findMyDonations(orgId: string, user: AuthUser) {
    const member = await this.findMemberForUser(orgId, user);
    if (!member) {
      return [];
    }

    return this.prisma.donation.findMany({
      where: {
        organizationId: orgId,
        memberId: member.id,
      },
      include: {
        campaign: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateReceiptPdf(
    orgId: string,
    user: AuthUser,
    donationId: string,
  ): Promise<Buffer> {
    const donation = await this.findOwnedDonationForReceipt(orgId, user, {
      id: donationId,
    });
    return this.renderReceiptPdf(orgId, donation);
  }

  async generateReceiptPdfByCaptureId(
    orgId: string,
    user: AuthUser,
    captureId: string,
  ): Promise<Buffer> {
    const donation = await this.findOwnedDonationForReceipt(orgId, user, {
      captureId,
    });
    return this.renderReceiptPdf(orgId, donation);
  }

  private async findOwnedDonationForReceipt(
    orgId: string,
    user: AuthUser,
    lookup: Prisma.DonationWhereInput,
  ): Promise<ReceiptDonation> {
    const isAdmin = this.isAdminRole(user?.role);
    const member = isAdmin ? null : await this.findMemberForUser(orgId, user);
    if (!isAdmin && !member) {
      this.logger.warn(
        `denied_attempt: receipt ownership could not be resolved in org ${orgId}`,
      );
      throw new NotFoundException('Receipt not found');
    }

    const donation = await this.prisma.donation.findFirst({
      where: isAdmin
        ? { ...lookup, organizationId: orgId }
        : { ...lookup, organizationId: orgId, memberId: member!.id },
      include: receiptDonationInclude,
    });

    if (!donation || (!isAdmin && !donation.member)) {
      this.logger.warn(
        `denied_attempt: receipt ownership verification failed in org ${orgId}`,
      );
      throw new NotFoundException('Receipt not found');
    }

    return donation;
  }

  private async renderReceiptPdf(
    orgId: string,
    donation: ReceiptDonation,
  ): Promise<Buffer> {
    const member = donation.member;
    const org = donation.organization;
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]);
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = page.getSize();
    const margin = 50;

    const primaryColor = rgb(0.08, 0.45, 0.38);
    const darkText = rgb(0.1, 0.1, 0.1);
    const grayText = rgb(0.4, 0.4, 0.4);

    page.drawText(sanitizePdfText(org?.name || 'ONG Impacta+'), {
      x: margin,
      y: height - margin - 20,
      size: 20,
      font: boldFont,
      color: primaryColor,
    });

    page.drawText(sanitizePdfText(`Organizacion: ${org?.slug || orgId}`), {
      x: margin,
      y: height - margin - 40,
      size: 10,
      font,
      color: grayText,
    });

    page.drawText('COMPROBANTE DE DONACION', {
      x: margin,
      y: height - margin - 85,
      size: 16,
      font: boldFont,
      color: darkText,
    });

    page.drawLine({
      start: { x: margin, y: height - margin - 95 },
      end: { x: width - margin, y: height - margin - 95 },
      thickness: 1,
      color: primaryColor,
    });

    let y = height - margin - 130;
    const lineSpacing = 24;

    const drawRow = (label: string, value: string) => {
      page.drawText(sanitizePdfText(label), {
        x: margin,
        y,
        size: 11,
        font: boldFont,
        color: darkText,
      });
      page.drawText(sanitizePdfText(value), {
        x: margin + 160,
        y,
        size: 11,
        font,
        color: darkText,
      });
      y -= lineSpacing;
    };

    drawRow('No. Recibo:', donation.id);
    drawRow('Fecha:', new Date(donation.createdAt).toISOString().slice(0, 10));
    drawRow(
      'Donante:',
      member ? `${member.firstName} ${member.lastName}` : 'Donante anónimo',
    );
    drawRow('RUT Donante:', member?.rut || 'N/A');
    drawRow('Campana:', donation.campaign?.name || 'Aporte General');

    const amountClp = Math.round(Number(donation.amount));
    drawRow('Monto:', `$${amountClp.toLocaleString('es-CL')} CLP`);
    drawRow('Estado:', donation.status);
    drawRow(
      'Origen:',
      donation.sourceType ||
        (donation.p2pPageId
          ? 'P2P'
          : donation.subscriptionId
            ? 'SUBSCRIPTION'
            : 'DIRECT'),
    );
    if (donation.p2pPage) {
      drawRow('Pagina P2P:', donation.p2pPage.title);
    }
    if (donation.subscription) {
      drawRow('Suscripcion:', donation.subscription.id);
    }
    if (donation.captureId) {
      drawRow('Referencia de pago:', donation.captureId);
    }
    if (donation.recurringStatus) {
      drawRow('Recurrencia:', donation.recurringStatus);
    }

    page.drawText(
      sanitizePdfText(
        'Este documento es un comprobante de donacion emitido por Impacta+.',
      ),
      {
        x: margin,
        y: margin + 20,
        size: 9,
        font,
        color: grayText,
      },
    );

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }

  async updateRecurringStatus(
    orgId: string,
    user: AuthUser,
    donationId: string,
    status: 'PAUSED' | 'CANCELLED' | 'ACTIVE',
  ) {
    const isAdmin = this.isAdminRole(user?.role);
    const member = isAdmin ? null : await this.findMemberForUser(orgId, user);
    if (!isAdmin && !member) {
      this.logger.warn(
        `denied_attempt: No member found for user ${user?.email} in org ${orgId}`,
      );
      throw new NotFoundException('Donation not found');
    }

    const donation = await this.prisma.donation.findFirst({
      where: { id: donationId, organizationId: orgId },
    });

    if (!donation || (!isAdmin && donation.memberId !== member!.id)) {
      this.logger.warn(
        `denied_attempt: recurring status change on donation ${donationId} denied in org ${orgId}`,
      );
      throw new NotFoundException('Donation not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (donation.subscriptionId) {
        // El bloqueo de la fila de la suscripción serializa PATCH concurrentes
        // y garantiza que suscripción y todas sus donaciones terminen iguales.
        await tx.recurringSubscription.updateMany({
          where: { id: donation.subscriptionId, organizationId: orgId },
          data: { status },
        });
        await tx.donation.updateMany({
          where: {
            subscriptionId: donation.subscriptionId,
            organizationId: orgId,
          },
          data: { recurringStatus: status },
        });
        const refreshed = await tx.donation.findFirst({
          where: { id: donation.id, organizationId: orgId },
        });
        if (!refreshed) {
          throw new NotFoundException('Donation not found');
        }
        return refreshed;
      }

      return tx.donation.update({
        where: { id: donation.id },
        data: { recurringStatus: status },
      });
    });

    return updated;
  }
}
