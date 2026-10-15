import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function toLocalDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getUpcomingFridays(n) {
  const fridays = []
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const daysToFriday = (5 - d.getDay() + 7) % 7
  d.setDate(d.getDate() + daysToFriday)
  for (let i = 0; i < n; i++) {
    fridays.push(toLocalDateStr(d))
    d.setDate(d.getDate() + 7)
  }
  return fridays
}

const ROW_H    = 44
const ROW_BG   = '#fdf0f0'
const NOTE_BG  = '#c0392b'
const BORDER   = '#f3b4b4'
const HEADER_BG = '#1b2c5e'

// DateCell spans 2 rows; month label at top, day number vertically centred in the remaining space
function DateCell({ dateStr }) {
  const d = new Date(dateStr + 'T00:00:00')
  const monthEn = `${d.getMonth() + 1}月`
  const day = String(d.getDate()).padStart(2, '0')
  return (
    <td
      rowSpan={2}
      style={{
        width: 68, minWidth: 68,
        verticalAlign: 'top',
        padding: 0,
        border: `1px solid ${BORDER}`,
        background: '#fff',
      }}
    >
      {/* inner flex container fills the full 2-row height */}
      <div style={{ display: 'flex', flexDirection: 'column', height: ROW_H * 2 }}>
        <div style={{
          background: '#c0392b', color: '#fff',
          fontSize: 10, fontWeight: 800,
          textAlign: 'center', letterSpacing: '0.15em',
          padding: '3px 0', flexShrink: 0,
          userSelect: 'none',
        }}>
          {monthEn}
        </div>
        {/* number centred in remaining space */}
        <div style={{
          flex: 1,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{
            color: '#c0392b', fontSize: 26, fontWeight: 900,
            lineHeight: 1, userSelect: 'none',
          }}>
            {day}
          </span>
        </div>
      </div>
    </td>
  )
}

const tdBase = {
  padding: '0 2px',
  height: ROW_H,
  border: `1px solid ${BORDER}`,
  verticalAlign: 'middle',
  fontSize: 20,
}

export default function Dashboard() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const cutoff = new Date()
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() + 3)
  const cutoffStr = toLocalDateStr(cutoff)
  const fridays = getUpcomingFridays(7).filter(d => d >= cutoffStr).slice(0, 5)

  useEffect(() => {
    async function fetchData() {
      const today = toLocalDateStr(new Date())
      const endDate = fridays[fridays.length - 1]

      const [{ data: presentations }, { data: weeklySlots }] = await Promise.all([
        supabase.from('presentations')
          .select('date, slot, speaker_name, profession, topic')
          .gte('date', today).lte('date', endDate)
          .order('date').order('slot'),
        supabase.from('weekly_slots').select('*'),
      ])

      const presMap = {}
      for (const r of presentations || []) {
        if (!presMap[r.date]) presMap[r.date] = []
        presMap[r.date].push(r)
      }

      function toDateKey(raw) {
        if (!raw) return null
        const d = raw.length === 10 ? new Date(raw + 'T00:00:00') : new Date(raw)
        return toLocalDateStr(d)
      }

      // Build a map: date → { isActive, cancelReason }
      const slotMap = {}
      for (const n of weeklySlots || []) {
        const key = toDateKey(n.friday_date)
        if (!key) continue
        slotMap[key] = {
          isActive: n.is_active !== false,   // default true if column missing
          cancelReason: n.cancel_reason ?? null,
        }
      }

      setRows(fridays.map(date => ({
        date,
        slots: presMap[date] || [],
        isActive:      slotMap[date]?.isActive ?? true,
        cancelReason:  slotMap[date]?.cancelReason ?? null,
      })))
      setLoading(false)
    }
    fetchData()
  }, [])

  if (loading) return <p className="text-gray-400 text-sm">載入中…</p>

  const tableRows = rows.flatMap(({ date, slots, isActive, cancelReason }, weekIdx) => {
    const s1 = slots.find(s => s.slot === 1)
    const s2 = slots.find(s => s.slot === 2)
    const weekBorder = weekIdx === 0 ? {} : { borderTop: `3px solid ${BORDER}` }

    const tr1Style = { height: ROW_H, ...weekBorder }
    const tr2Style = { height: ROW_H }

    // Inactive week (is_active = false) → show cancel reason
    if (!isActive && !s1 && !s2) {
      return [
        <tr key={`${date}-1`} style={{ ...tr1Style, background: NOTE_BG }}>
          <DateCell dateStr={date} />
          <td colSpan={3} rowSpan={2} style={{
            ...tdBase,
            textAlign: 'center',
            border: `1px solid ${BORDER}`,
            background: NOTE_BG,
            height: 'auto',
          }}>
            <span style={{ color: '#fde047', fontSize: 26, fontWeight: 900, letterSpacing: '0.12em' }}>
              {cancelReason || '休假'}
            </span>
          </td>
        </tr>,
        <tr key={`${date}-2`} style={{ ...tr2Style, background: NOTE_BG }} />,
      ]
    }

    // Active week, no presentations → 待排程
    if (!s1 && !s2) {
      return [
        <tr key={`${date}-1`} style={{ ...tr1Style, background: ROW_BG }}>
          <DateCell dateStr={date} />
          <td colSpan={3} rowSpan={2} style={{
            ...tdBase,
            textAlign: 'center',
            color: '#d1d5db',
            fontStyle: 'italic',
            border: `1px solid ${BORDER}`,
            height: 'auto',
          }}>
            待排程
          </td>
        </tr>,
        <tr key={`${date}-2`} style={{ ...tr2Style, background: ROW_BG }} />,
      ]
    }

    // Normal week with presentations
    return [
      <tr key={`${date}-1`} style={{ ...tr1Style, background: ROW_BG }}>
        <DateCell dateStr={date} />
        {s1 ? (
          <>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>{s1.speaker_name}</td>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>{s1.profession}</td>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>
              {s1.topic || <span style={{ color: '#d1d5db', fontStyle: 'italic', fontWeight: 400 }}>市調中</span>}
            </td>
          </>
        ) : (
          <td colSpan={3} style={{ ...tdBase, border: `1px solid ${BORDER}` }} />
        )}
      </tr>,
      <tr key={`${date}-2`} style={{ ...tr2Style, background: ROW_BG }}>
        {s2 ? (
          <>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>{s2.speaker_name}</td>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>{s2.profession}</td>
            <td style={{ ...tdBase, fontWeight: 700, color: '#111827' }}>
              {s2.topic || <span style={{ color: '#d1d5db', fontStyle: 'italic', fontWeight: 400 }}>市調中</span>}
            </td>
          </>
        ) : (
          <td colSpan={3} style={{ ...tdBase, border: `1px solid ${BORDER}` }} />
        )}
      </tr>,
    ]
  })

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-sm text-gray-400 mt-0.5">五分鐘專講 · 未來 5 週排程</p>
      </div>

      <div style={{
        width: 800,
        borderRadius: 12,
        overflow: 'hidden',
        border: `2px solid ${BORDER}`,
        boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: 13 }}>
          <colgroup>
            <col style={{ width: 68 }} />
            <col style={{ width: 88 }} />
            <col style={{ width: 180 }} />
            <col />
          </colgroup>
          <thead>
            <tr style={{ background: HEADER_BG }}>
              <th style={{ color: '#fde047', fontWeight: 700, textAlign: 'center', padding: '10px 8px' }}>日期</th>
              <th style={{ color: '#fde047', fontWeight: 700, textAlign: 'left',   padding: '10px 12px' }}>主講者</th>
              <th style={{ color: '#fde047', fontWeight: 700, textAlign: 'left',   padding: '10px 12px' }}>專業別</th>
              <th style={{ color: '#fde047', fontWeight: 700, textAlign: 'left',   padding: '10px 12px' }}>主題</th>
            </tr>
          </thead>
          <tbody>
            {tableRows}
          </tbody>
        </table>
      </div>
    </div>
  )
}
