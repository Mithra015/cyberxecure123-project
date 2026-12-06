import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { AppShell } from './components/layout/AppShell'
import { useAuth } from './contexts/AuthContext'
import { LoginPage } from './pages/Login'
import { RegisterPage } from './pages/Register'
import { OverviewPage } from './pages/Overview'
import { LiveMonitoringPage } from './pages/LiveMonitoring'
import { TrafficAnalysisPage } from './pages/TrafficAnalysis'
import { ThreatDetectionPage } from './pages/ThreatDetection'
import { SecurityAlertsPage } from './pages/SecurityAlerts'
import { IpIntelligencePage } from './pages/IpIntelligence'
import { IncidentManagementPage } from './pages/IncidentManagement'
import { AnalyticsPage } from './pages/Analytics'
import { NetworkScannerPage } from './pages/NetworkScanner'
import { SettingsPage } from './pages/Settings'
import { NotFoundPage } from './pages/NotFound'

function BootScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-base">
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/[0.07] text-accent shadow-glow">
        <Shield className="h-7 w-7" />
        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full border border-base bg-success" />
      </div>
      <div className="text-center">
        <p className="font-display text-sm font-bold tracking-[0.16em] text-ink">
          CYBER<span className="text-accent">GUARD</span>
        </p>
        <p className="mt-1.5 text-[10px] uppercase tracking-[0.2em] text-muted">
          Validating secure session
        </p>
      </div>
      <div className="h-1 w-40 overflow-hidden rounded-full bg-line/60">
        <div className="h-full w-1/2 animate-shimmer rounded-full bg-accent" />
      </div>
    </div>
  )
}

function ProtectedRoute() {
  const { user, initializing } = useAuth()
  const location = useLocation()

  if (initializing) return <BootScreen />
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }
  return <Outlet />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="monitoring" element={<LiveMonitoringPage />} />
          <Route path="traffic" element={<TrafficAnalysisPage />} />
          <Route path="threats" element={<ThreatDetectionPage />} />
          <Route path="alerts" element={<SecurityAlertsPage />} />
          <Route path="ip-intelligence" element={<IpIntelligencePage />} />
          <Route path="incidents" element={<IncidentManagementPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="scanner" element={<NetworkScannerPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
