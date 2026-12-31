import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Public } from '../../auth/decorators/public.decorator';
import { MercadoPagoPaymentsService } from './mercadopago-payments.service';
import { MercadoPagoConfigService } from './mercadopago-config.service';

@Controller('donations/mercadopago')
export class MercadoPagoController {
  constructor(
    private readonly paymentsService: MercadoPagoPaymentsService,
    private readonly configService: MercadoPagoConfigService,
  ) {}

  @Public()
  @Post('webhook')
  @HttpCode(200)
  webhook(
    @Req() req: Request,
    @Body() body: unknown,
    @Headers('x-signature') signature?: string,
    @Headers('x-request-id') requestId?: string,
    @Query() query?: Record<string, unknown>,
  ) {
    return this.paymentsService.handleWebhook({
      signatureHeader: signature,
      requestIdHeader: requestId,
      body,
      query: query ?? req.query ?? {},
    });
  }

  @Public()
  @Get('return/:donationId/:signature')
  async handleReturn(
    @Param('donationId') donationId: string,
    @Param('signature') signature: string,
    @Query() query: Record<string, unknown>,
    @Res() res: Response,
  ) {
    let base = '';
    try {
      base = this.configService.getAppPublicBaseUrl();
    } catch {
      res.status(302).end();
      return;
    }

    try {
      const result = await this.paymentsService.handleReturn({
        donationId,
        signature,
        query: query ?? {},
      });
      if (!result.ok) {
        res.redirect(302, `${base}/pago/resultado`);
        return;
      }
      res.redirect(
        302,
        `${base}/pago/resultado/${encodeURIComponent(result.donationId)}/${result.signature}`,
      );
    } catch {
      res.redirect(302, `${base}/pago/resultado`);
    }
  }

  @Public()
  @Get('status/:donationId/:signature')
  getStatus(
    @Param('donationId') donationId: string,
    @Param('signature') signature: string,
  ) {
    return this.paymentsService.getPublicStatus({ donationId, signature });
  }
}
