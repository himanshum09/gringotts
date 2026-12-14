import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { BudgetsModule } from '../budgets/budgets.module';
import { CategoriesModule } from '../categories/categories.module';
import { LoansModule } from '../loans/loans.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { AssistantToolsService } from './assistant-tools.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { GeminiLlmProvider } from './gemini.provider';
import { LLM_PROVIDER } from './llm-provider.interface';

@Module({
  imports: [
    AuthModule,
    AccountsModule,
    TransactionsModule,
    BudgetsModule,
    LoansModule,
    CategoriesModule,
  ],
  controllers: [AssistantController],
  providers: [
    GeminiLlmProvider,
    {
      provide: LLM_PROVIDER,
      useExisting: GeminiLlmProvider,
    },
    AssistantToolsService,
    AssistantService,
  ],
  exports: [AssistantService],
})
export class AssistantModule {}
