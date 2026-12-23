import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import RegionFooter from '../components/RegionFooter'
import { supabase } from '../lib/supabase'
import { today, daysBetween, ChapterName } from '../lib/region'

// 區域會員名單（/region/members）
// 資料來自 BNI「會員資格會期報告」＋「會員資格到期報告」，存在 region_members
// 三個月內到期的會員以底色標示

function addMonths(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setMonth(d.getMonth() + n)
  return d.toLocaleDateString('sv-SE')
}

function fmt(d) {
  return d ? d.replaceAll('-', '/') : '—'
}

export default function RegionMembers() {
  const [chapters, setChapters] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [chapterId, setChapterId] = useState('all')
  const [onlyExpiring, setOnlyExpiring] = useState(false)
  const [q, setQ] = useState('')

  useEffect(() => {
    ;(async () => {
      const [ch, mb] = await Promise.all([
        supabase.from('region_chapters').select('*').order('sort_order'),
        supabase.from('region_members').select('*'),
      ])
      if (ch.error || mb.error) setError((ch.error || mb.error).message)
      setChapters(ch.data || [])
      setMembers(mb.data || [])
      setLoading(false)
    })()
  }, [])

  const now = today()
  const cutoff = addMonths(now, 3)
  const urgentCutoff = addMonths(now, 1)
  const isExpiring = m => m.expiry_date && m.expiry_date < cutoff
  // 一個月內到期：顏色更深一階
  const isUrgent = m => m.expiry_date && m.expiry_date < urgentCutoff
  const chapterById = useMemo(() => Object.fromEntries(chapters.map(c => [c.id, c])), [chapters])
  const reportDate = members.reduce((a, m) => (m.report_date && m.report_date > a ? m.report_date : a), '')

  // 只列出名單裡有會員的分會
  const chapterList = chapters.filter(c => members.some(m => m.chapter_id === c.id))

  const shown = members
    .filter(m => chapterId === 'all' || m.chapter_id === chapterId)
    .filter(m => !onlyExpiring || isExpiring(m))
    .filter(m => !q.trim() || `${m.surname}${m.given_name}`.includes(q.trim()))
    .sort((a, b) => {
      const sa = chapterById[a.chapter_id]?.sort_order ?? 0
      const sb = chapterById[b.chapter_id]?.sort_order ?? 0
      if (sa !== sb) return sa - sb
      if (a.expiry_date !== b.expiry_date) return (a.expiry_date || '9999') < (b.expiry_date || '9999') ? -1 : 1
      return `${a.surname}${a.given_name}`.localeCompare(`${b.surname}${b.given_name}`, 'zh-Hant')
    })

  const scope = members.filter(m => chapterId === 'all' || m.chapter_id === chapterId)
  const expiringCount = scope.filter(isExpiring).length
  const urgentCount = scope.filter(isUrgent).length

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide">區域會員名單</div>
            <div className="text-xs text-slate-300">
              {reportDate ? `資料來源：BNI 會員報告（${fmt(reportDate)}）` : 'BNI 會員報告'}
            </div>
          </div>
          <Link to="/region" className="ml-auto shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/20">
            ← Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5">
        {loading && <p className="py-10 text-center text-gray-500">載入中…</p>}
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">讀取失敗：{error}</div>}

        {!loading && (
          <>
            {/* 摘要 */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-sm text-gray-500">會員人數</div>
                <div className="text-xs text-gray-400">Members</div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-emerald-700">{scope.length}</div>
              </div>
              <button
                type="button"
                onClick={() => setOnlyExpiring(v => !v)}
                className={`rounded-xl p-4 text-left shadow-sm ${onlyExpiring ? 'bg-amber-500 text-white' : 'bg-amber-50 ring-1 ring-amber-200'}`}
              >
                <div className={`text-sm ${onlyExpiring ? 'text-white' : 'text-amber-800'}`}>三個月內到期</div>
                <div className={`text-xs ${onlyExpiring ? 'text-amber-100' : 'text-amber-600'}`}>Expiring by {fmt(cutoff).slice(5)}</div>
                <div className={`mt-1 text-3xl font-bold tabular-nums ${onlyExpiring ? 'text-white' : 'text-amber-700'}`}>{expiringCount}</div>
                <div className={`mt-1 text-xs ${onlyExpiring ? 'text-amber-100' : 'text-orange-700'}`}>其中一個月內 {urgentCount} 人</div>
                <div className={`mt-1 text-xs ${onlyExpiring ? 'text-amber-100' : 'text-amber-700'}`}>{onlyExpiring ? '點一下看全部' : '點一下只看這些人'}</div>
              </button>
            </div>

            {/* 篩選 */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={chapterId}
                onChange={e => setChapterId(e.target.value)}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                aria-label="分會"
              >
                <option value="all">全部分會</option>
                {chapterList.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.name_en ? ` ${c.name_en}` : ''}
                  </option>
                ))}
              </select>
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="搜尋姓名"
                className="w-36 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
              />
              <span className="ml-auto text-sm text-gray-500">顯示 {shown.length} 人</span>
            </div>

            {/* 名單 */}
            <section className="overflow-hidden rounded-xl bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="sticky left-0 bg-gray-50 px-4 py-2 text-left">姓名</th>
                      <th className="px-2 py-2 text-left">到期日<div className="font-normal text-gray-400">Expiry</div></th>
                      <th className="px-2 py-2 text-left">分會</th>
                      <th className="px-2 py-2 text-left">入會日<div className="font-normal text-gray-400">First Joined</div></th>
                      <th className="px-2 py-2 text-left">本期開始<div className="font-normal text-gray-400">Current Term</div></th>
                      <th className="px-4 py-2 text-left">狀態</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.length === 0 && (
                      <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">沒有符合的會員</td></tr>
                    )}
                    {shown.map(m => {
                      const exp = isExpiring(m)
                      const urgent = isUrgent(m)
                      const rowBg = urgent ? 'bg-orange-100' : exp ? 'bg-amber-50' : ''
                      const days = m.expiry_date ? daysBetween(now, m.expiry_date) : null
                      const ch = chapterById[m.chapter_id]
                      const notStarted = m.current_start_date && m.current_start_date > now
                      return (
                        <tr key={m.id} className={`border-t border-gray-100 ${rowBg}`}>
                          <td className={`sticky left-0 whitespace-nowrap px-4 py-2.5 font-semibold text-gray-800 ${rowBg || 'bg-white'}`}>
                            {exp && <span className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${urgent ? 'bg-orange-600' : 'bg-amber-500'}`} />}
                            {m.surname}{m.given_name}
                          </td>
                          <td className={`whitespace-nowrap px-2 py-2.5 tabular-nums ${urgent ? 'font-bold text-orange-800' : exp ? 'font-bold text-amber-800' : 'text-gray-600'}`}>
                            {fmt(m.expiry_date)}
                            {exp && days !== null && <span className="ml-1.5 text-xs font-semibold">（{days} 天後）</span>}
                          </td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-gray-600">{ch ? <ChapterName ch={ch} /> : '—'}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-gray-600">{fmt(m.first_start_date)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-gray-600">
                            {fmt(m.current_start_date)}
                            {notStarted && <span className="ml-1.5 rounded-full bg-sky-100 px-1.5 py-0.5 text-xs text-sky-700">尚未開始</span>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5">
                            {m.membership_status === '待定續約' ? (
                              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-700">待定續約</span>
                            ) : (
                              <span className="text-xs text-gray-500">{m.membership_status || '—'}</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
              <span><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-orange-100 align-middle ring-1 ring-orange-200" />一個月內到期（{fmt(urgentCutoff)} 前）</span>
              <span><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-amber-50 align-middle ring-1 ring-amber-200" />三個月內到期（{fmt(cutoff)} 前）</span>
              <span>入會日是第一次加入 BNI 的日期；本期開始是目前這段會籍的起算日。</span>
            </div>
          </>
        )}
      </main>
      <RegionFooter />
    </div>
  )
}
