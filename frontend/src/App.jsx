import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LandingPage from './pages/LandingPage';
import AuthPage from './pages/AuthPage';
import MainDashboard from './pages/MainDashboard';
import StudentDeclarationPage from './pages/StudentDeclarationPage';
import MenuManagementPage from './pages/MenuManagementPage';
import ForecastingPage from './pages/ForecastingPage';
import KitchenDashboardPage from './pages/KitchenDashboardPage';
import InventoryIndentPage from './pages/InventoryIndentPage';
import WasteTrackingPage from './pages/WasteTrackingPage';
import AnalyticsPage from './pages/AnalyticsPage';
import FeedbackAnnouncementsPage from './pages/FeedbackAnnouncementsPage';
import UsersAuditPage from './pages/UsersAuditPage';

const SimulationCentrePage = lazy(() => import('./pages/SimulationCentrePage'));

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading MessWise AI...</div>;
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback = user.role === 'student' ? '/student' : user.role === 'kitchen' ? '/kitchen' : '/dashboard';
    return <Navigate to={fallback} replace />;
  }
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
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
                <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading 3D Simulation Centre...</div>}>
                  <SimulationCentrePage />
                </Suspense>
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
  );
}
