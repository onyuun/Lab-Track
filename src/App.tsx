import { Navigate, Route, Routes } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from './auth/AuthProvider'
import AppShell from './components/AppShell'
import SignIn from './pages/SignIn'
import SignUp from './pages/SignUp'
import ResetPassword from './pages/ResetPassword'
import Classes from './pages/Classes'
import ClassPage from './pages/ClassPage'
import Requests from './pages/Requests'
import ExperimentEditor from './pages/ExperimentEditor'
import ExperimentPage from './pages/ExperimentPage'
import RequestForm from './pages/RequestForm'
import RequestDetail from './pages/RequestDetail'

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
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/classes" element={<Classes />} />
        <Route path="/classes/:id" element={<ClassPage />} />
        <Route path="/classes/:id/experiments/new" element={<ExperimentEditor />} />
        <Route path="/classes/:id/experiments/:expId" element={<ExperimentPage />} />
        <Route path="/classes/:id/experiments/:expId/edit" element={<ExperimentEditor />} />
        <Route path="/classes/:id/experiments/:expId/request" element={<RequestForm />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/requests/:requestId" element={<RequestDetail />} />
      </Route>
      <Route path="*" element={<Navigate to="/classes" replace />} />
    </Routes>
  )
}
