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

interface CategoryDto {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  parentCategoryId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CategoryTreeNodeDto extends CategoryDto {
  children: CategoryTreeNodeDto[];
}

function findNodeInTree(nodes: CategoryTreeNodeDto[], id: string): CategoryTreeNodeDto | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNodeInTree(node.children, id);
    if (found) return found;
  }
  return undefined;
}

describe('CategoriesController (e2e)', () => {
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

  it('rejects unauthenticated requests with 401 on all category endpoints', async () => {
    const server = app.getHttpServer();
    const fakeId = '01950000-0000-7000-8000-000000000999';

    await request(server).get('/api/categories').expect(401);
    await request(server).get(`/api/categories/${fakeId}`).expect(401);
    await request(server).post('/api/categories').send({ name: 'Test' }).expect(401);
    await request(server).patch(`/api/categories/${fakeId}`).send({ name: 'Renamed' }).expect(401);
    await request(server).delete(`/api/categories/${fakeId}`).expect(401);
  });

  it('supports system & user categories, tree/flat views, cycle checks, system 403 protection, isolation, and SET NULL delete', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({ email: `categories.a.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regA.body as { id: string }).id);

    const regB = await agentB
      .post('/api/auth/register')
      .send({ email: `categories.b.${runId}@example.com`, password })
      .expect(201);
    createdUserIds.push((regB.body as { id: string }).id);

    // 1. List seeded system categories in tree & flat views
    const treeRes = await agentA.get('/api/categories').expect(200);
    const treeBody = treeRes.body as { view: string; categories: CategoryTreeNodeDto[] };
    expect(treeBody.view).toBe('tree');
    expect(treeBody.categories.length).toBeGreaterThan(0);

    const flatRes = await agentA.get('/api/categories?view=flat&scope=system').expect(200);
    const flatBody = flatRes.body as { view: string; categories: CategoryDto[] };
    expect(flatBody.view).toBe('flat');
    expect(flatBody.categories.length).toBeGreaterThan(0);
    expect(flatBody.categories.every(c => c.isSystem)).toBe(true);

    const systemCategory = flatBody.categories[0]!;

    // 2. System categories cannot be modified or deleted -> 403
    await agentA
      .patch(`/api/categories/${systemCategory.id}`)
      .send({ name: 'Tampered System Category' })
      .expect(403);
    await agentA.delete(`/api/categories/${systemCategory.id}`).expect(403);

    // 3. Create a user root category & a user subcategory under a system parent
    const rootRes = await agentA
      .post('/api/categories')
      .send({
        name: `  Side Hustle ${runId}  `,
        icon: '💼',
        color: '#2ecc71',
      })
      .expect(201);
    const userRoot = (rootRes.body as { category: CategoryDto }).category;
    expect(userRoot.name).toBe(`Side Hustle ${runId}`);
    expect(userRoot.color).toBe('#2ECC71');
    expect(userRoot.isSystem).toBe(false);
    expect(userRoot.parentCategoryId).toBeNull();

    const subUnderSystemRes = await agentA
      .post('/api/categories')
      .send({
        name: `Specialty Coffee ${runId}`,
        icon: '☕',
        color: '#6f4e37',
        parentCategoryId: systemCategory.id,
      })
      .expect(201);
    const subUnderSystem = (subUnderSystemRes.body as { category: CategoryDto }).category;
    expect(subUnderSystem.parentCategoryId).toBe(systemCategory.id);
    expect(subUnderSystem.color).toBe('#6F4E37');

    // Verify tree nests user subcategory under system parent
    const updatedTreeRes = await agentA.get('/api/categories?view=tree').expect(200);
    const updatedTree = (updatedTreeRes.body as { view: string; categories: CategoryTreeNodeDto[] })
      .categories;
    const systemNode = findNodeInTree(updatedTree, systemCategory.id);
    expect(systemNode?.children.some(child => child.id === subUnderSystem.id)).toBe(true);

    // Verify scope=user promotes subcategory whose parent is a system category
    const userOnlyTreeRes = await agentA.get('/api/categories?view=tree&scope=user').expect(200);
    const userOnlyTree = (
      userOnlyTreeRes.body as { view: string; categories: CategoryTreeNodeDto[] }
    ).categories;
    expect(userOnlyTree.some(c => c.id === subUnderSystem.id)).toBe(true);

    // 4. Duplicate name -> 409
    await agentA
      .post('/api/categories')
      .send({ name: `Side Hustle ${runId}` })
      .expect(409);

    // 5. Update user category
    const patchedRes = await agentA
      .patch(`/api/categories/${userRoot.id}`)
      .send({
        name: `Freelancing ${runId}`,
        color: '#3498db',
      })
      .expect(200);
    const patchedRoot = (patchedRes.body as { category: CategoryDto }).category;
    expect(patchedRoot.name).toBe(`Freelancing ${runId}`);
    expect(patchedRoot.color).toBe('#3498DB');

    // 6. Circular hierarchy -> 400 (self-parent and multi-hop cycle)
    await agentA
      .patch(`/api/categories/${userRoot.id}`)
      .send({ parentCategoryId: userRoot.id })
      .expect(400);

    const childRes = await agentA
      .post('/api/categories')
      .send({
        name: `Consulting ${runId}`,
        parentCategoryId: userRoot.id,
      })
      .expect(201);
    const userChild = (childRes.body as { category: CategoryDto }).category;

    const grandChildRes = await agentA
      .post('/api/categories')
      .send({
        name: `Architecture Audits ${runId}`,
        parentCategoryId: userChild.id,
      })
      .expect(201);
    const userGrandChild = (grandChildRes.body as { category: CategoryDto }).category;

    await agentA
      .patch(`/api/categories/${userRoot.id}`)
      .send({ parentCategoryId: userGrandChild.id })
      .expect(400);

    // 7. Cross-user isolation -> 404 on read/update/delete, 400 if used as parent
    await agentB.get(`/api/categories/${userRoot.id}`).expect(404);
    await agentB.patch(`/api/categories/${userRoot.id}`).send({ name: 'Hijacked' }).expect(404);
    await agentB.delete(`/api/categories/${userRoot.id}`).expect(404);
    await agentB
      .post('/api/categories')
      .send({ name: `Sneaky ${runId}`, parentCategoryId: userRoot.id })
      .expect(400);

    // User B can still read system categories
    const sysForB = await agentB.get(`/api/categories/${systemCategory.id}`).expect(200);
    expect((sysForB.body as { category: CategoryDto }).category.id).toBe(systemCategory.id);

    // 8. Delete user parent category (204) -> child's parentCategoryId becomes null (ON DELETE SET NULL)
    await agentA.delete(`/api/categories/${userRoot.id}`).expect(204);
    await agentA.get(`/api/categories/${userRoot.id}`).expect(404);

    const orphanedChildRes = await agentA.get(`/api/categories/${userChild.id}`).expect(200);
    expect(
      (orphanedChildRes.body as { category: CategoryDto }).category.parentCategoryId,
    ).toBeNull();
  });
});
