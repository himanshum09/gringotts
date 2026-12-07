import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { LoansController } from './loans.controller';
import { LoansRepository } from './loans.repository';
import { LoansService } from './loans.service';

@Module({
  imports: [AuthModule, AccountsModule],
  controllers: [LoansController],
  providers: [LoansRepository, LoansService],
  exports: [LoansService, LoansRepository],
})
export class LoansModule {}
