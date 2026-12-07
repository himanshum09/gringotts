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
  balance: string;
  isActive: boolean;
}

interface LoanDto {
  id: string;
  financialAccountId: string;
  accountName: string;
  institution: string | null;
  currency: string;
  accountBalance: string;
  isActive: boolean;
  principalAmount: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: number;
  startDate: string;
  nextDueDate: string;
  outstandingBalance: string;
  paidPrincipal: string;
  repaymentProgressPct: number;
}

interface LoanSummaryDto {
  currencies: {
    currency: string;
    totalOutstandingDebt: string;
    totalPrincipal: string;
    totalPaidPrincipal: string;
    totalMonthlyEmi: string;
    activeLoanCount: number;
  }[];
  upcomingDues: {
    loanId: string;
    financialAccountId: string;
    accountName: string;
    currency: string;
    emiAmount: string;
    nextDueDate: string;
    outstandingBalance: string;
  }[];
}

describe('LoansController (e2e)', () => {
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

  it('rejects unauthenticated requests with 401 on all loan endpoints', async () => {
    const server = app.getHttpServer();
    const fakeId = '01950000-0000-7000-8000-000000000999';

    await request(server).get('/api/loans').expect(401);
    await request(server).get('/api/loans/summary').expect(401);
    await request(server).get(`/api/loans/${fakeId}`).expect(401);
    await request(server).post('/api/loans').send({}).expect(401);
    await request(server).patch(`/api/loans/${fakeId}`).send({ emiAmount: '1000.00' }).expect(401);
    await request(server).delete(`/api/loans/${fakeId}`).expect(401);
  });

  it('supports CRUD, account-type validation, duplicate conflict, summary, cross-user isolation, and preserves financial_account on delete', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({ email: `loan.a.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regA.body as { id: string }).id);

    const regB = await agentB
      .post('/api/auth/register')
      .send({ email: `loan.b.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regB.body as { id: string }).id);

    // Create two loan accounts and one savings account for User A
    const homeLoanAccRes = await agentA
      .post('/api/accounts')
      .send({
        name: 'Home Loan',
        type: 'loan',
        currency: 'INR',
        balance: '-300000.00',
        institutionName: 'HDFC Bank',
      })
      .expect(201);
    const homeLoanAcc = (homeLoanAccRes.body as { account: AccountDto }).account;

    const carLoanAccRes = await agentA
      .post('/api/accounts')
      .send({
        name: 'Car Loan',
        type: 'loan',
        currency: 'USD',
        balance: '-4000.00',
        institutionName: 'Chase',
      })
      .expect(201);
    const carLoanAcc = (carLoanAccRes.body as { account: AccountDto }).account;

    const savingsAccRes = await agentA
      .post('/api/accounts')
      .send({
        name: 'Main Savings',
        type: 'savings_account',
        currency: 'INR',
        balance: '50000.00',
      })
      .expect(201);
    const savingsAcc = (savingsAccRes.body as { account: AccountDto }).account;

    // 1. Reject attaching loan details to a non-loan account -> 400
    await agentA
      .post('/api/loans')
      .send({
        financialAccountId: savingsAcc.id,
        principalAmount: '50000.00',
        interestRate: '7.50',
        emiAmount: '2500.00',
        tenureMonths: 24,
        startDate: '2026-01-01',
        nextDueDate: '2026-02-01',
      })
      .expect(400);

    // 2. Create loan details for Home Loan (INR) and Car Loan (USD)
    const homeLoanRes = await agentA
      .post('/api/loans')
      .send({
        financialAccountId: homeLoanAcc.id,
        principalAmount: '500000',
        interestRate: '8.5',
        emiAmount: '12500.00',
        tenureMonths: 60,
        startDate: '2025-01-05',
        nextDueDate: '2027-01-15',
      })
      .expect(201);
    const homeLoan = (homeLoanRes.body as { loan: LoanDto }).loan;
    expect(homeLoan).toMatchObject({
      financialAccountId: homeLoanAcc.id,
      accountName: 'Home Loan',
      institution: 'HDFC Bank',
      currency: 'INR',
      accountBalance: '-300000.00',
      isActive: true,
      principalAmount: '500000.00',
      interestRate: '8.50',
      emiAmount: '12500.00',
      tenureMonths: 60,
      startDate: '2025-01-05',
      nextDueDate: '2027-01-15',
      outstandingBalance: '300000.00',
      paidPrincipal: '200000.00',
      repaymentProgressPct: 40,
    });

    const carLoanRes = await agentA
      .post('/api/loans')
      .send({
        financialAccountId: carLoanAcc.id,
        principalAmount: '10000.00',
        interestRate: '6.25',
        emiAmount: '350.00',
        tenureMonths: 36,
        startDate: '2025-06-01',
        nextDueDate: '2027-01-05',
      })
      .expect(201);
    const carLoan = (carLoanRes.body as { loan: LoanDto }).loan;

    // 3. Reject duplicate loan details for the same account -> 409
    await agentA
      .post('/api/loans')
      .send({
        financialAccountId: homeLoanAcc.id,
        principalAmount: '500000.00',
        interestRate: '8.50',
        emiAmount: '12500.00',
        tenureMonths: 60,
        startDate: '2025-01-05',
        nextDueDate: '2027-01-15',
      })
      .expect(409);

    // 4. GET /api/loans and GET /api/loans/summary
    const listRes = await agentA.get('/api/loans').expect(200);
    const loansList = (listRes.body as { loans: LoanDto[] }).loans;
    expect(loansList).toHaveLength(2);

    const summaryRes = await agentA.get('/api/loans/summary').expect(200);
    const summary = summaryRes.body as LoanSummaryDto;
    expect(summary.currencies).toEqual([
      {
        currency: 'INR',
        totalOutstandingDebt: '300000.00',
        totalPrincipal: '500000.00',
        totalPaidPrincipal: '200000.00',
        totalMonthlyEmi: '12500.00',
        activeLoanCount: 1,
      },
      {
        currency: 'USD',
        totalOutstandingDebt: '4000.00',
        totalPrincipal: '10000.00',
        totalPaidPrincipal: '6000.00',
        totalMonthlyEmi: '350.00',
        activeLoanCount: 1,
      },
    ]);
    // upcomingDues sorted by nextDueDate ascending: Car Loan (2027-01-05) before Home Loan (2027-01-15)
    expect(summary.upcomingDues.map(d => d.loanId)).toEqual([carLoan.id, homeLoan.id]);

    // 5. PATCH /api/loans/:id (rejects financialAccountId via .strict(), updates valid fields)
    await agentA
      .patch(`/api/loans/${homeLoan.id}`)
      .send({ financialAccountId: carLoanAcc.id, emiAmount: '13000.00' })
      .expect(400);

    const patchRes = await agentA
      .patch(`/api/loans/${homeLoan.id}`)
      .send({ emiAmount: '13500.00', nextDueDate: '2027-02-15' })
      .expect(200);
    expect((patchRes.body as { loan: LoanDto }).loan).toMatchObject({
      id: homeLoan.id,
      emiAmount: '13500.00',
      nextDueDate: '2027-02-15',
    });

    // 6. Cross-user isolation: User B gets 404 on User A's loan and account
    await agentB.get(`/api/loans/${homeLoan.id}`).expect(404);
    await agentB.patch(`/api/loans/${homeLoan.id}`).send({ emiAmount: '999.00' }).expect(404);
    await agentB.delete(`/api/loans/${homeLoan.id}`).expect(404);

    // 7. DELETE /api/loans/:id removes loan_details only, leaving financial_account intact
    await agentA.delete(`/api/loans/${homeLoan.id}`).expect(204);
    await agentA.get(`/api/loans/${homeLoan.id}`).expect(404);

    const accountStillExistsRes = await agentA.get(`/api/accounts/${homeLoanAcc.id}`).expect(200);
    expect((accountStillExistsRes.body as { account: AccountDto }).account).toMatchObject({
      id: homeLoanAcc.id,
      name: 'Home Loan',
      type: 'loan',
      balance: '-300000.00',
    });
  });
});
