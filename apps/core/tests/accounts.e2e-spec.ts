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

interface AccountDto {
  id: string;
  name: string;
  type: string;
  currency: string;
  creditLimit: string | null;
  balance: string;
  institutionName: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CurrencySummaryDto {
  currency: string;
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  accountCount: number;
  assetCount: number;
  liabilityCount: number;
  byType: Record<string, { totalBalance: string; count: number }>;
}

interface SummaryDto {
  totalActiveAccounts: number;
  currencies: CurrencySummaryDto[];
}

describe('AccountsController (e2e)', () => {
  let app: INestApplication<App>;
  let db: Db;
  const createdUserIds: string[] = [];
  const runId = randomUUID().slice(0, 8);
  const password = 'Correct-Horse-Battery-99';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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

  it('rejects unauthenticated requests with 401 on all account endpoints', async () => {
    const server = app.getHttpServer();
    const fakeId = '01950000-0000-7000-8000-000000000999';

    await request(server).get('/api/accounts').expect(401);
    await request(server).get('/api/accounts/summary').expect(401);
    await request(server).get(`/api/accounts/${fakeId}`).expect(401);
    await request(server)
      .post('/api/accounts')
      .send({ name: 'Test', type: 'savings_account', currency: 'INR' })
      .expect(401);
    await request(server).patch(`/api/accounts/${fakeId}`).send({ name: 'Renamed' }).expect(401);
    await request(server).delete(`/api/accounts/${fakeId}`).expect(401);
  });

  it('supports full account CRUD, validation, archiving, multi-currency summary, and cross-user isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({ email: `accounts.a.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regA.body as { id: string }).id);

    const regB = await agentB
      .post('/api/auth/register')
      .send({ email: `accounts.b.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regB.body as { id: string }).id);

    // 1. Empty summary initially
    const emptySummaryRes = await agentA.get('/api/accounts/summary').expect(200);
    expect(emptySummaryRes.body).toEqual({
      currencies: [],
      totalActiveAccounts: 0,
    });

    // 2. Validation failures -> 400
    await agentA
      .post('/api/accounts')
      .send({
        name: 'Bad Savings',
        type: 'savings_account',
        currency: 'INR',
        creditLimit: '50000',
      })
      .expect(400);

    await agentA
      .post('/api/accounts')
      .send({
        name: 'Bad Credit Card',
        type: 'credit_card',
        currency: 'INR',
        creditLimit: '0',
      })
      .expect(400);

    await agentA
      .post('/api/accounts')
      .send({
        name: 'Bad Currency',
        type: 'wallet',
        currency: 'IN',
      })
      .expect(400);

    await agentA.get('/api/accounts/not-a-uuid').expect(400);

    // 3. Create accounts across types & currencies
    const savingsRes = await agentA
      .post('/api/accounts')
      .send({
        name: '  HDFC Savings  ',
        type: 'savings_account',
        currency: 'inr',
        balance: '100000.5',
        institutionName: '  ',
      })
      .expect(201);
    const savings = (savingsRes.body as { account: AccountDto }).account;
    expect(savings.name).toBe('HDFC Savings');
    expect(savings.currency).toBe('INR');
    expect(savings.balance).toBe('100000.50');
    expect(savings.institutionName).toBeNull();
    expect(savings.creditLimit).toBeNull();
    expect(savings.isActive).toBe(true);

    const cardRes = await agentA
      .post('/api/accounts')
      .send({
        name: 'Millennia Credit Card',
        type: 'credit_card',
        currency: 'INR',
        balance: '-15000.25',
        creditLimit: '150000',
        institutionName: 'HDFC Bank',
      })
      .expect(201);
    const card = (cardRes.body as { account: AccountDto }).account;
    expect(card.balance).toBe('-15000.25');
    expect(card.creditLimit).toBe('150000.00');

    const usdRes = await agentA
      .post('/api/accounts')
      .send({
        name: 'US Brokerage',
        type: 'investment',
        currency: 'usd',
        balance: '2500.75',
      })
      .expect(201);
    const usdAccount = (usdRes.body as { account: AccountDto }).account;
    expect(usdAccount.currency).toBe('USD');

    // 4. List + type filter
    const listAllRes = await agentA.get('/api/accounts').expect(200);
    expect((listAllRes.body as { accounts: AccountDto[] }).accounts).toHaveLength(3);

    const listCardsRes = await agentA.get('/api/accounts?type=credit_card').expect(200);
    const cards = (listCardsRes.body as { accounts: AccountDto[] }).accounts;
    expect(cards).toHaveLength(1);
    expect(cards[0]?.id).toBe(card.id);

    // 5. Get by ID
    const getOneRes = await agentA.get(`/api/accounts/${savings.id}`).expect(200);
    expect((getOneRes.body as { account: AccountDto }).account.id).toBe(savings.id);

    // 6. Update rules: reject immutable fields & creditLimit on non-credit_card
    await agentA.patch(`/api/accounts/${savings.id}`).send({ balance: '999999.00' }).expect(400);
    await agentA.patch(`/api/accounts/${savings.id}`).send({ type: 'loan' }).expect(400);
    await agentA.patch(`/api/accounts/${savings.id}`).send({ currency: 'USD' }).expect(400);
    await agentA.patch(`/api/accounts/${savings.id}`).send({}).expect(400);
    await agentA.patch(`/api/accounts/${savings.id}`).send({ creditLimit: '25000.00' }).expect(400);

    // Valid update on savings & credit card
    const updatedSavingsRes = await agentA
      .patch(`/api/accounts/${savings.id}`)
      .send({ name: 'HDFC Primary Savings', institutionName: 'HDFC Bank' })
      .expect(200);
    const updatedSavings = (updatedSavingsRes.body as { account: AccountDto }).account;
    expect(updatedSavings.name).toBe('HDFC Primary Savings');
    expect(updatedSavings.institutionName).toBe('HDFC Bank');

    const updatedCardRes = await agentA
      .patch(`/api/accounts/${card.id}`)
      .send({ creditLimit: '200000.5' })
      .expect(200);
    expect((updatedCardRes.body as { account: AccountDto }).account.creditLimit).toBe('200000.50');

    // 7. Summary before archive (all 3 active accounts)
    const summaryBeforeRes = await agentA.get('/api/accounts/summary').expect(200);
    const summaryBefore = summaryBeforeRes.body as SummaryDto;
    expect(summaryBefore.totalActiveAccounts).toBe(3);
    expect(summaryBefore.currencies).toEqual([
      {
        currency: 'INR',
        totalAssets: '100000.50',
        totalLiabilities: '15000.25',
        netWorth: '85000.25',
        accountCount: 2,
        assetCount: 1,
        liabilityCount: 1,
        byType: {
          savings_account: { totalBalance: '100000.50', count: 1 },
          credit_card: { totalBalance: '-15000.25', count: 1 },
        },
      },
      {
        currency: 'USD',
        totalAssets: '2500.75',
        totalLiabilities: '0.00',
        netWorth: '2500.75',
        accountCount: 1,
        assetCount: 1,
        liabilityCount: 0,
        byType: {
          investment: { totalBalance: '2500.75', count: 1 },
        },
      },
    ]);

    // 8. Cross-user isolation: User B gets 404 on User A's accounts and empty list/summary
    await agentB.get(`/api/accounts/${savings.id}`).expect(404);
    await agentB.patch(`/api/accounts/${savings.id}`).send({ name: 'Hijacked' }).expect(404);
    await agentB.delete(`/api/accounts/${savings.id}`).expect(404);

    const listBRes = await agentB.get('/api/accounts').expect(200);
    expect((listBRes.body as { accounts: AccountDto[] }).accounts).toEqual([]);

    // 9. Soft-archive USD account
    const archiveRes = await agentA.delete(`/api/accounts/${usdAccount.id}`).expect(200);
    expect((archiveRes.body as { account: AccountDto }).account.isActive).toBe(false);

    // Excluded from default list, included when includeInactive=true
    const activeOnlyRes = await agentA.get('/api/accounts').expect(200);
    expect((activeOnlyRes.body as { accounts: AccountDto[] }).accounts).toHaveLength(2);

    const withInactiveRes = await agentA.get('/api/accounts?includeInactive=true').expect(200);
    expect((withInactiveRes.body as { accounts: AccountDto[] }).accounts).toHaveLength(3);

    // Excluded from summary
    const summaryAfterRes = await agentA.get('/api/accounts/summary').expect(200);
    const summaryAfter = summaryAfterRes.body as SummaryDto;
    expect(summaryAfter.totalActiveAccounts).toBe(2);
    expect(summaryAfter.currencies.map(c => c.currency)).toEqual(['INR']);
  });
});
