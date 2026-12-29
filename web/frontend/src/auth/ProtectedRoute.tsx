import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { Laddar } from './Laddar';

/**
 * Guards a route by requiring an authenticated user of the expected type.
 * Redirects to the matching login page otherwise.
 */
export function ProtectedRoute({
  type,
  children,
}: {
  type: 'citizen' | 'admin';
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return <Laddar />;
  }

  if (!user || user.type !== type) {
    // Prototypen: utan inloggning går man till startsidan, där man väljer person.
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
