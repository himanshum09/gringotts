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
  currency: string;
  balance: string;
}

interface CategoryDto {
  id: string;
  name: string;
}

interface TransactionDto {
  id: string;
  financialAccountId: string;
  categoryId: string | null;
  transferTransactionId: string | null;
  amount: string;
  currency: string;
  type: 'debit' | 'credit';
  status: 'pending' | 'posted' | 'cancelled';
  payee: string | null;
  description: string | null;
  note: string | null;
  referenceId: string | null;
  date: string;
}

interface PaginatedTransactionsDto {
  transactions: TransactionDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface MonthlySummaryCategoryDto {
  categoryId: string | null;
  categoryName: string;
  total: string;
  count: number;
}

interface MonthlySummaryCurrencyDto {
  currency: string;
  totalIncome: string;
  totalExpenses: string;
  netSavings: string;
  savingsRate: number | null;
  transactionCount: number;
  expensesByCategory: MonthlySummaryCategoryDto[];
  incomeByCategory: MonthlySummaryCategoryDto[];
}

interface MonthlySummaryDto {
  month: string;
  fromDate: string;
  toDate: string;
  currencies: MonthlySummaryCurrencyDto[];
}

describe('TransactionsController (e2e)', () => {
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

  it('rejects unauthenticated requests with 401 on all transaction endpoints', async () => {
    const server = app.getHttpServer();
    const fakeId = '01950000-0000-7000-8000-000000000999';

    await request(server).get('/api/transactions').expect(401);
    await request(server).get('/api/transactions/summary/monthly').expect(401);
    await request(server).get(`/api/transactions/${fakeId}`).expect(401);
    await request(server).post('/api/transactions').send({}).expect(401);
    await request(server).post('/api/transactions/transfers').send({}).expect(401);
    await request(server).patch(`/api/transactions/${fakeId}`).send({ note: 'x' }).expect(401);
    await request(server).delete(`/api/transactions/${fakeId}`).expect(401);
  });

  it('supports CRUD, atomic balance updates, status transitions, transfers, filtering, monthly summary, and isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({ email: `tx.a.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regA.body as { id: string }).id);

    const regB = await agentB
      .post('/api/auth/register')
      .send({ email: `tx.b.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regB.body as { id: string }).id);

    const getAccountBalance = async (accountId: string): Promise<string> => {
      const res = await agentA.get(`/api/accounts/${accountId}`).expect(200);
      return (res.body as { account: AccountDto }).account.balance;
    };

    // Create two INR accounts for User A
    const checkingRes = await agentA
      .post('/api/accounts')
      .send({ name: 'Checking', type: 'savings_account', currency: 'INR', balance: '1000.00' })
      .expect(201);
    const checking = (checkingRes.body as { account: AccountDto }).account;

    const walletRes = await agentA
      .post('/api/accounts')
      .send({ name: 'Wallet', type: 'wallet', currency: 'INR', balance: '200.00' })
      .expect(201);
    const wallet = (walletRes.body as { account: AccountDto }).account;

    // Create two custom categories for User A
    const foodCatRes = await agentA
      .post('/api/categories')
      .send({ name: `Food ${runId}` })
      .expect(201);
    const foodCat = (foodCatRes.body as { category: CategoryDto }).category;

    const salaryCatRes = await agentA
      .post('/api/categories')
      .send({ name: `Salary ${runId}` })
      .expect(201);
    const salaryCat = (salaryCatRes.body as { category: CategoryDto }).category;

    // 1. Create posted credit (income) -> balance 1000.00 + 5000.00 = 6000.00
    const incomeRes = await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        categoryId: salaryCat.id,
        amount: '5000',
        type: 'credit',
        payee: 'Acme Corp',
        description: 'Monthly salary',
        referenceId: `SAL-${runId}`,
        date: '2026-11-01',
      })
      .expect(201);
    const incomeTx = (incomeRes.body as { transaction: TransactionDto }).transaction;
    expect(incomeTx.amount).toBe('5000.00');
    expect(incomeTx.currency).toBe('INR');
    expect(incomeTx.status).toBe('posted');
    expect(await getAccountBalance(checking.id)).toBe('6000.00');

    // Duplicate referenceId on same account -> 409 Conflict
    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        amount: '5000.00',
        type: 'credit',
        referenceId: `SAL-${runId}`,
        date: '2026-11-01',
      })
      .expect(409);

    // 2. Create posted debit (expense) -> balance 6000.00 - 1250.50 = 4749.50
    const expenseRes = await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        categoryId: foodCat.id,
        amount: '1250.5',
        type: 'debit',
        payee: 'Swiggy',
        note: 'Team lunch',
        date: '2026-11-10',
      })
      .expect(201);
    const expenseTx = (expenseRes.body as { transaction: TransactionDto }).transaction;
    expect(await getAccountBalance(checking.id)).toBe('4749.50');

    // 3. Create uncategorized debit -> balance 4749.50 - 249.50 = 4500.00
    await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        amount: '249.50',
        type: 'debit',
        payee: 'Corner Store',
        date: '2026-11-12',
      })
      .expect(201);
    expect(await getAccountBalance(checking.id)).toBe('4500.00');

    // 4. Status transitions: pending -> posted -> cancelled
    const pendingRes = await agentA
      .post('/api/transactions')
      .send({
        financialAccountId: checking.id,
        amount: '300.00',
        type: 'debit',
        status: 'pending',
        payee: 'Pending Merchant',
        date: '2026-11-15',
      })
      .expect(201);
    const pendingTx = (pendingRes.body as { transaction: TransactionDto }).transaction;
    expect(await getAccountBalance(checking.id)).toBe('4500.00');

    // pending -> posted (-300.00 => 4200.00)
    await agentA.patch(`/api/transactions/${pendingTx.id}`).send({ status: 'posted' }).expect(200);
    expect(await getAccountBalance(checking.id)).toBe('4200.00');

    // posted -> cancelled (+300.00 => 4500.00)
    await agentA
      .patch(`/api/transactions/${pendingTx.id}`)
      .send({ status: 'cancelled' })
      .expect(200);
    expect(await getAccountBalance(checking.id)).toBe('4500.00');

    // 5. Paired transfer: checking (4500.00 -> 4000.00) to wallet (200.00 -> 700.00)
    const transferRes = await agentA
      .post('/api/transactions/transfers')
      .send({
        fromAccountId: checking.id,
        toAccountId: wallet.id,
        amount: '500.00',
        date: '2026-11-18',
        note: 'Top up wallet',
      })
      .expect(201);
    const { debitTransaction, creditTransaction } = transferRes.body as {
      debitTransaction: TransactionDto;
      creditTransaction: TransactionDto;
    };
    expect(debitTransaction.transferTransactionId).toBe(creditTransaction.id);
    expect(creditTransaction.transferTransactionId).toBe(debitTransaction.id);
    expect(await getAccountBalance(checking.id)).toBe('4000.00');
    expect(await getAccountBalance(wallet.id)).toBe('700.00');

    // 6. Monthly summary excludes transfers and cancelled transactions
    const summaryRes = await agentA
      .get('/api/transactions/summary/monthly?month=2026-11')
      .expect(200);
    const summary = summaryRes.body as MonthlySummaryDto;
    expect(summary.month).toBe('2026-11');
    expect(summary.fromDate).toBe('2026-11-01');
    expect(summary.toDate).toBe('2026-11-30');
    expect(summary.currencies).toHaveLength(1);
    expect(summary.currencies[0]).toMatchObject({
      currency: 'INR',
      totalIncome: '5000.00',
      totalExpenses: '1500.00',
      netSavings: '3500.00',
      savingsRate: 70,
      transactionCount: 3,
    });
    expect(summary.currencies[0]?.expensesByCategory).toEqual([
      expect.objectContaining({
        categoryId: foodCat.id,
        categoryName: `Food ${runId}`,
        total: '1250.50',
        count: 1,
      }),
      expect.objectContaining({
        categoryId: null,
        categoryName: 'Uncategorized',
        total: '249.50',
        count: 1,
      }),
    ]);

    // 7. Filtered & paginated listing
    const noTransfersRes = await agentA
      .get('/api/transactions?includeTransfers=false&limit=2&page=1')
      .expect(200);
    const noTransfers = noTransfersRes.body as PaginatedTransactionsDto;
    expect(noTransfers.pagination.total).toBe(4);
    expect(noTransfers.pagination.totalPages).toBe(2);
    expect(noTransfers.transactions).toHaveLength(2);

    const searchRes = await agentA
      .get(`/api/transactions?accountId=${checking.id}&search=swiggy`)
      .expect(200);
    const searchBody = searchRes.body as PaginatedTransactionsDto;
    expect(searchBody.pagination.total).toBe(1);
    expect(searchBody.transactions[0]?.id).toBe(expenseTx.id);

    const categoryFilterRes = await agentA
      .get(`/api/transactions?categoryId=${salaryCat.id}&type=credit&status=posted`)
      .expect(200);
    expect((categoryFilterRes.body as PaginatedTransactionsDto).pagination.total).toBe(1);

    const dateRangeRes = await agentA
      .get('/api/transactions?fromDate=2026-11-10&toDate=2026-11-12')
      .expect(200);
    expect((dateRangeRes.body as PaginatedTransactionsDto).pagination.total).toBe(2);

    // 8. Editing a transfer rejects immutable fields, updates both legs & adjusts balances
    await agentA
      .patch(`/api/transactions/${debitTransaction.id}`)
      .send({ type: 'credit' })
      .expect(400);

    const updatedTransferRes = await agentA
      .patch(`/api/transactions/${debitTransaction.id}`)
      .send({ amount: '750.00', note: 'Bigger top up' })
      .expect(200);
    const updatedTransfer = updatedTransferRes.body as {
      transaction: TransactionDto;
      counterpartTransaction: TransactionDto;
    };
    expect(updatedTransfer.transaction.amount).toBe('750.00');
    expect(updatedTransfer.counterpartTransaction.amount).toBe('750.00');
    expect(updatedTransfer.counterpartTransaction.note).toBe('Bigger top up');
    expect(await getAccountBalance(checking.id)).toBe('3750.00');
    expect(await getAccountBalance(wallet.id)).toBe('950.00');

    // 9. Cross-user isolation: User B gets 404 on User A's transactions
    await agentB.get(`/api/transactions/${incomeTx.id}`).expect(404);
    await agentB.patch(`/api/transactions/${incomeTx.id}`).send({ note: 'hijack' }).expect(404);
    await agentB.delete(`/api/transactions/${incomeTx.id}`).expect(404);

    // 10. Deleting a transfer deletes both legs and reverses both account balances
    await agentA.delete(`/api/transactions/${debitTransaction.id}`).expect(204);
    await agentA.get(`/api/transactions/${debitTransaction.id}`).expect(404);
    await agentA.get(`/api/transactions/${creditTransaction.id}`).expect(404);
    expect(await getAccountBalance(checking.id)).toBe('4500.00');
    expect(await getAccountBalance(wallet.id)).toBe('200.00');
  });
});
