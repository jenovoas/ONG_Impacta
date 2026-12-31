import { Module } from '@nestjs/common';
import { DonationsModule } from '../donations/donations.module';
import { MercadoPagoController } from './mercadopago.controller';
import { MercadoPagoPaymentsService } from './mercadopago-payments.service';
import { PaymentsCoreModule } from './payments-core.module';

@Module({
  imports: [DonationsModule, PaymentsCoreModule],
  controllers: [MercadoPagoController],
  providers: [MercadoPagoPaymentsService],
  exports: [MercadoPagoPaymentsService],
})
export class PaymentsModule {}
