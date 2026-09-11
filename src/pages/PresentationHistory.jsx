import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function toLocalDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function daysSince(dateStr) {
  return Math.floor((new Date() - new Date(dateStr + 'T00:00:00')) / 86400000)
}

function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

// Given sorted past presentations, compute days until each speaker's NEXT presentation
// (or days since their LAST, if no next scheduled)
function enrichWithDaysSinceLast(pastRows, allRows) {
  // Build map: speaker → sorted list of all dates (past + future)
  const allByName = {}
  for (const r of allRows) {
    if (!allByName[r.speaker_name]) allByName[r.speaker_name] = []
    allByName[r.speaker_name].push(r.date)
  }

  return pastRows.map(row => {
    const dates = (allByName[row.speaker_name] || []).sort()
    const idx = dates.indexOf(row.date)
    const nextDate = idx >= 0 && idx + 1 < dates.length ? dates[idx + 1] : null

    const daysSinceThis = daysSince(row.date)
    let nextLabel = null
    if (nextDate) {
      const diff = Math.ceil((new Date(nextDate + 'T00:00:00') - new Date()) / 86400000)
      nextLabel = diff > 0 ? `${diff} 天後` : `${Math.abs(diff)} 天前`
    }

    return { ...row, daysSinceThis, nextDate, nextLabel }
  })
}

export default function PresentationHistory() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    async function fetch() {
      const today = toLocalDateStr(new Date())

      // Fetch all presentations to compute next-presentation date
      const { data: all } = await supabase
        .from('presentations')
        .select('date, slot, speaker_name, profession, topic, referral_target')
        .order('date')
        .limit(500)

      const allRows = all || []
      const pastRows = allRows.filter(r => r.date < today)

      const enriched = enrichWithDaysSinceLast(
        [...pastRows].reverse(), // newest first
        allRows
      )

      setRows(enriched)
      setLoading(false)
    }
    fetch()
  }, [])

  const filtered = search.trim()
    ? rows.filter(r =>
        r.speaker_name?.includes(search) ||
        r.topic?.includes(search) ||
        r.profession?.includes(search)
      )
    : rows

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">專講歷程</h1>
          <p className="text-sm text-gray-500 mt-0.5">過去五分鐘專講記錄</p>
        </div>
        <input
          type="text"
          placeholder="搜尋姓名 / 主題 / 專業別"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-red-400"
        />
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : filtered.length === 0 ? (
        <p className="text-gray-400 text-sm">查無資料</p>
      ) : (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">日期</th>
                <th className="px-4 py-3 font-medium">主講人</th>
                <th className="px-4 py-3 font-medium">專業別</th>
                <th className="px-4 py-3 font-medium">主題</th>
                <th className="px-4 py-3 font-medium">距上次專講</th>
                <th className="px-4 py-3 font-medium">下次專講</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((r, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.date)}</td>
                  <td className="px-4 py-3 font-medium text-gray-800">{r.speaker_name}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{r.profession}</td>
                  <td className="px-4 py-3 text-gray-700">{r.topic || <span className="text-gray-300">—</span>}</td>
                  <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                    {r.daysSinceThis} 天前
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.nextLabel
                      ? <span className={r.nextLabel.includes('天後') ? 'text-blue-600' : 'text-gray-400'}>{r.nextLabel}</span>
                      : <span className="text-gray-300">—</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-2 text-xs text-gray-400 border-t border-gray-100">
            共 {filtered.length} 筆記錄
          </div>
        </div>
      )}
    </div>
  )
}
