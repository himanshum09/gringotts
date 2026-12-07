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
}

interface CategoryDto {
  id: string;
  name: string;
}

interface BudgetProgressDto {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  month: string;
  currency: string;
  limit: string;
  spent: string;
  remaining: string;
  percentUsed: number;
  status: 'on_track' | 'warning' | 'exceeded';
}

interface ListBudgetsDto {
  month: string;
  budgets: BudgetProgressDto[];
}

interface CurrencyBudgetSummaryDto {
  currency: string;
  overallBudget: BudgetProgressDto | null;
  totalCategoryBudgeted: string;
  totalSpent: string;
  onTrackCount: number;
  warningCount: number;
  exceededCount: number;
  budgets: BudgetProgressDto[];
}

interface BudgetSummaryDto {
  month: string;
  currencies: CurrencyBudgetSummaryDto[];
}

describe('BudgetsController (e2e)', () => {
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

  it('rejects unauthenticated requests with 401 on all budget endpoints', async () => {
    const server = app.getHttpServer();
    const fakeId = '01950000-0000-7000-8000-000000000999';

    await request(server).get('/api/budgets').expect(401);
    await request(server).get('/api/budgets/summary').expect(401);
    await request(server).get(`/api/budgets/${fakeId}`).expect(401);
    await request(server).post('/api/budgets').send({}).expect(401);
    await request(server).patch(`/api/budgets/${fakeId}`).send({ amount: '100' }).expect(401);
    await request(server).delete(`/api/budgets/${fakeId}`).expect(401);
  });

  it('supports CRUD, duplicate conflict handling, subcategory roll-up, summary, and cross-user isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({ email: `budget.a.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regA.body as { id: string }).id);

    const regB = await agentB
      .post('/api/auth/register')
      .send({ email: `budget.b.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regB.body as { id: string }).id);

    // Create two INR accounts for User A (for expenses + transfer exclusion test)
    const checkingRes = await agentA
      .post('/api/accounts')
      .send({ name: 'Checking', type: 'savings_account', currency: 'INR', balance: '10000.00' })
      .expect(201);
    const checking = (checkingRes.body as { account: AccountDto }).account;

    const walletRes = await agentA
      .post('/api/accounts')
      .send({ name: 'Wallet', type: 'wallet', currency: 'INR', balance: '1000.00' })
      .expect(201);
    const wallet = (walletRes.body as { account: AccountDto }).account;

    // Create parent category (Food) and child subcategory (Restaurants)
    const foodCatRes = await agentA
      .post('/api/categories')
      .send({ name: `Food ${runId}` })
      .expect(201);
    const foodCat = (foodCatRes.body as { category: CategoryDto }).category;

    const restCatRes = await agentA
      .post('/api/categories')
      .send({ name: `Restaurants ${runId}`, parentCategoryId: foodCat.id })
      .expect(201);
    const restCat = (restCatRes.body as { category: CategoryDto }).category;

    const month = '2026-10';

    // 1. Create overall budget (INR 2000.00) and Food category budget (INR 500.00)
    const overallRes = await agentA
      .post('/api/budgets')
      .send({ month, amount: '2000', currency: 'inr' })
      .expect(201);
    const overallBudget = (overallRes.body as { budget: BudgetProgressDto }).budget;
    expect(overallBudget).toMatchObject({
      categoryId: null,
      month,
      currency: 'INR',
      limit: '2000.00',
      spent: '0.00',
      remaining: '2000.00',
      percentUsed: 0,
      status: 'on_track',
    });

    const foodBudgetRes = await agentA
      .post('/api/budgets')
      .send({ categoryId: foodCat.id, month, amount: '500.00', currency: 'INR' })
      .expect(201);
    const foodBudget = (foodBudgetRes.body as { budget: BudgetProgressDto }).budget;
    expect(foodBudget).toMatchObject({
      categoryId: foodCat.id,
      categoryName: `Food ${runId}`,
      limit: '500.00',
      spent: '0.00',
      remaining: '500.00',
      status: 'on_track',
    });

    // 2. Duplicate overall and duplicate category budgets -> 409 Conflict
    await agentA
      .post('/api/budgets')
      .send({ month, amount: '2500.00', currency: 'INR' })
      .expect(409);

    await agentA
      .post('/api/budgets')
      .send({ categoryId: foodCat.id, month, amount: '600.00', currency: 'INR' })
      .expect(409);

    // 3. Create real transactions in 2026-10:
    // - Food expense: 200.00
    // - Restaurants (child of Food) expense: 400.00 -> Food total = 600.00 (exceeded on 500.00 limit)
    // - Uncategorized expense: 1000.00 -> Overall total = 1600.00 (80% warning on 2000.00 limit)
    // - Income (credit): 5000.00 -> excluded
    // - Transfer: 300.00 -> excluded
    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        categoryId: foodCat.id,
        amount: '200.00',
        type: 'debit',
        date: '2026-10-05',
      })
      .expect(201);

    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        categoryId: restCat.id,
        amount: '400.00',
        type: 'debit',
        date: '2026-10-08',
      })
      .expect(201);

    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        amount: '1000.00',
        type: 'debit',
        date: '2026-10-12',
      })
      .expect(201);

    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        amount: '5000.00',
        type: 'credit',
        date: '2026-10-01',
      })
      .expect(201);

    await agentA
      .post('/api/transactions/transfers')
      .send({
        fromAccountId: checking.id,
        toAccountId: wallet.id,
        amount: '300.00',
        date: '2026-10-15',
      })
      .expect(201);

    // 4. Verify GET /api/budgets?month=2026-10 reflects subcategory roll-up & excludes transfer/income
    const listRes = await agentA.get(`/api/budgets?month=${month}`).expect(200);
    const listBody = listRes.body as ListBudgetsDto;
    expect(listBody.month).toBe(month);
    expect(listBody.budgets).toHaveLength(2);
    expect(listBody.budgets[0]).toMatchObject({
      id: overallBudget.id,
      limit: '2000.00',
      spent: '1600.00',
      remaining: '400.00',
      percentUsed: 80,
      status: 'warning',
    });
    expect(listBody.budgets[1]).toMatchObject({
      id: foodBudget.id,
      limit: '500.00',
      spent: '600.00',
      remaining: '-100.00',
      percentUsed: 120,
      status: 'exceeded',
    });

    // 5. Verify GET /api/budgets/summary?month=2026-10
    const summaryRes = await agentA.get(`/api/budgets/summary?month=${month}`).expect(200);
    const summary = summaryRes.body as BudgetSummaryDto;
    expect(summary.month).toBe(month);
    expect(summary.currencies).toHaveLength(1);
    expect(summary.currencies[0]).toMatchObject({
      currency: 'INR',
      totalCategoryBudgeted: '500.00',
      totalSpent: '1600.00',
      onTrackCount: 0,
      warningCount: 1,
      exceededCount: 1,
    });
    expect(summary.currencies[0]?.overallBudget?.id).toBe(overallBudget.id);

    // 6. PATCH Food budget limit from 500.00 -> 1000.00 (exceeded -> on_track)
    const patchRes = await agentA
      .patch(`/api/budgets/${foodBudget.id}`)
      .send({ amount: '1000.00' })
      .expect(200);
    const updatedFood = (patchRes.body as { budget: BudgetProgressDto }).budget;
    expect(updatedFood).toMatchObject({
      id: foodBudget.id,
      limit: '1000.00',
      spent: '600.00',
      remaining: '400.00',
      percentUsed: 60,
      status: 'on_track',
    });

    // 7. Cross-user isolation: User B gets 404 on User A's budget
    await agentB.get(`/api/budgets/${foodBudget.id}`).expect(404);
    await agentB.patch(`/api/budgets/${foodBudget.id}`).send({ amount: '999.00' }).expect(404);
    await agentB.delete(`/api/budgets/${foodBudget.id}`).expect(404);

    // 8. DELETE budget -> 204, then GET -> 404
    await agentA.delete(`/api/budgets/${foodBudget.id}`).expect(204);
    await agentA.get(`/api/budgets/${foodBudget.id}`).expect(404);
  });
});
