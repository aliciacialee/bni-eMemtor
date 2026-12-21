import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { today, addDays, daysBetween } from '../lib/region'

// 區域行事曆（/region/calendar）
// 資料來自「2026-2027 AVCA區域 行事曆」2027 分頁，存在 region_events

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const CATS = [
  { key: '培訓', color: 'bg-sky-100 text-sky-700' },
  { key: '會議', color: 'bg-slate-200 text-slate-700' },
  { key: '工作坊', color: 'bg-violet-100 text-violet-700' },
  { key: '大型活動', color: 'bg-rose-100 text-rose-700' },
]
const catColor = k => CATS.find(c => c.key === k)?.color || 'bg-gray-100 text-gray-600'

function md(d) {
  const [, m, day] = d.split('-')
  return `${parseInt(m)}/${parseInt(day)}`
}
function wd(d) {
  return WEEK[new Date(d + 'T00:00:00').getDay()]
}
function monthLabel(d) {
  const [y, m] = d.split('-')
  return `${y} 年 ${parseInt(m)} 月`
}

export default function RegionCalendar() {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [cat, setCat] = useState('all')
  const [showPast, setShowPast] = useState(false)
  const [q, setQ] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data, error } = await supabase.from('region_events').select('*').order('start_date').order('time_text')
      if (error) setError(error.message)
      setEvents(data || [])
      setLoading(false)
    })()
  }, [])

  const now = today()
  const weekEnd = addDays(now, 7)

  const shown = useMemo(
    () =>
      events
        .filter(e => showPast || e.end_date >= now)
        .filter(e => cat === 'all' || e.category === cat)
        .filter(e => !q.trim() || e.title.toLowerCase().includes(q.trim().toLowerCase())),
    [events, showPast, cat, q, now],
  )

  const months = useMemo(() => {
    const m = []
    shown.forEach(e => {
      const key = e.start_date.slice(0, 7)
      if (!m.length || m[m.length - 1].key !== key) m.push({ key, label: monthLabel(e.start_date), items: [] })
      m[m.length - 1].items.push(e)
    })
    return m
  }, [shown])

  const next = events.find(e => e.end_date >= now)
  const thisWeek = events.filter(e => e.end_date >= now && e.start_date < weekEnd).length

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide">區域行事曆</div>
            <div className="text-xs text-slate-300">2027 AVCA 區｜若有微調以即時公告為主</div>
          </div>
          <Link to="/region" className="ml-auto shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/20">
            ← Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-4 px-4 py-5">
        {loading && <p className="py-10 text-center text-gray-500">載入中…</p>}
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">讀取失敗：{error}</div>}

        {!loading && (
          <>
            {/* 摘要 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-sm text-gray-500">下一場活動</div>
                {next ? (
                  <>
                    <div className="mt-1 text-lg font-bold text-gray-800">{next.title}</div>
                    <div className="text-sm text-gray-600">
                      {md(next.start_date)}（{wd(next.start_date)}）{next.time_text ? `・${next.time_text.split('、')[0]}` : ''}
                    </div>
                    <div className="text-xs text-gray-400">{daysBetween(now, next.start_date) <= 0 ? '進行中' : `${daysBetween(now, next.start_date)} 天後`}</div>
                  </>
                ) : (
                  <div className="mt-1 text-gray-400">沒有排定的活動</div>
                )}
              </div>
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-sm text-gray-500">未來 7 天</div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-slate-800">{thisWeek}</div>
                <div className="text-xs text-gray-400">場活動</div>
              </div>
            </div>

            {/* 篩選 */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[{ key: 'all', color: '' }, ...CATS].map(c => (
                  <button
                    key={c.key}
                    onClick={() => setCat(c.key)}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium ${cat === c.key ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}
                  >
                    {c.key === 'all' ? '全部' : c.key}
                  </button>
                ))}
              </div>
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="搜尋活動"
                className="w-32 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
              />
              <label className="ml-auto flex items-center gap-1.5 text-sm text-gray-600">
                <input type="checkbox" checked={showPast} onChange={e => setShowPast(e.target.checked)} />
                顯示已結束
              </label>
            </div>

            {/* 月份列表 */}
            {months.length === 0 && <p className="py-10 text-center text-gray-500">沒有符合的活動</p>}
            {months.map(m => (
              <section key={m.key} className="overflow-hidden rounded-xl bg-white shadow-sm">
                <h2 className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-sm font-bold text-gray-700">
                  {m.label}
                  <span className="ml-2 font-normal text-gray-400">{m.items.length} 場</span>
                </h2>
                <ul>
                  {m.items.map(e => {
                    const past = e.end_date < now
                    const ongoing = e.start_date <= now && e.end_date >= now
                    const soon = !past && e.start_date < weekEnd
                    const multi = e.end_date !== e.start_date
                    return (
                      <li
                        key={e.id}
                        className={`flex gap-3 border-t border-gray-100 px-4 py-3 first:border-t-0 ${soon ? 'bg-amber-50' : ''} ${past ? 'opacity-50' : ''}`}
                      >
                        <div className="w-16 shrink-0 text-center">
                          <div className="text-lg font-bold leading-tight tabular-nums text-gray-800">{md(e.start_date)}</div>
                          <div className="text-xs text-gray-500">
                            週{wd(e.start_date)}
                            {multi && `–${wd(e.end_date)}`}
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-gray-800">{e.title}</span>
                            <span className={`rounded-full px-2 py-0.5 text-xs ${catColor(e.category)}`}>{e.category}</span>
                            {multi && <span className="text-xs text-gray-500">{md(e.start_date)}–{md(e.end_date)}</span>}
                            {ongoing && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700">進行中</span>}
                            {soon && !ongoing && <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-800">{daysBetween(now, e.start_date)} 天後</span>}
                          </div>
                          <div className="mt-0.5 text-sm text-gray-600">
                            {e.time_text || '時間未定'}
                            {e.location && <span className="text-gray-400">・{e.location}</span>}
                          </div>
                          {e.note && <div className="mt-0.5 text-xs text-gray-500">{e.note}</div>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </>
        )}
      </main>
    </div>
  )
}
