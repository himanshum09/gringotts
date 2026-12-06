import { toSessionId, toUserId } from '@fin-folio/db';
import * as o11yNode from '@fin-folio/o11y/node';
import type { ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ClsService, ClsServiceManager } from 'nestjs-cls';
import { AuthService } from '../auth.service';
import type { AuthClsStore, AuthenticatedRequest, AuthenticatedUser } from '../auth.types';
import { CurrentUser } from '../decorators/current-user.decorator';
import { SessionAuthGuard } from '../guards/session-auth.guard';

const MOCK_USER: AuthenticatedUser = {
  id: toUserId('01950000-0000-7000-8000-000000000001'),
  email: 'alice@example.com',
  isActive: true,
  createdAt: new Date('2026-12-06T10:00:00.000Z'),
  updatedAt: new Date('2026-12-06T10:00:00.000Z'),
  sessionId: toSessionId('01950000-0000-7000-8000-000000000002'),
};

function createHttpContext(request: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function getParamDecoratorFactory() {
  class TestTarget {
    handler(@CurrentUser() _user: AuthenticatedUser) {
      return _user;
    }
  }
  const metadata = Reflect.getMetadata(ROUTE_ARGS_METADATA, TestTarget, 'handler') as Record<
    string,
    { factory: (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => unknown }
  >;
  const key = Object.keys(metadata)[0];
  if (!key || !metadata[key]) {
    throw new Error('CurrentUser decorator metadata missing');
  }
  return metadata[key].factory;
}

describe('SessionAuthGuard', () => {
  let authService: jest.Mocked<Pick<AuthService, 'getCookieName' | 'validateSession'>>;
  let cls: jest.Mocked<Pick<ClsService<AuthClsStore>, 'isActive' | 'set'>>;
  let guard: SessionAuthGuard;

  beforeEach(() => {
    authService = {
      getCookieName: jest.fn(() => 'fin_folio_sid'),
      validateSession: jest.fn(),
    };
    cls = {
      isActive: jest.fn(() => true),
      set: jest.fn(),
    };
    guard = new SessionAuthGuard(
      authService as unknown as AuthService,
      cls as unknown as ClsService<AuthClsStore>,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('throws UnauthorizedException when cookie is missing or invalid', async () => {
    authService.validateSession.mockResolvedValue(null);

    await expect(guard.canActivate(createHttpContext({ cookies: {} }))).rejects.toThrow(
      UnauthorizedException,
    );
    expect(authService.validateSession).toHaveBeenCalledWith(undefined);

    await expect(
      guard.canActivate(createHttpContext({ cookies: { fin_folio_sid: 'bad-token' } })),
    ).rejects.toThrow(UnauthorizedException);
    expect(authService.validateSession).toHaveBeenCalledWith('bad-token');
  });

  it('attaches user to request, CLS, and o11y context when session is valid', async () => {
    authService.validateSession.mockResolvedValue(MOCK_USER);
    const updateContextSpy = jest.spyOn(o11yNode, 'updateContext');
    const request: Partial<AuthenticatedRequest> = {
      cookies: { fin_folio_sid: 'valid.token' },
    };

    const allowed = await guard.canActivate(createHttpContext(request));

    expect(allowed).toBe(true);
    expect(request.user).toEqual(MOCK_USER);
    expect(cls.set).toHaveBeenCalledWith('user', MOCK_USER);
    expect(updateContextSpy).toHaveBeenCalledWith({
      userId: MOCK_USER.id,
      contextType: 'authenticated',
    });
  });

  it('skips CLS write when CLS context is inactive', async () => {
    cls.isActive.mockReturnValue(false);
    authService.validateSession.mockResolvedValue(MOCK_USER);
    const request: Partial<AuthenticatedRequest> = {
      cookies: { fin_folio_sid: 'valid.token' },
    };

    const allowed = await guard.canActivate(createHttpContext(request));

    expect(allowed).toBe(true);
    expect(request.user).toEqual(MOCK_USER);
    expect(cls.set).not.toHaveBeenCalled();
  });
});

describe('CurrentUser decorator', () => {
  const factory = getParamDecoratorFactory();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads user (or projected field) from active CLS context', () => {
    jest.spyOn(ClsServiceManager, 'getClsService').mockReturnValue({
      isActive: () => true,
      get: () => MOCK_USER,
    } as unknown as ClsService<AuthClsStore>);

    const ctx = createHttpContext({});
    expect(factory(undefined, ctx)).toEqual(MOCK_USER);
    expect(factory('id', ctx)).toBe(MOCK_USER.id);
  });

  it('falls back to request.user when CLS is inactive and throws if unauthenticated', () => {
    jest.spyOn(ClsServiceManager, 'getClsService').mockReturnValue({
      isActive: () => false,
      get: () => undefined,
    } as unknown as ClsService<AuthClsStore>);

    expect(factory(undefined, createHttpContext({ user: MOCK_USER }))).toEqual(MOCK_USER);
    expect(() => factory(undefined, createHttpContext({}))).toThrow(UnauthorizedException);
  });
});
