import { Module } from '@nestjs/common';
import { MercadoPagoConfigService } from './mercadopago-config.service';
import { MercadoPagoClient } from './mercadopago.client';

@Module({
  providers: [MercadoPagoConfigService, MercadoPagoClient],
  exports: [MercadoPagoConfigService, MercadoPagoClient],
})
export class PaymentsCoreModule {}
