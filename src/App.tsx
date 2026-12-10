import { Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense, type ReactNode } from 'react'
import { useAuth } from './auth/AuthProvider'
import { isStaff } from './lib/types'
import AppShell from './components/AppShell'

// Each page loads only when it's opened, so the first visit is quick.
const Desk = lazy(() => import('./pages/Desk'))
const Charges = lazy(() => import('./pages/Charges'))
const Inventory = lazy(() => import('./pages/Inventory'))
const LabInventory = lazy(() => import('./pages/Inventory').then((m) => ({ default: m.LabInventory })))
const Dashboard = lazy(() => import('./pages/admin/Dashboard'))
const People = lazy(() => import('./pages/admin/People'))
const ItemHistory = lazy(() => import('./pages/ItemHistory'))
const Audit = lazy(() => import('./pages/admin/Audit'))
const Duty = lazy(() => import('./pages/admin/Duty'))
const SignIn = lazy(() => import('./pages/SignIn'))
const Landing = lazy(() => import('./pages/Landing'))
const Profile = lazy(() => import('./pages/Profile'))
const SignUp = lazy(() => import('./pages/SignUp'))
const Classes = lazy(() => import('./pages/Classes'))
const ClassPage = lazy(() => import('./pages/ClassPage'))
const Requests = lazy(() => import('./pages/Requests'))
const History = lazy(() => import('./pages/History'))
const ImportExperiments = lazy(() => import('./pages/ImportExperiments'))
const ExperimentEditor = lazy(() => import('./pages/ExperimentEditor'))
const ExperimentPage = lazy(() => import('./pages/ExperimentPage'))
const RequestForm = lazy(() => import('./pages/RequestForm'))
const RequestDetail = lazy(() => import('./pages/RequestDetail'))
const Receipt = lazy(() => import('./pages/Receipt'))
const Prep = lazy(() => import('./pages/Prep'))

function PageLoading() {
  return <p className="p-8 text-center text-slate-400">Loading…</p>
}

// Admins start at the dashboard, NAS at the desk, everyone else at their classes.
function Home() {
  const { profile } = useAuth()
  if (!profile) return <p className="p-8 text-center text-slate-400">Loading…</p>
  const home = profile.role === 'admin' ? '/admin' : isStaff(profile.role) ? '/desk' : '/classes'
  return <Navigate to={home} replace />
}

// Signed out: the public home page. Signed in: the app.
function Root() {
  const { session, loading } = useAuth()
  if (loading) return <p className="p-8 text-center text-slate-400">Loading…</p>
  if (!session) return <Landing />
  return <AppShell />
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  if (loading) return <p className="p-8 text-center text-slate-400">Loading…</p>
  if (!session) return <Navigate to="/sign-in" replace />
  return children
}

export default function App() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/sign-up" element={<SignUp />} />
        <Route path="/" element={<Root />}>
          <Route index element={<Home />} />
        </Route>
        <Route
          path="/requests/:requestId/receipt"
          element={
            <RequireAuth>
              <Receipt />
            </RequireAuth>
          }
        />
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/profile" element={<Profile />} />
          <Route path="/desk" element={<Desk />} />
          <Route path="/prep" element={<Prep />} />
          <Route path="/charges" element={<Navigate to="/admin/reports" replace />} />
          <Route path="/admin" element={<Dashboard />} />
          <Route path="/admin/people" element={<People />} />
          <Route path="/admin/audit" element={<Audit />} />
          <Route path="/schedule" element={<Duty />} />
          <Route path="/admin/reports" element={<Charges />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/inventory/:lab" element={<LabInventory />} />
          <Route path="/inventory/item/:itemId" element={<ItemHistory />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="/classes/:id" element={<ClassPage />} />
          <Route path="/classes/:id/experiments/new" element={<ExperimentEditor />} />
          <Route path="/classes/:id/import" element={<ImportExperiments />} />
          <Route path="/classes/:id/experiments/:expId" element={<ExperimentPage />} />
          <Route path="/classes/:id/experiments/:expId/edit" element={<ExperimentEditor />} />
          <Route path="/classes/:id/experiments/:expId/request" element={<RequestForm />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/history" element={<History />} />
          <Route path="/requests/:requestId" element={<RequestDetail />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
