import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Loading, ToastProvider } from './components/ui';
import { homeFor } from './lib/format';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';

const MainDashboard = lazy(() => import('./pages/MainDashboard'));
const StudentDeclarationPage = lazy(() => import('./pages/StudentDeclarationPage'));
const MenuManagementPage = lazy(() => import('./pages/MenuManagementPage'));
const ForecastingPage = lazy(() => import('./pages/ForecastingPage'));
const KitchenDashboardPage = lazy(() => import('./pages/KitchenDashboardPage'));
const InventoryIndentPage = lazy(() => import('./pages/InventoryIndentPage'));
const WasteTrackingPage = lazy(() => import('./pages/WasteTrackingPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const FeedbackAnnouncementsPage = lazy(() => import('./pages/FeedbackAnnouncementsPage'));
const UsersAuditPage = lazy(() => import('./pages/UsersAuditPage'));
const SimulationCentrePage = lazy(() => import('./pages/SimulationCentrePage'));

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="mx-auto max-w-4xl p-6 pt-16"><Loading /></div>;
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={homeFor(user.role)} replace />;
  }
  return (
    <Layout>
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <MainDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={['student', 'manager']}>
                <StudentDeclarationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/menus"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <MenuManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/forecasting"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <ForecastingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kitchen"
            element={
              <ProtectedRoute allowedRoles={['kitchen', 'manager']}>
                <KitchenDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProtectedRoute allowedRoles={['manager', 'kitchen']}>
                <InventoryIndentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/waste"
            element={
              <ProtectedRoute allowedRoles={['manager', 'kitchen']}>
                <WasteTrackingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <AnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/simulation"
            element={
              <ProtectedRoute allowedRoles={['manager', 'kitchen']}>
                <SimulationCentrePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/feedback"
            element={
              <ProtectedRoute allowedRoles={['student', 'manager', 'kitchen']}>
                <FeedbackAnnouncementsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <UsersAuditPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </ToastProvider>
  );
}
