import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  AdminLayout,
  CitizenLayout,
  OfficerLayout,
  ProtectedRoute,
  PublicLayout,
  WorkerLayout,
} from '@/components/layout/Layouts';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Skeleton } from '@/components/ui/primitives';

// Route-based lazy loading for fast initial load
const LandingPage = lazy(() => import('@/pages/public/LandingPage').then((m) => ({ default: m.LandingPage })));
const ExploreMapPage = lazy(() => import('@/pages/public/ExploreMapPage').then((m) => ({ default: m.ExploreMapPage })));
const TransparencyPage = lazy(() => import('@/pages/public/TransparencyPage').then((m) => ({ default: m.TransparencyPage })));
const TrackComplaintPage = lazy(() => import('@/pages/public/TrackComplaintPage').then((m) => ({ default: m.TrackComplaintPage })));
const LoginPage = lazy(() => import('@/pages/public/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/public/AuthPages').then((m) => ({ default: m.RegisterPage })));

const CitizenDashboardPage = lazy(() => import('@/pages/citizen/CitizenDashboardPage').then((m) => ({ default: m.CitizenDashboardPage })));
const ReportIssuePage = lazy(() => import('@/pages/citizen/ReportIssuePage').then((m) => ({ default: m.ReportIssuePage })));
const CitizenComplaintsListPage = lazy(() => import('@/pages/citizen/CitizenComplaintsPages').then((m) => ({ default: m.CitizenComplaintsListPage })));
const CitizenComplaintDetailPage = lazy(() => import('@/pages/citizen/CitizenComplaintsPages').then((m) => ({ default: m.CitizenComplaintDetailPage })));
const CitizenMapPage = lazy(() => import('@/pages/citizen/CitizenComplaintsPages').then((m) => ({ default: m.CitizenMapPage })));
const CitizenNotificationsPage = lazy(() => import('@/pages/citizen/CitizenComplaintsPages').then((m) => ({ default: m.CitizenNotificationsPage })));
const CitizenProfilePage = lazy(() => import('@/pages/citizen/CitizenComplaintsPages').then((m) => ({ default: m.CitizenProfilePage })));

const OfficerDashboardPage = lazy(() => import('@/pages/officer/OfficerDashboardPage').then((m) => ({ default: m.OfficerDashboardPage })));
const CommandCenterPage = lazy(() => import('@/pages/officer/CommandCenterPage').then((m) => ({ default: m.CommandCenterPage })));
const OfficerComplaintsPage = lazy(() => import('@/pages/officer/OfficerComplaintsPage').then((m) => ({ default: m.OfficerComplaintsPage })));
const OfficerComplaintDetailPage = lazy(() => import('@/pages/officer/OfficerComplaintDetailPage').then((m) => ({ default: m.OfficerComplaintDetailPage })));
const OfficerAssignmentsPage = lazy(() => import('@/pages/officer/OfficerAssignmentsAndReportsPages').then((m) => ({ default: m.OfficerAssignmentsPage })));
const OfficerReportsPage = lazy(() => import('@/pages/officer/OfficerAssignmentsAndReportsPages').then((m) => ({ default: m.OfficerReportsPage })));
const VerificationPage = lazy(() => import('@/pages/officer/VerificationPage').then((m) => ({ default: m.VerificationPage })));
const MonsoonModePage = lazy(() => import('@/pages/officer/MonsoonModePage').then((m) => ({ default: m.MonsoonModePage })));
const PredictionsPage = lazy(() => import('@/pages/officer/PredictionsPage').then((m) => ({ default: m.PredictionsPage })));
const HotspotsPage = lazy(() => import('@/pages/officer/HotspotsPage').then((m) => ({ default: m.HotspotsPage })));
const CopilotPage = lazy(() => import('@/pages/officer/CopilotPage').then((m) => ({ default: m.CopilotPage })));

const WorkerDashboardPage = lazy(() => import('@/pages/worker/WorkerPages').then((m) => ({ default: m.WorkerDashboardPage })));
const WorkerTasksPage = lazy(() => import('@/pages/worker/WorkerPages').then((m) => ({ default: m.WorkerTasksPage })));
const WorkerTaskDetailPage = lazy(() => import('@/pages/worker/WorkerPages').then((m) => ({ default: m.WorkerTaskDetailPage })));
const WorkerHistoryPage = lazy(() => import('@/pages/worker/WorkerPages').then((m) => ({ default: m.WorkerHistoryPage })));

const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminDashboardPage })));
const AdminWardsPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminWardsPage })));
const AdminDepartmentsPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminDepartmentsPage })));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminUsersPage })));
const AdminAnalyticsPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminAnalyticsPage })));
const AdminAuditLogsPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminAuditLogsPage })));
const AdminSettingsPage = lazy(() => import('@/pages/admin/AdminPages').then((m) => ({ default: m.AdminSettingsPage })));

function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <CommandPalette />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Public Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/explore" element={<ExploreMapPage />} />
            <Route path="/transparency" element={<TransparencyPage />} />
            <Route path="/track" element={<TrackComplaintPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* Citizen Portal */}
          <Route element={<ProtectedRoute roles={['citizen', 'admin']} />}>
            <Route path="/citizen" element={<CitizenLayout />}>
              <Route index element={<Navigate to="/citizen/dashboard" replace />} />
              <Route path="dashboard" element={<CitizenDashboardPage />} />
              <Route path="report" element={<ReportIssuePage />} />
              <Route path="complaints" element={<CitizenComplaintsListPage />} />
              <Route path="complaints/:id" element={<CitizenComplaintDetailPage />} />
              <Route path="map" element={<CitizenMapPage />} />
              <Route path="notifications" element={<CitizenNotificationsPage />} />
              <Route path="profile" element={<CitizenProfilePage />} />
            </Route>
          </Route>

          {/* Officer Portal */}
          <Route element={<ProtectedRoute roles={['officer', 'admin']} />}>
            <Route path="/officer" element={<OfficerLayout />}>
              <Route index element={<Navigate to="/officer/command-center" replace />} />
              <Route path="dashboard" element={<OfficerDashboardPage />} />
              <Route path="command-center" element={<CommandCenterPage />} />
              <Route path="complaints" element={<OfficerComplaintsPage />} />
              <Route path="complaints/:id" element={<OfficerComplaintDetailPage />} />
              <Route path="assignments" element={<OfficerAssignmentsPage />} />
              <Route path="hotspots" element={<HotspotsPage />} />
              <Route path="predictions" element={<PredictionsPage />} />
              <Route path="monsoon" element={<MonsoonModePage />} />
              <Route path="verification" element={<VerificationPage />} />
              <Route path="copilot" element={<CopilotPage />} />
              <Route path="reports" element={<OfficerReportsPage />} />
            </Route>
          </Route>

          {/* Field Worker Portal */}
          <Route element={<ProtectedRoute roles={['worker', 'admin']} />}>
            <Route path="/worker" element={<WorkerLayout />}>
              <Route index element={<Navigate to="/worker/dashboard" replace />} />
              <Route path="dashboard" element={<WorkerDashboardPage />} />
              <Route path="tasks" element={<WorkerTasksPage />} />
              <Route path="tasks/:id" element={<WorkerTaskDetailPage />} />
              <Route path="history" element={<WorkerHistoryPage />} />
            </Route>
          </Route>

          {/* Admin Portal */}
          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="wards" element={<AdminWardsPage />} />
              <Route path="departments" element={<AdminDepartmentsPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
              <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;
