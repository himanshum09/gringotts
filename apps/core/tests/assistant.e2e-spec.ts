import type { Db } from '@fin-folio/db';
import { inArray, userIdentity } from '@fin-folio/db';
import { DB } from '@fin-folio/db/nestjs';
import type { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import {
  LLM_PROVIDER,
  type LlmGenerateParams,
  type LlmGenerateResult,
  type LlmProvider,
} from '../src/assistant/llm-provider.interface';

class DeterministicFakeLlmProvider implements LlmProvider {
  readonly providerName = 'fake-gemini';
  readonly modelName = 'gemini-2.5-flash-test';

  isConfigured(): boolean {
    return true;
  }

  async generateWithTools(params: LlmGenerateParams): Promise<LlmGenerateResult> {
    const lastMessage = params.messages[params.messages.length - 1];

    if (lastMessage?.role === 'user') {
      return Promise.resolve({
        text: '',
        toolCalls: [
          {
            id: 'fake-call-1',
            name: 'get_monthly_summary',
            args: { month: '2026-12' },
          },
        ],
      });
    }

    if (lastMessage?.role === 'tool') {
      const toolOutput = lastMessage.responses[0]?.response as {
        month?: string;
        currencies?: {
          currency: string;
          totalIncome: string;
          totalExpenses: string;
          netSavings: string;
        }[];
      };
      const first = toolOutput.currencies?.[0];
      if (!first) {
        return Promise.resolve({
          text: `No transactions found for ${toolOutput.month ?? 'that month'}.`,
          toolCalls: [],
        });
      }

      return Promise.resolve({
        text: `For ${toolOutput.month ?? 'unknown'}, income was ${first.totalIncome}, expenses were ${first.totalExpenses}, and net savings were ${first.netSavings}.`,
        toolCalls: [],
      });
    }

    return Promise.resolve({
      text: 'Done.',
      toolCalls: [],
    });
  }
}

describe('AssistantController (e2e)', () => {
  let app: INestApplication<App>;
  let db: Db;
  const createdUserIds: string[] = [];
  const runId = randomUUID().slice(0, 8);
  const password = 'Correct-Horse-Battery-99';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(LLM_PROVIDER)
      .useValue(new DeterministicFakeLlmProvider())
      .compile();

    app = moduleFixture.createNestApplication({ bufferLogs: true });
    configureApp(app);
    await app.init();

    db = app.get<Db>(DB);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.delete(userIdentity).where(inArray(userIdentity.id, createdUserIds));
    }
    await app.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const server = app.getHttpServer();

    await request(server).get('/api/assistant/status').expect(401);
    await request(server).post('/api/assistant/chat').send({ message: 'Hello' }).expect(401);
  });

  it('returns status, validates chat payload, and executes tool-use end-to-end against real user DB data', async () => {
    const agent = request.agent(app.getHttpServer());

    const regRes = await agent
      .post('/api/auth/register')
      .send({ email: `assistant.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regRes.body as { id: string }).id);

    // 1. GET /api/assistant/status
    const statusRes = await agent.get('/api/assistant/status').expect(200);
    expect(statusRes.body).toEqual({
      configured: true,
      provider: 'fake-gemini',
      model: 'gemini-2.5-flash-test',
    });

    // 2. Validation errors -> 400
    await agent.post('/api/assistant/chat').send({ message: '   ' }).expect(400);
    await agent
      .post('/api/assistant/chat')
      .send({ message: 'Hello', extraField: true })
      .expect(400);

    // 3. Seed real account + income/expense transactions for this user in 2026-12
    const accRes = await agent
      .post('/api/accounts')
      .send({
        name: 'Primary Savings',
        type: 'savings_account',
        currency: 'INR',
        balance: '10000.00',
      })
      .expect(201);
    const accountId = (accRes.body as { account: { id: string } }).account.id;

    await agent
      .post('/api/transactions')
      .send({
        financialAccountId: accountId,
        amount: '50000.00',
        type: 'credit',
        status: 'posted',
        payee: 'Employer',
        date: '2026-12-01',
      })
      .expect(201);

    await agent
      .post('/api/transactions')
      .send({
        financialAccountId: accountId,
        amount: '12500.50',
        type: 'debit',
        status: 'posted',
        payee: 'Rent & Groceries',
        date: '2026-12-05',
      })
      .expect(201);

    // 4. POST /api/assistant/chat triggers get_monthly_summary against real DB data
    const chatRes = await agent
      .post('/api/assistant/chat')
      .send({
        message: 'Summarize my December 2026 spending and savings',
      })
      .expect(200);

    expect(chatRes.body).toEqual({
      reply:
        'For 2026-12, income was 50000.00 INR, expenses were 12500.50 INR, and net savings were 37499.50 INR.',
      toolsUsed: [{ name: 'get_monthly_summary', args: { month: '2026-12' } }],
      model: 'gemini-2.5-flash-test',
    });
  });
});
