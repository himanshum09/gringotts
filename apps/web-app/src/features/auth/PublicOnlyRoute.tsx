import { Navigate, Outlet, useLocation } from 'react-router';
import type { AuthRedirectState } from './auth.types';
import { AuthLoadingScreen } from './AuthLoadingScreen';
import { useCurrentUser } from './useAuth';

export function PublicOnlyRoute() {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();

  if (isPending) {
    return <AuthLoadingScreen />;
  }

  if (user) {
    const redirectTo = (location.state as AuthRedirectState | null)?.from?.pathname ?? '/';
    return <Navigate to={redirectTo} replace />;
  }

  return <Outlet />;
}
