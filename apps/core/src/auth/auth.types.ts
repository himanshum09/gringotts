import type { SessionId, UserId } from '@fin-folio/db';
import type { Request } from 'express';
import type { ClsStore, Terminal } from 'nestjs-cls';

export interface AuthUserDto {
  id: UserId;
  email: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthenticatedUser extends AuthUserDto {
  sessionId: SessionId;
}

export interface AuthClsStore extends ClsStore {
  user?: Terminal<AuthenticatedUser>;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export interface SessionClientMeta {
  userAgent: string | null;
  ipAddress: string | null;
}

export interface AuthResult {
  user: AuthUserDto;
  sessionToken: string;
}
