import { Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './auth/AuthProvider'
import { isStaff } from './lib/types'
import Desk from './pages/Desk'
import Charges from './pages/Charges'
import Inventory, { LabInventory } from './pages/Inventory'
import Dashboard from './pages/admin/Dashboard'
import People from './pages/admin/People'
import ItemHistory from './pages/ItemHistory'
import Audit from './pages/admin/Audit'
import Duty from './pages/admin/Duty'
import AppShell from './components/AppShell'
import SignIn from './pages/SignIn'
import Landing from './pages/Landing'
import Profile from './pages/Profile'
import SignUp from './pages/SignUp'
import Classes from './pages/Classes'
import ClassPage from './pages/ClassPage'
import Requests from './pages/Requests'
import ImportExperiments from './pages/ImportExperiments'
import ExperimentEditor from './pages/ExperimentEditor'
import ExperimentPage from './pages/ExperimentPage'
import RequestForm from './pages/RequestForm'
import RequestDetail from './pages/RequestDetail'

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
    <Routes>
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/sign-up" element={<SignUp />} />
      <Route path="/" element={<Root />}>
        <Route index element={<Home />} />
      </Route>
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/profile" element={<Profile />} />
        <Route path="/desk" element={<Desk />} />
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
        <Route path="/requests/:requestId" element={<RequestDetail />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
