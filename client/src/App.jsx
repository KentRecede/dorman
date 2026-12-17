import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext.jsx';
import { missingConfig } from './firebase.js';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import MonthlyPayments from './pages/MonthlyPayments.jsx';
import Tenants from './pages/Tenants.jsx';
import TenantDetail from './pages/TenantDetail.jsx';
import Rooms from './pages/Rooms.jsx';

// The reports page pulls in the charting library, so load it only when opened.
const Reports = lazy(() => import('./pages/Reports.jsx'));

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Loading full />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function ConfigHelp() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>Firebase isn't set up yet</h1>
        <p>
          Create <code>client/.env</code> (copy <code>client/.env.example</code>) and fill in these values, then restart
          <code> npm run dev</code>:
        </p>
        <ul>
          {missingConfig.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
        <p className="muted">README step 5 shows where to find them in the Firebase console.</p>
      </div>
    </div>
  );
}

export default function App() {
  if (missingConfig.length) return <ConfigHelp />;
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="payments" element={<MonthlyPayments />} />
              <Route path="tenants" element={<Tenants />} />
              <Route path="tenants/:id" element={<TenantDetail />} />
              <Route path="rooms" element={<Rooms />} />
              <Route
                path="reports"
                element={
                  <Suspense fallback={<Loading />}>
                    <Reports />
                  </Suspense>
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
