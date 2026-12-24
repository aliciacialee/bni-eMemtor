import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom'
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
import { WishSubmit, WishWall } from './pages/Wish'
import { MemberFollowupIndex, MemberFollowupPage } from './pages/MemberFollowup'
import { wishBoard as wish1223 } from './wishes/xintiandi1223'
import RegionStats from './pages/RegionStats'
import RegionDashboard from './pages/RegionDashboard'
import RegionMembers from './pages/RegionMembers'
import RegionCalendar from './pages/RegionCalendar'

// 選單分組。之後加新頁面：放進合適的組別即可。
// roles：將來做會員登入時，用來控制誰看得到（admin＝幹部，member＝一般會員）。
const NAV_GROUPS = [
  {
    title: '會員',
    items: [
      { to: '/', label: '會員管理', roles: ['admin'] },
      { to: '/onboarding', label: '新會員入會', roles: ['admin'] },
      { to: '/renewal', label: '續約提醒', roles: ['admin'] },
    ],
  },
  {
    title: '例會',
    items: [
      { to: '/schedule', label: '排程管理', roles: ['admin'] },
      { to: '/history', label: '專講歷程', roles: ['admin'] },
      { to: '/one-on-one', label: '一對一統計', roles: ['admin'] },
    ],
  },
  {
    title: '數據',
    items: [
      { to: '/dashboard', label: 'Dashboard', roles: ['admin'] },
      { to: '/chains', label: '產業鏈名單', roles: ['admin'] },
    ],
  },
  {
    title: '區域',
    items: [
      { to: '/calendar', label: '區域行事曆', roles: ['admin', 'member'] },
    ],
  },
]

// 目前還沒有登入功能，先當作幹部（看得到全部）
const CURRENT_ROLE = 'admin'

function SideNav({ onNavigate }) {
  return (
    <nav className="flex flex-col gap-5 py-4">
      {NAV_GROUPS.map(group => {
        const items = group.items.filter(i => i.roles.includes(CURRENT_ROLE))
        if (!items.length) return null
        return (
          <div key={group.title}>
            <div className="px-4 mb-1 text-xs font-semibold tracking-wider text-gray-400">{group.title}</div>
            <ul className="flex flex-col gap-0.5 px-2">
              {items.map(({ to, label }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
                        isActive ? 'bg-red-50 text-red-700 font-semibold' : 'text-gray-700 hover:bg-gray-100'
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function Layout({ children }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const current = NAV_GROUPS.flatMap(g => g.items).find(i =>
    i.to === '/' ? location.pathname === '/' : location.pathname.startsWith(i.to),
  )

  useEffect(() => {
    if (!open) return
    const onKey = e => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 手機：上方紅色列＋選單按鈕 */}
      <header className="md:hidden sticky top-0 z-30 bg-red-700 text-white shadow flex items-center gap-3 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="p-1.5 rounded hover:bg-red-600"
          aria-label="開啟選單"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <span className="font-bold tracking-wide whitespace-nowrap">BNI 新太洋</span>
        {current && <span className="text-sm text-red-100 truncate">・{current.label}</span>}
      </header>

      {/* 手機：抽屜選單 */}
      {open && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl overflow-y-auto">
            <div className="flex items-center justify-between bg-red-700 text-white px-4 py-3">
              <span className="font-bold tracking-wide">BNI 新太洋</span>
              <button type="button" onClick={() => setOpen(false)} className="p-1 rounded hover:bg-red-600" aria-label="關閉選單">
                ✕
              </button>
            </div>
            <SideNav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      {/* 電腦：左側固定選單 */}
      <aside className="hidden md:flex md:flex-col fixed inset-y-0 left-0 w-56 bg-white border-r border-gray-200 overflow-y-auto">
        <div className="bg-red-700 text-white px-4 py-4 font-bold text-lg tracking-wide whitespace-nowrap">BNI 新太洋</div>
        <SideNav />
      </aside>

      <main className="md:pl-56">
        <div className="max-w-6xl mx-auto px-4 py-6">{children}</div>
      </main>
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
        <Route path="/wish/xintiandi-1223" element={<WishSubmit board={wish1223} />} />
        <Route path="/wish/xintiandi-1223/wall" element={<WishWall board={wish1223} />} />
        <Route path="/xintiandi/members" element={<MemberFollowupIndex />} />
        <Route path="/xintiandi/members/:name" element={<MemberFollowupPage />} />
        {/* 區域統計（A、B、C 區共用），也不帶新太洋的導覽列：總部看 Dashboard，各分會到 input 填數字 */}
        <Route path="/region" element={<RegionDashboard />} />
        <Route path="/region/input" element={<RegionStats />} />
        <Route path="/region/members" element={<RegionMembers />} />
        <Route path="/region/calendar" element={<RegionCalendar />} />
        <Route path="/share/calendar" element={<RegionCalendar shared />} />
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
