import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

// 區域分會人數統計（A、B、C 區）
// 每天填一次：沒填的分會沿用最近一次的數字，存檔時一併寫成當天紀錄

const FIELDS = [
  { key: 'joined', label: '已入會', short: '已入會', color: 'text-emerald-700' },
  { key: 'confirmed', label: '確定入會', short: '確定', color: 'text-sky-700' },
  { key: 'prospective', label: '準備加入', short: '準備', color: 'text-violet-700' },
  { key: 'at_risk', label: '三個月內可能流失', short: '可能流失', color: 'text-red-700' },
]
const ZONES = ['A', 'B', 'C']
const EMPTY = { joined: 0, confirmed: 0, prospective: 0, at_risk: 0 }

function today() {
  return new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD（本地時區）
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}

function daysBetween(from, to) {
  return Math.round((new Date(to + 'T00:00:00') - new Date(from + 'T00:00:00')) / 86400000)
}

function shortDate(d) {
  if (!d) return ''
  const [, m, day] = d.split('-')
  return `${parseInt(m)}/${parseInt(day)}`
}

function sum(rows) {
  return rows.reduce(
    (acc, r) => {
      FIELDS.forEach(f => (acc[f.key] += Number(r[f.key]) || 0))
      return acc
    },
    { ...EMPTY },
  )
}

// 某分會在某天（含）以前最近的一筆紀錄
function latestOnOrBefore(counts, chapterId, date) {
  let best = null
  for (const c of counts) {
    if (c.chapter_id !== chapterId || c.report_date > date) continue
    if (!best || c.report_date > best.report_date) best = c
  }
  return best
}

function launchLabel(ch, date) {
  if (ch.status === 'launched') return { text: '已啟動', cls: 'bg-emerald-100 text-emerald-700' }
  if (!ch.launch_date) return { text: '籌備中・啟動日未定', cls: 'bg-amber-100 text-amber-700' }
  const n = daysBetween(date, ch.launch_date)
  const when = n > 0 ? `${n} 天後啟動` : n === 0 ? '今天啟動' : `已過啟動日 ${-n} 天`
  return { text: `籌備中・${shortDate(ch.launch_date)} ${when}`, cls: 'bg-amber-100 text-amber-700' }
}

function Delta({ now, before }) {
  const d = now - before
  if (!d) return null
  return (
    <span className={`ml-1 text-xs font-semibold ${d > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
      {d > 0 ? `▲${d}` : `▼${-d}`}
    </span>
  )
}

// ---------- 小計卡 ----------
function TotalCard({ title, totals, prev, strong }) {
  return (
    <div className={`rounded-xl border p-3 ${strong ? 'border-slate-800 bg-slate-800 text-white' : 'border-gray-200 bg-white'}`}>
      <div className={`mb-2 text-sm font-bold ${strong ? 'text-white' : 'text-gray-700'}`}>{title}</div>
      <div className="grid grid-cols-4 gap-2">
        {FIELDS.map(f => (
          <div key={f.key}>
            <div className={`text-xs ${strong ? 'text-slate-300' : 'text-gray-500'}`}>{f.short}</div>
            <div className={`text-xl font-bold tabular-nums ${strong ? 'text-white' : f.color}`}>
              {totals[f.key]}
              {prev && <Delta now={totals[f.key]} before={prev[f.key]} />}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- 分會設定 ----------
function ChapterSettings({ chapters, onSaved }) {
  const [rows, setRows] = useState(chapters)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => setRows(chapters), [chapters])

  const set = (id, key, value) => setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: value } : r)))

  async function saveAll() {
    setSaving(true)
    setMsg(null)
    for (const r of rows) {
      const { error } = await supabase
        .from('region_chapters')
        .update({
          name: r.name.trim(),
          zone: r.zone || null,
          status: r.status,
          launch_date: r.launch_date || null,
        })
        .eq('id', r.id)
      if (error) {
        setSaving(false)
        return setMsg(`「${r.name}」儲存失敗：${error.message}`)
      }
    }
    setSaving(false)
    setMsg('已儲存')
    onSaved()
  }

  async function addChapter() {
    const name = newName.trim()
    if (!name) return
    const sort_order = Math.max(0, ...rows.map(r => r.sort_order || 0)) + 1
    const { error } = await supabase.from('region_chapters').insert({ name, status: 'preparing', sort_order })
    if (error) return setMsg(error.message)
    setNewName('')
    onSaved()
  }

  async function removeChapter(r) {
    if (!window.confirm(`確定刪除「${r.name}」？這個分會的所有每日紀錄也會一起刪除，無法復原。`)) return
    const { error } = await supabase.from('region_chapters').delete().eq('id', r.id)
    if (error) return setMsg(error.message)
    onSaved()
  }

  const input = 'w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400'

  return (
    <div className="space-y-3">
      {rows.map(r => (
        <div key={r.id} className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-[1.2fr_0.8fr_1fr_1.2fr_auto] sm:items-center">
          <input className={input} value={r.name} onChange={e => set(r.id, 'name', e.target.value)} aria-label="分會名稱" />
          <select className={input} value={r.zone || ''} onChange={e => set(r.id, 'zone', e.target.value)} aria-label="所屬區">
            <option value="">未分區</option>
            {ZONES.map(z => (
              <option key={z} value={z}>{z} 區</option>
            ))}
          </select>
          <select className={input} value={r.status} onChange={e => set(r.id, 'status', e.target.value)} aria-label="狀態">
            <option value="launched">已啟動</option>
            <option value="preparing">籌備中</option>
          </select>
          <input type="date" className={input} value={r.launch_date || ''} onChange={e => set(r.id, 'launch_date', e.target.value)} aria-label="啟動日" title="啟動日（空白＝未定）" />
          <button onClick={() => removeChapter(r)} className="col-span-2 text-sm text-red-600 hover:underline sm:col-span-1">刪除</button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={saveAll} disabled={saving} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? '儲存中…' : '儲存分會設定'}
        </button>
        <input className={`${input} w-40`} placeholder="新分會名稱" value={newName} onChange={e => setNewName(e.target.value)} />
        <button onClick={addChapter} className="rounded-lg border border-slate-800 px-3 py-2 text-sm font-semibold text-slate-800">新增分會</button>
        {msg && <span className="text-sm text-gray-600">{msg}</span>}
      </div>
      <p className="text-xs text-gray-500">啟動日空白代表未定。新增的分會預設為籌備中。</p>
    </div>
  )
}

// ---------- 主頁 ----------
export default function RegionStats() {
  const [chapters, setChapters] = useState([])
  const [counts, setCounts] = useState([])
  const [date, setDate] = useState(today())
  const [draft, setDraft] = useState({}) // { chapterId: { joined, ... , note } }
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)
  const [tab, setTab] = useState('daily')

  async function load() {
    setLoading(true)
    const [ch, ct] = await Promise.all([
      supabase.from('region_chapters').select('*').order('sort_order'),
      supabase.from('region_chapter_counts').select('*').order('report_date'),
    ])
    if (ch.error || ct.error) setMsg((ch.error || ct.error).message)
    setChapters(ch.data || [])
    setCounts(ct.data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  // 當天的值：有當天紀錄就用，沒有就沿用最近一次
  const effective = useMemo(() => {
    const map = {}
    chapters.forEach(ch => {
      const rec = latestOnOrBefore(counts, ch.id, date)
      map[ch.id] = {
        values: rec ? { joined: rec.joined, confirmed: rec.confirmed, prospective: rec.prospective, at_risk: rec.at_risk } : { ...EMPTY },
        note: rec?.note || '',
        from: rec?.report_date || null,
      }
    })
    return map
  }, [chapters, counts, date])

  const previous = useMemo(() => {
    const map = {}
    const prevDate = addDays(date, -1)
    chapters.forEach(ch => {
      const rec = latestOnOrBefore(counts, ch.id, prevDate)
      map[ch.id] = rec || { ...EMPTY }
    })
    return map
  }, [chapters, counts, date])

  // 換日期或重新載入時，把草稿重設成當天的值
  useEffect(() => {
    const d = {}
    chapters.forEach(ch => (d[ch.id] = { ...effective[ch.id].values, note: effective[ch.id].note }))
    setDraft(d)
  }, [effective, chapters])

  const current = id => draft[id] || { ...EMPTY, note: '' }
  const dirty = chapters.some(ch => {
    const d = draft[ch.id]
    const e = effective[ch.id]
    if (!d || !e) return false
    return FIELDS.some(f => Number(d[f.key]) !== Number(e.values[f.key])) || (d.note || '') !== (e.note || '')
  })

  function setVal(id, key, value) {
    setDraft(dr => ({ ...dr, [id]: { ...current(id), [key]: value } }))
  }

  function step(id, key, by) {
    const v = Math.max(0, (Number(current(id)[key]) || 0) + by)
    setVal(id, key, v)
  }

  async function save() {
    setSaving(true)
    setMsg(null)
    const rows = chapters.map(ch => {
      const d = current(ch.id)
      return {
        chapter_id: ch.id,
        report_date: date,
        joined: Math.max(0, parseInt(d.joined) || 0),
        confirmed: Math.max(0, parseInt(d.confirmed) || 0),
        prospective: Math.max(0, parseInt(d.prospective) || 0),
        at_risk: Math.max(0, parseInt(d.at_risk) || 0),
        note: (d.note || '').trim() || null,
        updated_at: new Date().toISOString(),
      }
    })
    const { error } = await supabase.from('region_chapter_counts').upsert(rows, { onConflict: 'chapter_id,report_date' })
    setSaving(false)
    if (error) return setMsg(`儲存失敗：${error.message}`)
    setMsg(`已儲存 ${shortDate(date)} 的數字`)
    load()
  }

  // 小計（用畫面上的數字，邊改邊看）
  const liveRows = chapters.map(ch => ({ ...ch, ...current(ch.id) }))
  const prevRows = chapters.map(ch => ({ ...ch, ...previous[ch.id] }))
  const groups = [...ZONES.map(z => ({ key: z, title: `${z} 區小計` })), { key: null, title: '未分區小計' }]
    .map(g => ({
      ...g,
      chapters: chapters.filter(ch => (ch.zone || null) === g.key),
    }))
    .filter(g => g.key !== null || g.chapters.length > 0)

  // 趨勢：有紀錄的每一天的全區總計（各分會沿用最近一次）
  const history = useMemo(() => {
    const dates = [...new Set(counts.map(c => c.report_date))].sort().reverse().slice(0, 30)
    return dates.map(d => ({
      date: d,
      totals: sum(chapters.map(ch => latestOnOrBefore(counts, ch.id, d) || EMPTY)),
    }))
  }, [counts, chapters])

  if (loading) return <Shell><p className="py-10 text-center text-gray-500">載入中…</p></Shell>

  return (
    <Shell>
      {/* 日期與頁籤 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setDate(addDays(date, -1))} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">‹ 前一天</button>
        <input type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
        <button onClick={() => setDate(addDays(date, 1))} className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">後一天 ›</button>
        {date !== today() && (
          <button onClick={() => setDate(today())} className="text-sm text-slate-600 underline">回到今天</button>
        )}
        <div className="ml-auto flex rounded-lg bg-gray-200 p-1 text-sm">
          {[
            ['daily', '每日統計'],
            ['trend', '人數變化'],
            ['settings', '分會設定'],
          ].map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 font-medium ${tab === k ? 'bg-white shadow text-slate-800' : 'text-gray-600'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && <div className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{msg}</div>}

      {tab === 'settings' && <ChapterSettings chapters={chapters} onSaved={load} />}

      {tab === 'trend' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 text-gray-600">
              <tr>
                <th className="px-3 py-2 text-left">日期</th>
                {FIELDS.map(f => (
                  <th key={f.key} className="px-3 py-2 text-right">{f.short}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">還沒有任何紀錄</td></tr>
              )}
              {history.map((h, i) => (
                <tr key={h.date} className="border-t border-gray-100">
                  <td className="px-3 py-2">{shortDate(h.date)}</td>
                  {FIELDS.map(f => (
                    <td key={f.key} className={`px-3 py-2 text-right tabular-nums ${f.color}`}>
                      {h.totals[f.key]}
                      {history[i + 1] && <Delta now={h.totals[f.key]} before={history[i + 1].totals[f.key]} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 text-xs text-gray-500">全區總計，最近 30 個有紀錄的日子；箭頭是和上一個紀錄日相比。</p>
        </div>
      )}

      {tab === 'daily' && (
        <>
          {/* 各分會 */}
          <div className="space-y-5">
            {groups.map(g => (
              <section key={g.key ?? 'none'}>
                <h2 className="mb-2 text-sm font-bold text-gray-600">{g.key ? `${g.key} 區` : '未分區（到「分會設定」指定 A／B／C 區）'}</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {g.chapters.map(ch => {
                    const d = current(ch.id)
                    const eff = effective[ch.id]
                    const carried = eff.from && eff.from !== date
                    const tag = launchLabel(ch, date)
                    return (
                      <div key={ch.id} className="rounded-xl border border-gray-200 bg-white p-3">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="font-bold text-gray-800">{ch.name}</span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tag.cls}`}>{tag.text}</span>
                          <span className="ml-auto text-xs text-gray-400">
                            {!eff.from ? '尚無紀錄' : carried ? `沿用 ${shortDate(eff.from)}` : '今天已填'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {FIELDS.map(f => (
                            <div key={f.key}>
                              <label className="block text-xs text-gray-500">
                                {f.label}
                                <Delta now={Number(d[f.key]) || 0} before={previous[ch.id][f.key]} />
                              </label>
                              <div className="mt-1 flex items-center">
                                <button type="button" onClick={() => step(ch.id, f.key, -1)} className="h-9 w-8 rounded-l-lg border border-gray-300 bg-gray-50 text-gray-600" aria-label={`${ch.name}${f.label}減一`}>−</button>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min="0"
                                  value={d[f.key]}
                                  onChange={e => setVal(ch.id, f.key, e.target.value)}
                                  className={`h-9 w-full min-w-0 border-y border-gray-300 text-center font-semibold tabular-nums focus:outline-none ${f.color}`}
                                  aria-label={`${ch.name}${f.label}`}
                                />
                                <button type="button" onClick={() => step(ch.id, f.key, 1)} className="h-9 w-8 rounded-r-lg border border-gray-300 bg-gray-50 text-gray-600" aria-label={`${ch.name}${f.label}加一`}>+</button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <input
                          value={d.note || ''}
                          onChange={e => setVal(ch.id, 'note', e.target.value)}
                          placeholder="備註（例：2 位確定入會待繳費）"
                          className="mt-2 w-full rounded-lg border border-gray-200 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
                        />
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* 加總 */}
          <h2 className="mb-2 mt-6 text-sm font-bold text-gray-600">加總（箭頭是和前一天相比）</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {groups.map(g => (
              <TotalCard
                key={g.key ?? 'none'}
                title={g.title}
                totals={sum(liveRows.filter(r => (r.zone || null) === g.key))}
                prev={sum(prevRows.filter(r => (r.zone || null) === g.key))}
              />
            ))}
            <div className="md:col-span-2">
              <TotalCard title={`全區總計（${chapters.length} 個分會）`} totals={sum(liveRows)} prev={sum(prevRows)} strong />
            </div>
          </div>

          {/* 儲存列 */}
          <div className="sticky bottom-0 mt-4 -mx-4 flex items-center gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur">
            <span className="text-sm text-gray-600">{dirty ? '有尚未儲存的變更' : `${shortDate(date)} 的數字`}</span>
            <button onClick={save} disabled={saving} className="ml-auto rounded-lg bg-slate-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? '儲存中…' : `儲存 ${shortDate(date)}`}
            </button>
          </div>
        </>
      )}
    </Shell>
  )
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-slate-800 text-white shadow">
        <div className="mx-auto max-w-5xl px-4 py-3">
          <div className="text-lg font-bold tracking-wide">區域分會人數統計</div>
          <div className="text-xs text-slate-300">A・B・C 區｜已入會・確定入會・準備加入・三個月內可能流失</div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-5">{children}</main>
    </div>
  )
}
