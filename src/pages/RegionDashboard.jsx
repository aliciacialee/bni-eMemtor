import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { FIELDS, ZONES, EMPTY, today, addDays, daysBetween, shortDate, sum, latestOnOrBefore, launchLabel } from '../lib/region'

// 區域分會 Dashboard（/region）：給總部看各分會與全區的狀態
// 數字由各分會在 /region/input 每日填寫；沒填的日子沿用最近一次

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const STALE_DAYS = 2 // 超過幾天沒更新就標示

// 預估三個月後人數 = 已入會 + 確定入會 − 可能流失
const forecast = t => t.joined + t.confirmed - t.at_risk

function Change({ value, suffix = '' }) {
  if (!value) return <span className="text-xs text-gray-400">持平{suffix}</span>
  return (
    <span className={`text-xs font-semibold ${value > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
      {value > 0 ? `▲${value}` : `▼${-value}`}
      {suffix}
    </span>
  )
}

// ---------- 趨勢圖（全區） ----------
function TrendChart({ series }) {
  const W = 640
  const H = 200
  const P = { l: 36, r: 12, t: 12, b: 26 }
  if (series.length < 2) {
    return <p className="py-10 text-center text-sm text-gray-500">累積兩天以上的紀錄後，這裡會顯示人數變化。</p>
  }
  const lines = [
    { key: 'joined', label: '已入會', color: '#047857', get: t => t.joined },
    { key: 'withConfirmed', label: '已入會＋確定入會', color: '#0369a1', get: t => t.joined + t.confirmed, dash: '5 4' },
  ]
  const values = series.flatMap(s => lines.map(l => l.get(s.totals)))
  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (hi === lo) hi = lo + 1
  const pad = Math.max(1, Math.round((hi - lo) * 0.15))
  lo = Math.max(0, lo - pad)
  hi = hi + pad
  const x = i => P.l + (i * (W - P.l - P.r)) / (series.length - 1)
  const y = v => P.t + ((hi - v) * (H - P.t - P.b)) / (hi - lo)
  const ticks = [lo, Math.round((lo + hi) / 2), hi]
  const labelEvery = Math.ceil(series.length / 6)
  const last = series[series.length - 1].totals

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-gray-600">
        {lines.map(l => (
          <span key={l.key} className="flex items-center gap-1.5">
            <svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash} /></svg>
            {l.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="全區人數趨勢">
        {ticks.map(t => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{t}</text>
          </g>
        ))}
        {series.map((s, i) =>
          i % labelEvery === 0 || i === series.length - 1 ? (
            <text key={s.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#6b7280">{shortDate(s.date)}</text>
          ) : null,
        )}
        {lines.map(l => (
          <g key={l.key}>
            <polyline
              fill="none"
              stroke={l.color}
              strokeWidth="2.5"
              strokeDasharray={l.dash}
              strokeLinejoin="round"
              points={series.map((s, i) => `${x(i)},${y(l.get(s.totals))}`).join(' ')}
            />
            <circle cx={x(series.length - 1)} cy={y(l.get(last))} r="3.5" fill={l.color} />
            <text x={x(series.length - 1) - 6} y={y(l.get(last)) - 8} textAnchor="end" fontSize="12" fontWeight="700" fill={l.color}>{l.get(last)}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

// ---------- 主頁 ----------
export default function RegionDashboard() {
  const [chapters, setChapters] = useState([])
  const [counts, setCounts] = useState([])
  const [date, setDate] = useState(today())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    ;(async () => {
      const [ch, ct] = await Promise.all([
        supabase.from('region_chapters').select('*').order('sort_order'),
        supabase.from('region_chapter_counts').select('*').order('report_date'),
      ])
      if (ch.error || ct.error) setError((ch.error || ct.error).message)
      setChapters(ch.data || [])
      setCounts(ct.data || [])
      setLoading(false)
    })()
  }, [])

  const valuesOn = (chId, d) => latestOnOrBefore(counts, chId, d) || EMPTY
  const totalsOn = (list, d) => sum(list.map(ch => valuesOn(ch.id, d)))

  const rows = useMemo(
    () =>
      chapters.map(ch => {
        const rec = latestOnOrBefore(counts, ch.id, date)
        const now = rec || EMPTY
        const week = latestOnOrBefore(counts, ch.id, addDays(date, -7)) || EMPTY
        const staleDays = rec ? daysBetween(rec.report_date, date) : null
        return { ch, now, week, rec, staleDays }
      }),
    [chapters, counts, date],
  )

  const region = sum(rows.map(r => r.now))
  const regionYesterday = totalsOn(chapters, addDays(date, -1))
  const regionWeek = sum(rows.map(r => r.week))

  const series = useMemo(() => {
    const first = counts.length ? counts[0].report_date : date
    let start = addDays(date, -29)
    if (start < first) start = first
    const out = []
    for (let d = start; d <= date; d = addDays(d, 1)) {
      out.push({ date: d, totals: sum(chapters.map(ch => latestOnOrBefore(counts, ch.id, d) || EMPTY)) })
    }
    return out
  }, [counts, chapters, date])

  const launched = chapters.filter(c => c.status === 'launched').length
  const preparing = chapters.length - launched
  const stale = rows.filter(r => r.staleDays === null || r.staleDays >= STALE_DAYS)
  const atRiskChapters = rows.filter(r => r.now.at_risk > 0)

  const zoneGroups = [...ZONES, null]
    .map(z => ({ zone: z, rows: rows.filter(r => (r.ch.zone || null) === z) }))
    .filter(g => g.zone !== null || g.rows.length > 0)

  const sortedRows = [...rows].sort((a, b) => {
    const za = a.ch.zone || 'Z'
    const zb = b.ch.zone || 'Z'
    return za === zb ? (a.ch.sort_order || 0) - (b.ch.sort_order || 0) : za.localeCompare(zb)
  })

  const dayLabel = `${shortDate(date)}（${WEEK[new Date(date + 'T00:00:00').getDay()]}）`

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide">區域分會 Dashboard</div>
            <div className="text-xs text-slate-300">A・B・C 區｜已啟動 {launched} 個・籌備中 {preparing} 個</div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <input
              type="date"
              value={date}
              max={today()}
              onChange={e => e.target.value && setDate(e.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-700 px-2 py-1.5 text-sm text-white"
              aria-label="資料日期"
            />
            <Link to="/region/input" className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100">
              填寫數字
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {loading && <p className="py-10 text-center text-gray-500">載入中…</p>}
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">讀取失敗：{error}</div>}

        {!loading && (
          <>
            {/* 全區總覽 */}
            <section>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="text-base font-bold text-gray-800">全區總覽</h2>
                <span className="text-sm text-gray-500">{dayLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {FIELDS.map(f => (
                  <div key={f.key} className="rounded-xl bg-white p-4 shadow-sm">
                    <div className="text-sm text-gray-500">{f.label}</div>
                    <div className={`mt-1 text-3xl font-bold tabular-nums ${f.color}`}>{region[f.key]}</div>
                    <div className="mt-1 flex gap-3">
                      <Change value={region[f.key] - regionYesterday[f.key]} suffix=" 較前一天" />
                    </div>
                    <div><Change value={region[f.key] - regionWeek[f.key]} suffix=" 較 7 天前" /></div>
                  </div>
                ))}
                <div className="col-span-2 rounded-xl bg-slate-800 p-4 text-white shadow-sm md:col-span-1">
                  <div className="text-sm text-slate-300">預估三個月後人數</div>
                  <div className="mt-1 text-3xl font-bold tabular-nums">{forecast(region)}</div>
                  <div className="mt-1 text-xs text-slate-300">已入會＋確定入會－可能流失</div>
                </div>
              </div>
            </section>

            {/* 需要注意 */}
            {(stale.length > 0 || atRiskChapters.length > 0) && (
              <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
                <div className="mb-1 font-bold text-amber-800">需要注意</div>
                <ul className="space-y-1 text-amber-900">
                  {stale.length > 0 && (
                    <li>・{stale.length} 個分會超過 {STALE_DAYS} 天沒有更新：{stale.map(r => r.ch.name).join('、')}</li>
                  )}
                  {atRiskChapters.length > 0 && (
                    <li>・有可能流失的分會：{atRiskChapters.map(r => `${r.ch.name} ${r.now.at_risk} 人`).join('、')}</li>
                  )}
                </ul>
              </section>
            )}

            {/* 趨勢 + 各區 */}
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
              <section className="rounded-xl bg-white p-4 shadow-sm">
                <h2 className="mb-2 text-base font-bold text-gray-800">全區人數變化（近 30 天）</h2>
                <TrendChart series={series} />
              </section>

              <section className="space-y-3">
                {zoneGroups.map(g => {
                  const t = sum(g.rows.map(r => r.now))
                  const w = sum(g.rows.map(r => r.week))
                  return (
                    <div key={g.zone ?? 'none'} className="rounded-xl bg-white p-4 shadow-sm">
                      <div className="mb-2 flex items-baseline gap-2">
                        <span className="font-bold text-gray-800">{g.zone ? `${g.zone} 區` : '未分區'}</span>
                        <span className="text-xs text-gray-500">{g.rows.length} 個分會</span>
                        <span className="ml-auto text-xs text-gray-500">預估 {forecast(t)} 人</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {FIELDS.map(f => (
                          <div key={f.key}>
                            <div className="text-xs text-gray-500">{f.short}</div>
                            <div className={`text-xl font-bold tabular-nums ${f.color}`}>{t[f.key]}</div>
                            {f.key === 'joined' && <Change value={t.joined - w.joined} suffix=" 7 天" />}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </section>
            </div>

            {/* 各分會 */}
            <section className="rounded-xl bg-white shadow-sm">
              <h2 className="px-4 pt-4 text-base font-bold text-gray-800">各分會狀態</h2>
              <div className="overflow-x-auto">
                <table className="mt-2 w-full min-w-[760px] text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="sticky left-0 bg-gray-50 px-4 py-2 text-left">分會</th>
                      <th className="px-2 py-2 text-left">區</th>
                      <th className="px-2 py-2 text-left">狀態</th>
                      {FIELDS.map(f => (
                        <th key={f.key} className="px-2 py-2 text-right">{f.short}</th>
                      ))}
                      <th className="px-2 py-2 text-right">預估</th>
                      <th className="px-2 py-2 text-left">最後更新</th>
                      <th className="px-4 py-2 text-left">備註</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map(({ ch, now, week, rec, staleDays }) => {
                      const tag = launchLabel(ch, date)
                      const isStale = staleDays === null || staleDays >= STALE_DAYS
                      return (
                        <tr key={ch.id} className="border-t border-gray-100">
                          <td className="sticky left-0 bg-white px-4 py-2.5 font-semibold text-gray-800">{ch.name}</td>
                          <td className="px-2 py-2.5 text-gray-600">{ch.zone || '—'}</td>
                          <td className="px-2 py-2.5">
                            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tag.cls}`}>{tag.text}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <span className="font-bold tabular-nums text-emerald-700">{now.joined}</span>
                            <div><Change value={now.joined - week.joined} suffix=" 7 天" /></div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-sky-700">{now.confirmed}</td>
                          <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-violet-700">{now.prospective}</td>
                          <td className={`px-2 py-2.5 text-right font-semibold tabular-nums ${now.at_risk ? 'text-red-700' : 'text-gray-400'}`}>{now.at_risk}</td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums text-gray-800">{forecast(now)}</td>
                          <td className={`whitespace-nowrap px-2 py-2.5 text-xs ${isStale ? 'font-semibold text-amber-700' : 'text-gray-500'}`}>
                            {!rec ? '尚未填寫' : staleDays === 0 ? '今天' : `${shortDate(rec.report_date)}（${staleDays} 天前）`}
                          </td>
                          <td className="max-w-[220px] px-4 py-2.5 text-xs text-gray-600">{rec?.note || ''}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                    <tr>
                      <td className="sticky left-0 bg-gray-50 px-4 py-2.5">全區合計</td>
                      <td colSpan={2} className="px-2 py-2.5 text-xs font-normal text-gray-500">{chapters.length} 個分會</td>
                      {FIELDS.map(f => (
                        <td key={f.key} className={`px-2 py-2.5 text-right tabular-nums ${f.color}`}>{region[f.key]}</td>
                      ))}
                      <td className="px-2 py-2.5 text-right tabular-nums">{forecast(region)}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
