import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { UnderUtveckling } from '@/components/UnderUtveckling';
import { AuthProvider } from '@/auth/AuthContext';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { CitizenLoginPage } from '@/routes/citizen/LoginPage';
import { CitizenDashboardPage } from '@/routes/citizen/DashboardPage';
import { ErrandFormPage } from '@/routes/citizen/ErrandFormPage';
import { MyErrandsPage } from '@/routes/citizen/MyErrandsPage';
import { MyDecisionsPage } from '@/routes/citizen/MyDecisionsPage';
import { CitizenErrandDetailPage } from '@/routes/citizen/ErrandDetailPage';
import { AdminLoginPage } from '@/routes/admin/LoginPage';
import { AdminDashboardPage } from '@/routes/admin/DashboardPage';
import { AdminErrandsPage } from '@/routes/admin/ErrandsPage';
import { ErrandDetailPage } from '@/routes/admin/ErrandDetailPage';
import { NotFound } from '@/routes/NotFound';
import { StartPage } from '@/routes/StartPage';
import { TillstandFormPage } from '@/routes/citizen/TillstandFormPage';
import { NyAnsokanPage } from '@/routes/citizen/NyAnsokanPage';
import { AnlaggningarPage } from '@/routes/admin/anlaggning/AnlaggningarPage';
import { ArbetskoPage } from '@/routes/admin/ArbetskoPage';
import { BehorighetPage } from '@/routes/admin/BehorighetPage';
import { FaktureringPage } from '@/routes/admin/FaktureringPage';
import { StatistikPage } from '@/routes/admin/StatistikPage';
import { AnlaggningPage } from '@/routes/admin/anlaggning/AnlaggningPage';
import { OrganisationPage } from '@/routes/admin/anlaggning/OrganisationPage';
import { AdminTillstandPage, MinaTillstandPage } from '@/routes/TillstandPages';

// Startsidan på "/", Mina sidor på "/mina-sidor" och handläggarstödet på "/admin".
const router = createBrowserRouter([
  { path: '/', element: <StartPage /> },
  { path: '/mina-sidor', element: <CitizenLoginPage /> },
  {
    path: '/dashboard',
    element: (
      <ProtectedRoute type="citizen">
        <CitizenDashboardPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/errand/new',
    element: (
      <ProtectedRoute type="citizen">
        <ErrandFormPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/ny-ansokan',
    element: (
      <ProtectedRoute type="citizen">
        <NyAnsokanPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/tillstand/:slag/ny',
    element: (
      <ProtectedRoute type="citizen">
        <TillstandFormPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/errands',
    element: (
      <ProtectedRoute type="citizen">
        <MyErrandsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/errands/:id',
    element: (
      <ProtectedRoute type="citizen">
        <CitizenErrandDetailPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/decisions',
    element: (
      <ProtectedRoute type="citizen">
        <MyDecisionsPage />
      </ProtectedRoute>
    ),
  },
  { path: '/admin', element: <AdminLoginPage /> },
  {
    path: '/admin/dashboard',
    element: (
      <ProtectedRoute type="admin">
        <AdminDashboardPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/statistik',
    element: (
      <ProtectedRoute type="admin">
        <StatistikPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/fakturering',
    element: (
      <ProtectedRoute type="admin">
        <FaktureringPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/behorighet',
    element: (
      <ProtectedRoute type="admin">
        <BehorighetPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/arbetsko',
    element: (
      <ProtectedRoute type="admin">
        <ArbetskoPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/anlaggningar',
    element: (
      <ProtectedRoute type="admin">
        <AnlaggningarPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/anlaggningar/:id',
    element: (
      <ProtectedRoute type="admin">
        <AnlaggningPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/organisationer/:idnr',
    element: (
      <ProtectedRoute type="admin">
        <OrganisationPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/tillstand',
    element: (
      <ProtectedRoute type="admin">
        <AdminTillstandPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/tillstand',
    element: (
      <ProtectedRoute type="citizen">
        <MinaTillstandPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/errands',
    element: (
      <ProtectedRoute type="admin">
        <AdminErrandsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/admin/errands/:id',
    element: (
      <ProtectedRoute type="admin">
        <ErrandDetailPage />
      </ProtectedRoute>
    ),
  },
  { path: '*', element: <NotFound /> },
]);

export default function App() {
  return (
    <AuthProvider>
      <UnderUtveckling />
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
