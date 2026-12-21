// 區域統計共用：欄位定義與計算

export const FIELDS = [
  { key: 'joined', label: '已入會', short: '已入會', en: 'Members', color: 'text-emerald-700' },
  { key: 'confirmed', label: '確定入會', short: '確定', en: 'Confirmed', color: 'text-sky-700' },
  { key: 'prospective', label: '準備加入', short: '準備', en: 'Prospects', color: 'text-violet-700' },
  { key: 'at_risk', label: '三個月內可能流失', short: '可能流失', en: 'At Risk (3 mo)', color: 'text-red-700' },
]
export const ZONES = ['A', 'B', 'C']
export const EMPTY = { joined: 0, confirmed: 0, prospective: 0, at_risk: 0 }

export function today() {
  return new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD（本地時區）
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}

export function daysBetween(from, to) {
  return Math.round((new Date(to + 'T00:00:00') - new Date(from + 'T00:00:00')) / 86400000)
}

export function shortDate(d) {
  if (!d) return ''
  const [, m, day] = d.split('-')
  return `${parseInt(m)}/${parseInt(day)}`
}

export function sum(rows) {
  return rows.reduce(
    (acc, r) => {
      FIELDS.forEach(f => (acc[f.key] += Number(r[f.key]) || 0))
      return acc
    },
    { ...EMPTY },
  )
}

// 某分會在某天（含）以前最近的一筆紀錄
export function latestOnOrBefore(counts, chapterId, date) {
  let best = null
  for (const c of counts) {
    if (c.chapter_id !== chapterId || c.report_date > date) continue
    if (!best || c.report_date > best.report_date) best = c
  }
  return best
}

export function launchLabel(ch, date) {
  if (ch.status === 'launched') return { text: '已啟動', cls: 'bg-emerald-100 text-emerald-700' }
  if (!ch.launch_date) return { text: '籌備中・啟動日未定', cls: 'bg-amber-100 text-amber-700' }
  const n = daysBetween(date, ch.launch_date)
  const when = n > 0 ? `${n} 天後啟動` : n === 0 ? '今天啟動' : `已過啟動日 ${-n} 天`
  return { text: `籌備中・${shortDate(ch.launch_date)} ${when}`, cls: 'bg-amber-100 text-amber-700' }
}

export function Delta({ now, before }) {
  const d = now - before
  if (!d) return null
  return (
    <span className={`ml-1 text-xs font-semibold ${d > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
      {d > 0 ? `▲${d}` : `▼${-d}`}
    </span>
  )
}

// ---------- 小計卡 ----------

// 分會名稱：中文＋英文（英文可空白）
export function ChapterName({ ch, className = '' }) {
  return (
    <span className={className}>
      {ch.name}
      {ch.name_en && <span className="ml-1.5 text-xs font-normal text-gray-500">{ch.name_en}</span>}
    </span>
  )
}
