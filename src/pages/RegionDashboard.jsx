import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import RegionFooter from '../components/RegionFooter'
import { supabase } from '../lib/supabase'
import { FIELDS, EMPTY, today, addDays, daysBetween, shortDate, sum, latestOnOrBefore, launchLabel, ChapterName } from '../lib/region'

// 區域分會 Dashboard（/region）：給總部看各分會與全區的狀態
// 數字由各分會在 /region/input 每日填寫；沒填的日子沿用最近一次

const WEEK = ['日', '一', '二', '三', '四', '五', '六']
const STALE_DAYS = 2 // 超過幾天沒更新就標示

// 預估三個月後人數 = 已入會 + 籌備會 − 可能流失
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
  // 依容器實際寬度畫圖，字級在手機和電腦上都維持原尺寸
  const box = useRef(null)
  const [W, setW] = useState(640)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  const H = 220
  const P = { l: 36, r: 12, t: 12, b: 26 }
  if (series.length < 2) {
    return <p ref={box} className="py-10 text-center text-sm text-gray-500">累積兩天以上的紀錄後，這裡會顯示人數變化。</p>
  }
  const lines = [
    { key: 'joined', label: '已入會 Members', color: '#047857', get: t => t.joined },
    { key: 'withConfirmed', label: '已入會＋籌備會 Members + Launch', color: '#0369a1', get: t => t.joined + t.confirmed, dash: '5 4' },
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
  const labelEvery = Math.ceil(series.length / Math.max(3, Math.floor(W / 90)))
  const last = series[series.length - 1].totals

  return (
    <div ref={box}>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-gray-600">
        {lines.map(l => (
          <span key={l.key} className="flex items-center gap-1.5">
            <svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash} /></svg>
            {l.label}
          </span>
        ))}
      </div>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="全區人數趨勢">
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
            <text x={x(series.length - 1) - 6} y={y(l.get(last)) + (l.key === 'joined' && Math.abs(y(last.joined) - y(last.joined + last.confirmed)) < 18 ? 16 : -8)} textAnchor="end" fontSize="12" fontWeight="700" fill={l.color}>{l.get(last)}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

// ---------- 籌備會成長 ----------
// 固定列出的籌備會；用名稱而不是 status 篩選，正式啟動後也會留在圖上
const LAUNCH_GROUPS = [
  { name: '新天地', color: '#1d4ed8' },
  { name: '新領袖', color: '#d97706' },
  { name: '新幸福', color: '#db2777' },
]
// 會員＝已入會＋籌備會（籌備期間的人多半填在「籌備會」）；Fill＝準備加入，手續未完成
const memberOf = t => t.joined + t.confirmed
const fillOf = t => t.prospective
const hasNumbers = c => FIELDS.some(f => Number(c[f.key]) > 0)

function LaunchTile({ title, en, color, now, before, launch, big = false }) {
  return (
    <div className={`rounded-xl bg-white py-4 shadow-sm ${big ? 'px-4' : 'px-3 md:px-4'}`}>
      <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
        {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
        {title}
      </div>
      <div className="text-xs text-gray-500">{en}</div>
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
        <span className={`font-bold text-gray-800 ${big ? 'text-5xl' : 'text-4xl'}`}>{memberOf(now)}</span>
        <span className={`whitespace-nowrap font-semibold text-gray-600 ${big ? 'text-base' : 'text-xs md:text-sm'}`}>＋{fillOf(now)} Fill</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-2.5 text-xs text-gray-500">
        {before && <Change value={memberOf(now) - memberOf(before)} suffix={big ? ' 較上次填報' : ''} />}
        {launch && <span className="whitespace-nowrap">{launch}</span>}
      </div>
    </div>
  )
}

// days：日期陣列（至少兩天）；groups：[{ id, label, color, member[], fill[], reported[] }]
function LaunchChart({ days, groups }) {
  const box = useRef(null)
  const [W, setW] = useState(640)
  const [hover, setHover] = useState(null)
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  const n = days.length
  const H = 270
  const P = { l: 30, r: 96, t: 12, b: 28 }
  const peak = Math.max(...groups.flatMap(g => g.member.map((m, i) => m + g.fill[i])))
  const step = peak <= 20 ? 5 : peak <= 40 ? 10 : 20
  const hi = Math.max(step * 2, Math.ceil(peak / step) * step)
  const ticks = Array.from({ length: hi / step + 1 }, (_, i) => i * step)
  const x = i => P.l + (i * (W - P.l - P.r)) / (n - 1)
  const y = v => P.t + ((hi - v) * (H - P.t - P.b)) / hi
  const pts = vals => vals.map((v, i) => `${x(i)},${y(v)}`)
  const labelEvery = Math.ceil(n / Math.max(3, Math.floor((W - P.l - P.r) / 60)))
  const last = n - 1
  const at = hover !== null && hover <= last ? hover : null

  // 線尾標籤：數字接近時往下推開，避免重疊
  const labels = groups
    .flatMap(g => {
      const m = g.member[last]
      const f = g.fill[last]
      return [{ key: g.id, v: m, text: `${g.label} ${m}`, bold: true }, ...(f ? [{ key: `${g.id}-fill`, v: m + f, text: `含 Fill ${m + f}` }] : [])]
    })
    .sort((a, b) => b.v - a.v)
  let prev = -Infinity
  labels.forEach(l => (prev = l.y = Math.max(y(l.v) + 4, prev + 14)))
  // 推過底線時整批往上收
  let next = H - P.b + 18
  for (const l of [...labels].reverse()) next = l.y = Math.min(l.y, next - 14)

  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - r.left - P.l) * last) / (W - P.l - P.r))
    setHover(Math.max(0, Math.min(last, i)))
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        {groups.map(g => (
          <span key={g.id} className="flex items-center gap-1.5">
            <svg width="18" height="6"><line x1="0" y1="3" x2="18" y2="3" stroke={g.color} strokeWidth="2.5" /></svg>
            {g.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <svg width="18" height="10"><rect width="18" height="10" fill="#e5e7eb" /><line x1="0" y1="1" x2="18" y2="1" stroke="#6b7280" strokeWidth="1.5" strokeDasharray="5 4" /></svg>
          加上 Fill 後的人數
        </span>
      </div>
      <div ref={box} className="relative">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="block"
          style={{ touchAction: 'pan-y' }}
          role="img"
          aria-label={`各籌備會人數變化：${groups.map(g => `${g.label} 會員 ${g.member[last]} 人、準備加入 ${g.fill[last]} 人`).join('；')}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map(t => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" />
              <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{t}</text>
            </g>
          ))}
          {days.map((d, i) =>
            (last - i) % labelEvery === 0 ? (
              <text key={d} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#6b7280">{shortDate(d)}</text>
            ) : null,
          )}
          {groups.map(g => {
            if (!g.fill.some(f => f > 0)) return null
            const top = pts(g.member.map((m, i) => m + g.fill[i]))
            return (
              <g key={g.id}>
                <polygon points={[...top, ...pts(g.member).reverse()].join(' ')} fill={g.color} fillOpacity="0.13" />
                <polyline points={top.join(' ')} fill="none" stroke={g.color} strokeWidth="1.5" strokeDasharray="5 4" />
              </g>
            )
          })}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={P.t} y2={H - P.b} stroke="#9ca3af" />}
          {groups.map(g => (
            <polyline key={g.id} points={pts(g.member).join(' ')} fill="none" stroke={g.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {groups.map(g =>
            g.member.map((m, i) =>
              g.reported[i] ? <circle key={`${g.id}-${i}`} cx={x(i)} cy={y(m)} r="4" fill={g.color} stroke="#fff" strokeWidth="2" /> : null,
            ),
          )}
          {labels.map(l => (
            <text key={l.key} x={x(last) + 10} y={l.y} fontSize="12" fontWeight={l.bold ? 700 : 400} fill={l.bold ? '#1f2937' : '#4b5563'}>{l.text}</text>
          ))}
        </svg>
        {at !== null && (
          <div
            className="pointer-events-none absolute top-1 w-44 rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-xs shadow-lg"
            style={{ left: x(at) > W / 2 ? x(at) - 188 : x(at) + 12 }}
          >
            <div className="mb-1 font-bold text-gray-800">{shortDate(days[at])}</div>
            {groups.map(g => (
              <div key={g.id} className="flex items-center gap-1.5 text-gray-700">
                <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                <span className="flex-1">{g.label}</span>
                <b className="tabular-nums">{g.member[at]}</b>
                <span className="tabular-nums text-gray-500">＋{g.fill[at]} Fill</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1.5 text-xs text-gray-500">圓點是有填報的日子，其他天沿用最近一次。會員＝已入會＋籌備會。</p>
    </div>
  )
}

function LaunchSection({ chapters, counts, date }) {
  const list = LAUNCH_GROUPS.map(g => ({ ...g, ch: chapters.find(c => c.name === g.name) })).filter(g => g.ch)
  if (!list.length) return null
  const ids = new Set(list.map(g => g.ch.id))
  const recs = counts.filter(c => ids.has(c.chapter_id) && c.report_date <= date)
  const on = (g, d) => latestOnOrBefore(counts, g.ch.id, d) || EMPTY

  // 從第一次有數字的那天畫起（略過建檔時全填 0 的日子），最多近 30 天
  const firstDay = recs.reduce((a, c) => (hasNumbers(c) && (!a || c.report_date < a) ? c.report_date : a), null)
  const days = []
  if (firstDay) {
    const from = addDays(date, -29)
    for (let d = firstDay > from ? firstDay : from; d <= date; d = addDays(d, 1)) days.push(d)
  }
  // 與「上次填報」相比：這三個會最近一次填報日之前的狀態
  const latest = recs.reduce((a, c) => (c.report_date > a ? c.report_date : a), '')
  const prevDay = latest && firstDay && latest > firstDay ? addDays(latest, -1) : null

  const groups = list.map(g => ({
    id: g.ch.id,
    label: g.ch.name_en || g.ch.name,
    color: g.color,
    member: days.map(d => memberOf(on(g, d))),
    fill: days.map(d => fillOf(on(g, d))),
    reported: days.map(d => recs.some(c => c.chapter_id === g.ch.id && c.report_date === d)),
  }))

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-base font-bold text-gray-800">籌備會成長</h2>
        <span className="text-sm text-gray-500">大字是會員 Member，小字是準備加入 Fill（手續未完成）</span>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
        <LaunchTile
          big
          title={`${list.length} 個籌備會合計`}
          en="Launch groups"
          now={sum(list.map(g => on(g, date)))}
          before={prevDay && sum(list.map(g => on(g, prevDay)))}
        />
        <div className="grid grid-cols-3 gap-3">
          {list.map(g => (
            <LaunchTile
              key={g.name}
              title={g.ch.name}
              en={g.ch.name_en}
              color={g.color}
              now={on(g, date)}
              before={prevDay && on(g, prevDay)}
              launch={g.ch.launch_date ? `${shortDate(g.ch.launch_date)} 啟動` : '啟動日未定'}
            />
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-xl bg-white p-4 shadow-sm">
        <h3 className="mb-2 text-base font-bold text-gray-800">各籌備會人數變化（近 30 天）</h3>
        {days.length < 2 ? (
          <p className="py-10 text-center text-sm text-gray-500">累積兩天以上的紀錄後，這裡會顯示人數變化。</p>
        ) : (
          <LaunchChart days={days} groups={groups} />
        )}
      </div>
    </section>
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
        const staleDays = rec ? daysBetween(rec.report_date, date) : null
        return { ch, now, rec, staleDays }
      }),
    [chapters, counts, date],
  )

  const region = sum(rows.map(r => r.now))
  const regionYesterday = totalsOn(chapters, addDays(date, -1))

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

  const sortedRows = [...rows].sort((a, b) => (a.ch.sort_order || 0) - (b.ch.sort_order || 0))

  const dayLabel = `${shortDate(date)}（${WEEK[new Date(date + 'T00:00:00').getDay()]}）`

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide">區域分會 Dashboard</div>
            <div className="text-xs text-slate-300">已啟動 {launched} 個・籌備中 {preparing} 個</div>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <input
              type="date"
              value={date}
              max={today()}
              onChange={e => e.target.value && setDate(e.target.value)}
              className="rounded-lg border border-slate-600 bg-slate-700 px-2 py-1.5 text-sm text-white"
              aria-label="資料日期"
            />
            <Link to="/region/calendar" className="whitespace-nowrap rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/20">
              行事曆
            </Link>
            <Link to="/region/input" className="whitespace-nowrap rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100">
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
                    <div className="text-xs text-gray-400">{f.en}</div>
                    <div className={`mt-1 text-3xl font-bold tabular-nums ${f.color}`}>{region[f.key]}</div>
                    <div className="mt-1 flex gap-3">
                      <Change value={region[f.key] - regionYesterday[f.key]} suffix=" 較前一天" />
                    </div>
                  </div>
                ))}
                <div className="col-span-2 rounded-xl bg-slate-800 p-4 text-white shadow-sm md:col-span-1">
                  <div className="text-sm text-slate-300">預估三個月後人數</div>
                  <div className="text-xs text-slate-400">3-Month Forecast</div>
                  <div className="mt-1 text-3xl font-bold tabular-nums">{forecast(region)}</div>
                  <div className="mt-1 text-xs text-slate-300">已入會＋籌備會－可能流失</div>
                </div>
              </div>
            </section>

            {/* 籌備會成長 */}
            <LaunchSection chapters={chapters} counts={counts} date={date} />

            {/* 趨勢 */}
            <section className="rounded-xl bg-white p-4 shadow-sm">
              <h2 className="mb-2 text-base font-bold text-gray-800">全區人數變化（近 30 天）</h2>
              <TrendChart series={series} />
            </section>

            {/* 各分會 */}
            <section className="rounded-xl bg-white shadow-sm">
              <h2 className="px-4 pt-4 text-base font-bold text-gray-800">各分會狀態</h2>
              <div className="overflow-x-auto">
                <table className="mt-2 w-full min-w-[760px] text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="sticky left-0 bg-gray-50 px-4 py-2 text-left">分會</th>
                      <th className="px-2 py-2 text-left">狀態</th>
                      {FIELDS.map(f => (
                        <th key={f.key} className="px-2 py-2 text-right">{f.short}<div className="font-normal text-gray-400">{f.en}</div></th>
                      ))}
                      <th className="px-2 py-2 text-right">預估<div className="font-normal text-gray-400">Forecast</div></th>
                      <th className="px-2 py-2 text-left">最後更新</th>
                      <th className="px-4 py-2 text-left">備註</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map(({ ch, now, rec, staleDays }) => {
                      const tag = launchLabel(ch, date)
                      const isStale = staleDays === null || staleDays >= STALE_DAYS
                      return (
                        <tr key={ch.id} className="border-t border-gray-100">
                          <td className="sticky left-0 whitespace-nowrap bg-white px-4 py-2.5 font-semibold text-gray-800"><ChapterName ch={ch} /></td>
                          <td className="px-2 py-2.5">
                            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${tag.cls}`}>{tag.text}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <span className="font-bold tabular-nums text-emerald-700">{now.joined}</span>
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
                      <td className="px-2 py-2.5 text-xs font-normal text-gray-500">{chapters.length} 個分會</td>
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
      <RegionFooter />
    </div>
  )
}
