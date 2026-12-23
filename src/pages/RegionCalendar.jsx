import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import RegionFooter from '../components/RegionFooter'
import { supabase } from '../lib/supabase'
import { today, addDays, daysBetween } from '../lib/region'

// 區域行事曆（/region/calendar）：一週一列
// 資料來自「2026-2027 AVCA區域 行事曆」2027 分頁，存在 region_events

const WEEK = ['一', '二', '三', '四', '五', '六', '日'] // 週一開始
const CATS = [
  { key: '國家培訓', chip: 'bg-violet-50 border-violet-400 text-violet-900', dot: 'bg-violet-400', pill: 'bg-violet-100 text-violet-700' },
  { key: '區域培訓', chip: 'bg-sky-50 border-sky-400 text-sky-900', dot: 'bg-sky-400', pill: 'bg-sky-100 text-sky-700' },
  { key: '會議', chip: 'bg-slate-50 border-slate-400 text-slate-900', dot: 'bg-slate-400', pill: 'bg-slate-200 text-slate-700' },
  { key: '大型活動', chip: 'bg-rose-50 border-rose-500 text-rose-900', dot: 'bg-rose-500', pill: 'bg-rose-100 text-rose-700' },
  { key: '海外年會', chip: 'bg-amber-50 border-amber-500 text-amber-900', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-800' },
]
const catOf = k => CATS.find(c => c.key === k) || CATS[2]

function md(d) {
  const [, m, day] = d.split('-')
  return `${parseInt(m)}/${parseInt(day)}`
}
// 該日所在週的週一
function mondayOf(d) {
  const dow = (new Date(d + 'T00:00:00').getDay() + 6) % 7
  return addDays(d, -dow)
}
// ISO 週次
function isoWeek(monday) {
  const thu = new Date(addDays(monday, 3) + 'T00:00:00')
  const jan1 = new Date(thu.getFullYear(), 0, 1)
  return { year: thu.getFullYear(), week: Math.ceil(((thu - jan1) / 86400000 + 1) / 7) }
}


// ---- 加入行事曆：Google 日曆連結與 .ics 檔 ----
const ymd = d => d.replaceAll('-', '')
// 從 time_text（例：09:00-12:00、14:00-17:00）取最早開始與最晚結束
function timeRange(text) {
  const parts = (text || '').match(/\d{1,2}:\d{2}/g)
  if (!parts || parts.length < 2) return null
  const pad = t => t.padStart(5, '0').replace(':', '') + '00'
  return { start: pad(parts[0]), end: pad(parts[parts.length - 1]) }
}
// 單日且有時間 → 定時活動；否則 → 整天活動
function eventDates(e) {
  const tr = timeRange(e.time_text)
  if (tr && e.start_date === e.end_date) return { timed: true, start: `${ymd(e.start_date)}T${tr.start}`, end: `${ymd(e.end_date)}T${tr.end}` }
  return { timed: false, start: ymd(e.start_date), end: ymd(addDays(e.end_date, 1)) }
}
const detailsOf = e => [e.time_text && `時間：${e.time_text}`, e.note, '來源：AVCA 區域行事曆'].filter(Boolean).join('\n')
function googleUrl(e) {
  const d = eventDates(e)
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${d.start}/${d.end}`, details: detailsOf(e) })
  if (e.location) p.set('location', e.location)
  if (d.timed) p.set('ctz', 'Asia/Taipei')
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}
function downloadIcs(e) {
  const d = eventDates(e)
  const esc = t => (t || '').replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AVCA//Region Calendar//ZH', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${e.id}@avca-region`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    d.timed ? `DTSTART;TZID=Asia/Taipei:${d.start}` : `DTSTART;VALUE=DATE:${d.start}`,
    d.timed ? `DTEND;TZID=Asia/Taipei:${d.end}` : `DTEND;VALUE=DATE:${d.end}`,
    `SUMMARY:${esc(e.title)}`,
    e.location ? `LOCATION:${esc(e.location)}` : null,
    `DESCRIPTION:${esc(detailsOf(e))}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean)
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${e.title.replace(/[\\/:*?"<>|★]/g, '').trim() || 'event'}.ics`
  a.click()
  URL.revokeObjectURL(url)
}

function EventDetail({ e, onClose }) {
  const c = catOf(e.category)
  const days = daysBetween(e.start_date, e.end_date) + 1
  const wd = d => WEEK[(new Date(d + 'T00:00:00').getDay() + 6) % 7]
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={e.title} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl" onClick={ev => ev.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className={`mt-1 rounded-full px-2 py-0.5 text-xs font-medium ${c.pill}`}>{e.category || '活動'}</span>
          <button type="button" onClick={onClose} aria-label="關閉" className="ml-auto rounded-lg px-2 text-xl leading-none text-gray-400 hover:text-gray-700">×</button>
        </div>
        <h2 className="mt-2 text-xl font-bold text-gray-900">{e.title}</h2>
        <dl className="mt-3 space-y-1.5 text-sm text-gray-700">
          <div className="flex gap-2"><dt className="w-10 shrink-0 text-gray-400">日期</dt><dd>{md(e.start_date)}（{wd(e.start_date)}）{days > 1 && `– ${md(e.end_date)}（${wd(e.end_date)}）・${days} 天`}</dd></div>
          {e.time_text && <div className="flex gap-2"><dt className="w-10 shrink-0 text-gray-400">時間</dt><dd>{e.time_text}</dd></div>}
          {e.location && <div className="flex gap-2"><dt className="w-10 shrink-0 text-gray-400">地點</dt><dd>{e.location}</dd></div>}
          {e.note && <div className="flex gap-2"><dt className="w-10 shrink-0 text-gray-400">備註</dt><dd>{e.note}</dd></div>}
        </dl>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <a href={googleUrl(e)} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center rounded-lg bg-slate-800 text-sm font-semibold text-white hover:bg-slate-700">
            加到 Google 日曆
          </a>
          <button type="button" onClick={() => downloadIcs(e)} className="h-11 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            加到 iPhone／Outlook
          </button>
        </div>
      </div>
    </div>
  )
}

// 一個活動在這一週的區段（多日活動合併成一條，跨週時在下一週接續）
function Chip({ seg, compact, onOpen }) {
  const { e, cont, more } = seg
  const c = catOf(e.category)
  const days = daysBetween(e.start_date, e.end_date) + 1
  const firstTime = (e.time_text || '').split('、')[0]
  return (
    <button
      type="button"
      onClick={() => onOpen?.(e)}
      className={`block h-full w-full cursor-pointer text-left hover:brightness-95 rounded-md border-l-4 px-2 py-1 ${c.chip} ${cont ? 'rounded-l-none border-l-0 border-dashed' : ''} ${more ? 'rounded-r-none' : ''}`}
      title={[e.title, days > 1 ? `${md(e.start_date)}–${md(e.end_date)}` : '', e.time_text, e.location, e.note].filter(Boolean).join('｜')}
    >
      <div className={`truncate font-semibold leading-tight ${compact ? 'text-xs' : 'text-sm'}`}>
        {cont && '← '}
        {e.title}
        {days > 1 && <span className="ml-1 font-normal opacity-70">{`${md(e.start_date)}–${md(e.end_date)}・${days}天`}</span>}
        {more && ' →'}
      </div>
      <div className={`truncate leading-tight opacity-80 ${compact ? 'text-[11px]' : 'text-xs'}`}>
        {compact ? (e.time_text?.includes('、') ? '上午＋下午' : firstTime) : e.time_text}
        {e.location && `・${e.location}`}
      </div>
      {!compact && e.note && <div className="text-[11px] leading-tight opacity-70">{e.note}</div>}
    </button>
  )
}

// embedded：放在新太洋管理工具的導覽列底下（/calendar），不另外畫頁首
// shared：給外部分享用的獨立頁（/share/calendar），不放任何連結、選單或頁尾
export default function RegionCalendar({ embedded = false, shared = false }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [cat, setCat] = useState('all')
  const [showPast, setShowPast] = useState(false)
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data, error } = await supabase.from('region_events').select('*').order('start_date').order('time_text')
      if (error) setError(error.message)
      // 分享版不顯示內部的董事會議
      setEvents((data || []).filter(e => !(shared && (e.title || '').includes('董事會議'))))
      setLoading(false)
    })()
  }, [shared])

  const now = today()
  // 海外年會與區域年會（Linkup Linkou），放在頁面上方一覽
  const overseas = events.filter(e => e.category === '海外年會' || (e.title || '').includes('Linkup'))
  const thisMonday = mondayOf(now)

  const filtered = useMemo(
    () =>
      events
        .filter(e => cat === 'all' || e.category === cat)
        .filter(e => !q.trim() || e.title.toLowerCase().includes(q.trim().toLowerCase())),
    [events, cat, q],
  )

  // 依週分組：從本週（或第一場活動的那週）到最後一場活動的那週
  const weeks = useMemo(() => {
    if (!events.length) return []
    const first = showPast ? mondayOf(events[0].start_date) : thisMonday
    const last = mondayOf(events.reduce((a, e) => (e.end_date > a ? e.end_date : a), events[0].end_date))
    const out = []
    for (let mon = first; mon <= last; mon = addDays(mon, 7)) {
      const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
      const sun = days[6]
      const segs = filtered
        .filter(e => e.start_date <= sun && e.end_date >= mon)
        .map(e => {
          const from = e.start_date < mon ? mon : e.start_date
          const to = e.end_date > sun ? sun : e.end_date
          return { e, from, to, col: daysBetween(mon, from), span: daysBetween(from, to) + 1, cont: e.start_date < mon, more: e.end_date > sun }
        })
        .sort((a, b) => a.col - b.col || b.span - a.span || (a.e.time_text || '').localeCompare(b.e.time_text || ''))
      // 排列：同一列不重疊，多日活動成一條橫跨的長條
      const lanes = []
      segs.forEach(sg => {
        let li = lanes.findIndex(end => end < sg.col)
        if (li === -1) {
          li = lanes.length
          lanes.push(-1)
        }
        lanes[li] = sg.col + sg.span - 1
        sg.lane = li
      })
      out.push({ mon, days, segs, laneCount: lanes.length, count: segs.length, ...isoWeek(mon) })
    }
    return out
  }, [events, filtered, showPast, thisMonday])

  const filtering = cat !== 'all' || q.trim()
  const visibleWeeks = filtering ? weeks.filter(w => w.count) : weeks

  const next = events.find(e => e.end_date >= now)
  const thisWeekCount = weeks.find(w => w.mon === thisMonday)?.count ?? 0

  return (
    <div className={embedded ? '' : 'min-h-screen bg-gray-100'}>
      {embedded ? (
        <div className="mb-1">
          <h1 className="text-xl font-bold text-gray-800">區域行事曆</h1>
          <p className="text-xs text-gray-500">2027 AVCA 區｜若有微調以即時公告為主</p>
        </div>
      ) : (
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xl font-bold tracking-wide">區域行事曆</div>
            <div className="text-xs text-slate-300">2027 AVCA 區｜若有微調以即時公告為主</div>
          </div>
          {!shared && (
            <Link to="/region" className="ml-auto shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/20">
              ← Dashboard
            </Link>
          )}
        </div>
      </header>
      )}

      <main className={embedded ? 'space-y-4 py-3' : 'mx-auto max-w-6xl space-y-4 px-4 py-5'}>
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
                      {md(next.start_date)}（{WEEK[(new Date(next.start_date + 'T00:00:00').getDay() + 6) % 7]}）
                      {next.time_text ? `・${next.time_text.split('、')[0]}` : ''}
                    </div>
                    <div className="text-xs text-gray-400">{daysBetween(now, next.start_date) <= 0 ? '進行中' : `${daysBetween(now, next.start_date)} 天後`}</div>
                  </>
                ) : (
                  <div className="mt-1 text-gray-400">沒有排定的活動</div>
                )}
              </div>
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <div className="text-sm text-gray-500">本週</div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-slate-800">{thisWeekCount}</div>
                <div className="text-xs text-gray-400">場活動</div>
              </div>
            </div>

            {/* 2027 海外年會一覽：不用往下滑就看得到 */}
            {overseas.length > 0 && (
              <div className="rounded-xl bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-sm text-gray-500">2027 海外年會</div>
                  <button
                    onClick={() => setCat(cat === '海外年會' ? 'all' : '海外年會')}
                    className="text-xs font-medium text-gray-500 underline hover:text-gray-700"
                  >
                    {cat === '海外年會' ? '顯示全部活動' : '只看海外年會'}
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {overseas.map(e => (
                    <button
                      type="button"
                      key={e.id}
                      onClick={() => setSelected(e)}
                      className={`rounded-md border-l-4 px-3 py-2 text-left hover:brightness-95 ${catOf(e.category).chip}`}
                    >
                      <div className="text-sm font-bold leading-tight">{e.title}</div>
                      <div className="text-xs opacity-80">
                        {md(e.start_date)}{e.end_date !== e.start_date && `–${md(e.end_date)}`}
                        {e.location && `・${e.location}`}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 篩選列＋週一到週日表頭：捲動時一起固定在上方 */}
            <div className="sticky top-0 z-20 -mx-1 space-y-2 bg-gray-100/95 px-1 py-2 backdrop-blur">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCat('all')}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${cat === 'all' ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}
              >
                全部
              </button>
              {CATS.map(c => (
                <button
                  key={c.key}
                  onClick={() => setCat(c.key)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${cat === c.key ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                  {c.key}
                </button>
              ))}
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="搜尋活動"
                className="w-32 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm"
              />
              <label className="ml-auto flex items-center gap-1.5 text-sm text-gray-600">
                <input type="checkbox" checked={showPast} onChange={e => setShowPast(e.target.checked)} />
                顯示過去的週
              </label>
            </div>

            {/* 週一到週日的欄位標題（電腦版） */}
            <div className="hidden grid-cols-[88px_repeat(7,minmax(0,1fr))] gap-1 rounded-lg bg-white/70 py-1 text-center text-xs font-semibold text-gray-500 md:grid">
              <div />
              {WEEK.map((w, i) => (
                <div key={w} className={i >= 5 ? 'text-rose-500' : ''}>週{w}</div>
              ))}
            </div>
            </div>

            {visibleWeeks.length === 0 && <p className="py-10 text-center text-gray-500">沒有符合的活動</p>}

            {visibleWeeks.map((w, wi) => {
              const isThis = w.mon === thisMonday
              const newMonth = wi === 0 || w.mon.slice(0, 7) !== visibleWeeks[wi - 1].mon.slice(0, 7)
              return (
                <div key={w.mon}>
                  {newMonth && (
                    <h2 className="mb-2 mt-4 text-base font-bold text-gray-700">
                      {w.mon.slice(0, 4)} 年 {parseInt(w.mon.slice(5, 7))} 月
                    </h2>
                  )}

                  <section className={`overflow-hidden rounded-xl bg-white shadow-sm ${isThis ? 'ring-2 ring-amber-400' : ''}`}>
                    {/* 電腦版：一週七格，多日活動畫成一條橫跨的長條 */}
                    <div
                      className="hidden grid-cols-[88px_repeat(7,minmax(0,1fr))] md:grid"
                      style={{ gridTemplateRows: `auto repeat(${Math.max(1, w.laneCount)}, minmax(44px, auto)) 6px` }}
                    >
                      <div
                        className={`flex flex-col justify-center border-r border-gray-100 px-2 py-2 text-center ${isThis ? 'bg-amber-50' : 'bg-gray-50'}`}
                        style={{ gridColumn: 1, gridRow: '1 / -1' }}
                      >
                        <div className="text-sm font-bold text-gray-700">W{w.week}</div>
                        <div className="text-[11px] text-gray-500">
                          {md(w.days[0])}–{md(w.days[6])}
                        </div>
                        {isThis && <div className="mt-1 text-[11px] font-semibold text-amber-700">本週</div>}
                        {!isThis && w.count > 0 && <div className="mt-1 text-[11px] text-gray-400">{w.count} 場</div>}
                      </div>
                      {/* 每一天的底色與日期 */}
                      {w.days.map((d, i) => (
                        <div
                          key={`bg-${d}`}
                          className={`border-r border-gray-100 last:border-r-0 ${i >= 5 ? 'bg-rose-50/40' : ''} ${d === now ? 'bg-amber-50' : ''}`}
                          style={{ gridColumn: i + 2, gridRow: '1 / -1' }}
                        />
                      ))}
                      {w.days.map((d, i) => (
                        <div
                          key={`d-${d}`}
                          className={`px-1.5 pt-1 text-xs ${d === now ? 'font-bold text-amber-700' : 'text-gray-400'}`}
                          style={{ gridColumn: i + 2, gridRow: 1 }}
                        >
                          {md(d)}
                        </div>
                      ))}
                      {w.segs.map(sg => (
                        <div
                          key={`${sg.e.id}-${w.mon}`}
                          className={`px-0.5 py-0.5 ${sg.to < now ? 'opacity-50' : ''}`}
                          style={{ gridColumn: `${sg.col + 2} / span ${sg.span}`, gridRow: sg.lane + 2 }}
                        >
                          <Chip seg={sg} compact onOpen={setSelected} />
                        </div>
                      ))}
                    </div>

                    {/* 手機版：一週一張卡，只列有活動的日子 */}
                    <div className="md:hidden">
                      <div className={`flex items-baseline gap-2 border-b border-gray-100 px-3 py-2 ${isThis ? 'bg-amber-50' : 'bg-gray-50'}`}>
                        <span className="text-sm font-bold text-gray-700">W{w.week}</span>
                        <span className="text-xs text-gray-500">
                          {md(w.days[0])}–{md(w.days[6])}
                        </span>
                        {isThis && <span className="text-xs font-semibold text-amber-700">本週</span>}
                        <span className="ml-auto text-xs text-gray-400">{w.count ? `${w.count} 場` : '無活動'}</span>
                      </div>
                      {w.segs.map(sg => {
                        const multi = sg.span > 1
                        const wdFrom = WEEK[sg.col]
                        const wdTo = WEEK[sg.col + sg.span - 1]
                        const weekend = sg.col >= 5
                        return (
                          <div key={`m-${sg.e.id}-${w.mon}`} className={`flex gap-3 border-b border-gray-50 px-3 py-2 last:border-b-0 ${sg.to < now ? 'opacity-50' : ''}`}>
                            <div className="w-12 shrink-0 text-center">
                              <div className={`text-sm font-bold leading-tight ${sg.from <= now && sg.to >= now ? 'text-amber-700' : 'text-gray-800'}`}>
                                {md(sg.from)}
                                {multi && <div className="text-xs font-semibold text-gray-500">–{md(sg.to)}</div>}
                              </div>
                              <div className={`text-xs ${weekend ? 'text-rose-500' : 'text-gray-400'}`}>
                                週{wdFrom}
                                {multi && `–${wdTo}`}
                              </div>
                            </div>
                            <div className="min-w-0 flex-1">
                              <Chip seg={sg} onOpen={setSelected} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                </div>
              )
            })}
          </>
        )}
      </main>
      {selected && <EventDetail e={selected} onClose={() => setSelected(null)} />}
      {!embedded && !shared && <RegionFooter />}
    </div>
  )
}
