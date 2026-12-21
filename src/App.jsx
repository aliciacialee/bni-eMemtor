import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import Members from './pages/Members'
import RenewalAlert from './pages/RenewalAlert'
import PresentationHistory from './pages/PresentationHistory'
import Schedule from './pages/Schedule'
import Dashboard from './pages/Dashboard'
import ChainList from './pages/ChainList'
import OneOnOne from './pages/OneOnOne'
import Onboarding from './pages/Onboarding'
import Survey from './pages/Survey'
import SurveyResults from './pages/SurveyResults'
import { survey as survey1216 } from './surveys/xintiandi1216'
import { survey as survey1223 } from './surveys/xintiandi1223'
import RegionStats from './pages/RegionStats'
import RegionDashboard from './pages/RegionDashboard'
import RegionMembers from './pages/RegionMembers'
import RegionCalendar from './pages/RegionCalendar'

const NAV = [
  { to: '/', label: '會員管理' },
  { to: '/onboarding', label: '新會員入會' },
  { to: '/renewal', label: '續約提醒' },
  { to: '/history', label: '專講歷程' },
  { to: '/schedule', label: '排程管理' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/chains', label: '產業鏈名單' },
  { to: '/one-on-one', label: '一對一統計' },
  { to: '/calendar', label: '區域行事曆' },
]

function Layout({ children }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-red-700 text-white shadow">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-6">
          <span className="shrink-0 whitespace-nowrap font-bold text-lg tracking-wide">BNI 新太洋</span>
          <nav className="flex flex-wrap gap-1">
            {NAV.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                    isActive ? 'bg-white text-red-700' : 'text-red-100 hover:bg-red-600'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">{children}</main>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* 問卷頁面獨立顯示，不帶管理工具的導覽列 */}
        <Route path="/survey/xintiandi-1216" element={<Survey survey={survey1216} />} />
        <Route path="/survey/xintiandi-1216/results" element={<SurveyResults survey={survey1216} />} />
        <Route path="/survey/xintiandi-1223" element={<Survey survey={survey1223} />} />
        <Route path="/survey/xintiandi-1223/results" element={<SurveyResults survey={survey1223} />} />
        {/* 區域統計（A、B、C 區共用），也不帶新太洋的導覽列：總部看 Dashboard，各分會到 input 填數字 */}
        <Route path="/region" element={<RegionDashboard />} />
        <Route path="/region/input" element={<RegionStats />} />
        <Route path="/region/members" element={<RegionMembers />} />
        <Route path="/region/calendar" element={<RegionCalendar />} />
        <Route
          path="*"
          element={
            <Layout>
              <Routes>
                <Route path="/" element={<Members />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/renewal" element={<RenewalAlert />} />
                <Route path="/history" element={<PresentationHistory />} />
                <Route path="/schedule" element={<Schedule />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/chains" element={<ChainList />} />
                <Route path="/one-on-one" element={<OneOnOne />} />
                <Route path="/calendar" element={<RegionCalendar embedded />} />
              </Routes>
            </Layout>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
