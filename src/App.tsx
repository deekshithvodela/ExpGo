import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider } from './hooks/useAuth';
import { RoleGuard } from './components/RoleGuard';
import { LandingPage } from './pages/public/LandingPage';
import { RoleLoginPage } from './pages/public/RoleLoginPage';

const DelegateExperiencePage = lazy(() =>
  import('./pages/public/DelegateExperiencePage').then((m) => ({ default: m.DelegateExperiencePage }))
);
const HospitalityPage = lazy(() =>
  import('./pages/hospitality/HospitalityPage').then((m) => ({ default: m.HospitalityPage }))
);
const CateringPage = lazy(() =>
  import('./pages/catering/CateringPage').then((m) => ({ default: m.CateringPage }))
);
const AttendancePage = lazy(() =>
  import('./pages/attendance/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const GamificationDeskPage = lazy(() =>
  import('./pages/gamification/GamificationDeskPage').then((m) => ({ default: m.GamificationDeskPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      className="plasma-workspace"
      style={{ paddingTop: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}
    >
      Loading KRITI module...
    </div>
  );
}

const RESERVED_PREFIXES = new Set([
  'hospitality',
  'food',
  'catering',
  'attendance',
  'gamification',
  'gamification-desk',
  'admin',
  'staff',
  'api',
  'rest',
  'auth',
  'functions',
]);

/**
 * Supports configurable custom `qr_path_prefix` links (`/<prefix>/<token>`)
 * while preventing reserved portal namespaces from resolving as delegate cards.
 */
function PrefixedDelegateRoute() {
  const { prefix = '', token = '' } = useParams();
  if (!token || RESERVED_PREFIXES.has(prefix.toLowerCase())) {
    return <Navigate to="/" replace />;
  }
  return <DelegateExperiencePage />;
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
            <Route path="/" element={<LandingPage />} />

            {/* Isolated Login Routes */}
            <Route path="/hospitality/login" element={<RoleLoginPage scope="hospitality" />} />
            <Route path="/food/login" element={<RoleLoginPage scope="food" />} />
            <Route path="/catering/login" element={<RoleLoginPage scope="food" />} />
            <Route path="/attendance/login" element={<RoleLoginPage scope="attendance" />} />
            <Route path="/gamification/login" element={<RoleLoginPage scope="gamification" />} />
            <Route path="/gamification-desk/login" element={<RoleLoginPage scope="gamification" />} />
            <Route path="/admin/login" element={<RoleLoginPage scope="admin" />} />
            <Route path="/staff/login" element={<Navigate to="/hospitality/login" replace />} />

            {/* Isolated Role Panels */}
            <Route
              path="/hospitality"
              element={
                <RoleGuard allowedRoles={['hospitality_staff', 'admin']} loginPath="/hospitality/login">
                  <HospitalityPage />
                </RoleGuard>
              }
            />
            <Route
              path="/food"
              element={
                <RoleGuard allowedRoles={['catering_staff', 'admin']} loginPath="/food/login">
                  <CateringPage />
                </RoleGuard>
              }
            />
            <Route
              path="/catering"
              element={
                <RoleGuard allowedRoles={['catering_staff', 'admin']} loginPath="/food/login">
                  <CateringPage />
                </RoleGuard>
              }
            />
            <Route
              path="/attendance"
              element={
                <RoleGuard allowedRoles={['attendance_staff', 'admin']} loginPath="/attendance/login">
                  <AttendancePage />
                </RoleGuard>
              }
            />
            <Route
              path="/gamification"
              element={
                <RoleGuard
                  allowedRoles={['gamification_staff', 'admin', 'hospitality_staff']}
                  loginPath="/gamification/login"
                >
                  <GamificationDeskPage />
                </RoleGuard>
              }
            />
            <Route
              path="/gamification-desk"
              element={
                <RoleGuard
                  allowedRoles={['gamification_staff', 'admin', 'hospitality_staff']}
                  loginPath="/gamification/login"
                >
                  <GamificationDeskPage />
                </RoleGuard>
              }
            />
            <Route
              path="/admin/*"
              element={
                <RoleGuard allowedRoles={['admin']} loginPath="/admin/login">
                  <AdminDashboardPage />
                </RoleGuard>
              }
            />

            {/* Flexible Public Delegate Experience Routes (/q/:token, /:prefix/:token, and /:token) — No Login */}
            <Route path="/q/:token" element={<DelegateExperiencePage />} />
            <Route path="/:prefix/:token" element={<PrefixedDelegateRoute />} />
            <Route path="/:token" element={<DelegateExperiencePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
