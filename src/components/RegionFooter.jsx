import { Link } from 'react-router-dom'

// 區域頁面共用頁尾：網站地圖。不常用的頁面（例如會員名單）放這裡，不擠在頁首。
const GROUPS = [
  {
    title: '區域',
    links: [
      { to: '/region', label: '區域 Dashboard' },
      { to: '/region/input', label: '填寫數字' },
      { to: '/region/calendar', label: '區域行事曆' },
      { to: '/region/members', label: '區域會員名單' },
    ],
  },
  {
    title: '新天地 活動',
    links: [
      { to: '/wish/xintiandi-1223', label: '12/23 許願頁' },
      { to: '/wish/xintiandi-1223/wall', label: '12/23 願望牆' },
      { to: '/survey/xintiandi-1223', label: '12/23 問卷' },
      { to: '/survey/xintiandi-1223/results', label: '12/23 問卷統計' },
    ],
  },
]

export default function RegionFooter() {
  return (
    <footer className="mt-10 border-t border-gray-200 bg-white">
      <nav aria-label="網站地圖" className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:grid-cols-2">
        {GROUPS.map(g => (
          <div key={g.title}>
            <div className="mb-2 text-xs font-semibold tracking-wider text-gray-400">{g.title}</div>
            <ul className="space-y-1.5">
              {g.links.map(l => (
                <li key={l.to}>
                  <Link to={l.to} className="text-sm text-gray-600 hover:text-gray-900 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </footer>
  )
}
