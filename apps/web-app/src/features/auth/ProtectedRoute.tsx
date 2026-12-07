import { Navigate, Outlet, useLocation } from 'react-router';
import { AuthLoadingScreen } from './AuthLoadingScreen';
import { useCurrentUser } from './useAuth';

export function ProtectedRoute() {
  const { data: user, isPending } = useCurrentUser();
  const location = useLocation();

  if (isPending) {
    return <AuthLoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
