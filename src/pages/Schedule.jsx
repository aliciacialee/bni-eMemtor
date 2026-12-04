import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
  })
}

function toLocalDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getUpcomingFridays(weeksAhead = 26) {
  const fridays = []
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const daysToFriday = (5 - d.getDay() + 7) % 7
  d.setDate(d.getDate() + daysToFriday)
  for (let i = 0; i < weeksAhead; i++) {
    fridays.push(toLocalDateStr(d))
    d.setDate(d.getDate() + 7)
  }
  return fridays
}

function SuggestionBadge({ member }) {
  const never = member.lastDate === null
  const days = member.daysSince
  const scheduled = member.isScheduled
  return (
    <div className={`border rounded-lg px-3 py-2 flex-shrink-0 w-36 shadow-sm ${scheduled ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-200'}`}>
      <div className="font-medium text-sm text-gray-800 truncate">{member.name}</div>
      <div className="text-xs text-gray-400 truncate">{member.profession}</div>
      <div className={`text-xs mt-1 font-semibold ${scheduled ? 'text-blue-400' : never ? 'text-red-500' : days > 180 ? 'text-orange-500' : 'text-gray-400'}`}>
        {scheduled ? '已排程' : never ? '從未專講' : `${days} 天前`}
      </div>
    </div>
  )
}

function NoteModal({ date, initialNote, onClose, onSaved }) {
  const [note, setNote] = useState(initialNote || '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!note.trim()) return
    setSaving(true)
    const { error } = await supabase
      .from('weekly_slots')
      .upsert({ friday_date: date, cancel_reason: note.trim(), is_active: false }, { onConflict: 'friday_date' })
    setSaving(false)
    if (error) { console.error('備注儲存失敗:', error); return }
    onSaved()
    onClose()
  }

  async function handleDelete() {
    await supabase.from('weekly_slots').update({ cancel_reason: null, is_active: true }).eq('friday_date', date)
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-1">週備注</h2>
        <p className="text-sm text-gray-400 mb-4">{formatDate(date)}</p>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="例：中秋節、國慶日、新春休假、特別活動…"
          rows={3}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none"
        />
        <div className="flex gap-2 mt-3">
          <button onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
            取消
          </button>
          {initialNote && (
            <button onClick={handleDelete}
              className="px-4 py-2 border border-red-200 text-red-500 rounded-lg text-sm hover:bg-red-50">
              刪除
            </button>
          )}
          <button onClick={handleSave} disabled={saving || !note.trim()}
            className="flex-1 px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-50">
            {saving ? '儲存中…' : '儲存'}
          </button>
        </div>
      </div>
    </div>
  )
}

function ScheduleModal({ members, initialDate, lockDate, editIds, editSlots, onClose, onSaved }) {
  const isEdit = !!(editIds?.length > 0)

  const [date, setDate] = useState(initialDate || '')
  const [slots, setSlots] = useState([
    { speaker_name: editSlots?.[0]?.speaker_name || '', profession: editSlots?.[0]?.profession || '', topic: editSlots?.[0]?.topic || '', referral_target: editSlots?.[0]?.referral_target || '', introducer: editSlots?.[0]?.introducer || '' },
    { speaker_name: editSlots?.[1]?.speaker_name || '', profession: editSlots?.[1]?.profession || '', topic: editSlots?.[1]?.topic || '', referral_target: editSlots?.[1]?.referral_target || '', introducer: editSlots?.[1]?.introducer || '' },
  ])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function handleSelectMember(idx, name) {
    const m = members.find(m => m.name === name)
    setSlots(prev => prev.map((s, i) =>
      i === idx ? { ...s, speaker_name: m?.name || '', profession: m?.profession || '' } : s
    ))
  }

  async function handleSave() {
    if (!date) { setError('請選擇日期'); return }
    if (!slots[0].speaker_name && !slots[1].speaker_name) { setError('至少填入一位講者'); return }
    if (slots[0].speaker_name && slots[0].speaker_name === slots[1].speaker_name) {
      setError('兩位講者不能相同'); return
    }

    setSaving(true)
    setError(null)

    if (isEdit && editIds?.length > 0) {
      const { error: delErr } = await supabase.from('presentations').delete().in('id', editIds)
      if (delErr) { setError(delErr.message); setSaving(false); return }
    }

    const rows = slots
      .map((s, i) => {
        if (!s.speaker_name) return null
        const member = members.find(m => m.name === s.speaker_name)
        return {
          date,
          slot: i + 1,
          member_id: member?.id ?? null,
          speaker_name: s.speaker_name,
          profession: s.profession,
          topic: s.topic.trim() || null,
          referral_target: s.referral_target.trim() || null,
          introducer: s.introducer.trim() || null,
        }
      })
      .filter(Boolean)

    const { error: insErr } = await supabase.from('presentations').insert(rows)
    setSaving(false)
    if (insErr) { setError(insErr.message); return }
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">
          {isEdit ? '編輯排程' : '新增排程'}
        </h2>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">會議日期 *</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            disabled={lockDate}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 disabled:bg-gray-50 disabled:text-gray-400"
          />
        </div>

        {[0, 1].map(i => (
          <div key={i} className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="text-sm font-semibold text-gray-600 mb-2">第 {i + 1} 位講者</div>
            <select
              value={slots[i].speaker_name}
              onChange={e => handleSelectMember(i, e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 mb-2 bg-white"
            >
              <option value="">— 選擇會員（選填）—</option>
              {members.map(m => (
                <option key={m.id} value={m.name}>
                  {m.name}（{m.profession}）
                  {m.lastDate ? ` · ${m.daysSince} 天前` : ' · 從未專講'}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="主題（選填，可後補）"
              value={slots[i].topic}
              onChange={e => setSlots(prev => prev.map((s, j) => j === i ? { ...s, topic: e.target.value } : s))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 mb-2"
            />
            <textarea
              placeholder="引薦對象（選填，例：診所負責人、家長…）"
              value={slots[i].referral_target}
              onChange={e => setSlots(prev => prev.map((s, j) => j === i ? { ...s, referral_target: e.target.value } : s))}
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none mb-2"
            />
            <input
              type="text"
              placeholder="引言人（選填）"
              value={slots[i].introducer}
              onChange={e => setSlots(prev => prev.map((s, j) => j === i ? { ...s, introducer: e.target.value } : s))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          </div>
        ))}

        {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
            取消
          </button>
          <button type="button" onClick={handleSave} disabled={saving}
            className="flex-1 px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-50">
            {saving ? '儲存中…' : '儲存'}
          </button>
        </div>
      </div>
    </div>
  )
}

function buildInviteMessage(name, dateStr) {
  const [y, m, d] = dateStr.split('-')
  return `哈囉～ ${name}\n想邀請你在${y}/${parseInt(m)}/${parseInt(d)} 來做五分鐘主題專講\n這個時間上你方便嗎？`
}

function generateCopyText(date, s1, s2) {
  const [, month, day] = date.split('-')
  const dateStr = `${parseInt(month)}/${parseInt(day)}`

  let text = `💎新太洋邁向鈦金💎\n`
  text += `日期：${dateStr}（五）\n`
  text += `時間：上午06:30 進入Zoom會議室\n\n`
  text += `🎤本週5分鐘演講:  \n`
  if (s1) {
    text += `🎙️主講人：${s1.speaker_name}- ${s1.profession}\n`
    text += `    主    題：${s1.topic || '（待補）'}\n`
  }
  if (s2) {
    text += `🎙️主講人：${s2.speaker_name}- ${s2.profession}\n`
    text += `    主    題：${s2.topic || '（待補）'}\n`
  }
  text += `\n請每位夥伴全力支援邀約來賓\n`
  if (s1) text += `✅ ${s1.referral_target || ''}\n`
  if (s2) text += `✅ ${s2.referral_target || ''}\n`
  text += `\n來賓姓名/專業代表/引薦人（熟悉度/入會機率/組別)\n`
  text += `熟悉度/入會機率（ 1-5，5最大）\n`
  text += `01.\n02.\n03.\n04. \n05.\n06.\n`
  text += `第一組：\n第二組：\n第三組：\n第四組：\n第五組：`
  return text
}

export default function Schedule() {
  const [scheduledMap, setScheduledMap] = useState({})
  const [notesMap, setNotesMap] = useState({})
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [noteModal, setNoteModal] = useState(null) // { date, note }
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [copiedDate, setCopiedDate] = useState(null)
  const [copiedInvite, setCopiedInvite] = useState(null) // `${date}-${slot}`

  async function handleCopyInvite(date, name, slot) {
    await navigator.clipboard.writeText(buildInviteMessage(name, date))
    const key = `${date}-${slot}`
    setCopiedInvite(key)
    setTimeout(() => setCopiedInvite(null), 2000)
  }

  const fridays = getUpcomingFridays(26)

  async function handleCopy(date, s1, s2) {
    const text = generateCopyText(date, s1, s2)
    await navigator.clipboard.writeText(text)
    setCopiedDate(date)
    setTimeout(() => setCopiedDate(null), 2000)
  }

  async function fetchData() {
    setLoading(true)
    const today = toLocalDateStr(new Date())

    const [
      { data: futureRows },
      { data: membersData },
      { data: pastRows },
      { data: notesRows },
    ] = await Promise.all([
      supabase.from('presentations')
        .select('id, date, slot, member_id, speaker_name, profession, topic, referral_target, introducer')
        .gte('date', today).order('date').order('slot').limit(300),
      supabase.from('members').select('id, name, profession').eq('status', 'active').order('name'),
      supabase.from('presentations').select('member_id, speaker_name, date').lt('date', today).order('date'),
      supabase.from('weekly_slots').select('*'),
    ])

    // Group future presentation rows by date
    const map = {}
    const scheduledMemberIds = new Set()
    const scheduledMemberNames = new Set()
    for (const r of futureRows || []) {
      if (!map[r.date]) map[r.date] = []
      map[r.date].push(r)
      if (r.member_id) scheduledMemberIds.add(r.member_id)
      if (r.speaker_name) scheduledMemberNames.add(r.speaker_name)
    }
    setScheduledMap(map)

    // Notes map — robust date key to handle date-only or timestamptz from Supabase
    function toDateKey(raw) {
      if (!raw) return null
      const d = raw.length === 10
        ? new Date(raw + 'T00:00:00')
        : new Date(raw)
      return toLocalDateStr(d)
    }
    const nmap = {}
    for (const n of notesRows || []) {
      const reason = n.cancel_reason
      const key = toDateKey(n.friday_date)
      if (reason && key) nmap[key] = reason
    }
    setNotesMap(nmap)

    // Build last-presentation maps
    const lastById = {}
    const lastByName = {}
    for (const r of pastRows || []) {
      if (r.member_id && (!lastById[r.member_id] || r.date > lastById[r.member_id])) {
        lastById[r.member_id] = r.date
      }
      if (!lastByName[r.speaker_name] || r.date > lastByName[r.speaker_name]) {
        lastByName[r.speaker_name] = r.date
      }
    }

    const enriched = (membersData || []).map(m => {
      const lastDate = lastById[m.id] || lastByName[m.name] || null
      const isScheduled = scheduledMemberIds.has(m.id) || scheduledMemberNames.has(m.name)
      return {
        ...m,
        lastDate,
        daysSince: lastDate
          ? Math.floor((new Date() - new Date(lastDate + 'T00:00:00')) / 86400000)
          : null,
        isScheduled,
      }
    })
    enriched.sort((a, b) => {
      if (a.isScheduled !== b.isScheduled) return a.isScheduled ? 1 : -1
      if (a.daysSince === null && b.daysSince === null) return a.name.localeCompare(b.name)
      if (a.daysSince === null) return -1
      if (b.daysSince === null) return 1
      return b.daysSince - a.daysSince
    })
    setSuggestions(enriched)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  async function handleDelete(date, ids) {
    await supabase.from('presentations').delete().in('id', ids)
    setDeleteTarget(null)
    fetchData()
  }

  function openEdit(date, slots) {
    setModal({
      initialDate: date,
      lockDate: true,
      editIds: slots.map(s => s.id),
      editSlots: [
        slots.find(s => s.slot === 1) || null,
        slots.find(s => s.slot === 2) || null,
      ],
    })
  }

  function openAdd(prefillDate) {
    setModal({ initialDate: prefillDate || '', lockDate: false, editIds: [], editSlots: null })
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">排程管理</h1>
        <button
          onClick={() => openAdd()}
          className="px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800"
        >
          ＋ 新增排程
        </button>
      </div>

      {/* Suggestion panel */}
      {!loading && suggestions.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">
            排程建議（依最久未講排序）
          </p>
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-2" style={{ width: 'max-content' }}>
              {suggestions.map(m => (
                <SuggestionBadge key={m.id} member={m} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Schedule table */}
      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">日期</th>
                <th className="px-4 py-3 font-medium">第一位</th>
                <th className="px-4 py-3 font-normal text-gray-400">主題</th>
                <th className="px-4 py-3 font-medium">第二位</th>
                <th className="px-4 py-3 font-normal text-gray-400">主題</th>
                <th className="px-4 py-3 font-normal text-gray-400">引言人</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {fridays.map(date => {
                const slots = scheduledMap[date] || []
                const note = notesMap[date] || null
                const isEmpty = slots.length === 0
                const s1 = slots.find(s => s.slot === 1)
                const s2 = slots.find(s => s.slot === 2)
                const ids = slots.map(s => s.id)

                // Note row (no presentations, has note)
                if (isEmpty && note) {
                  return (
                    <tr key={date} className="bg-amber-50 border-l-4 border-amber-400 hover:bg-amber-100">
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(date)}</td>
                      <td colSpan={5} className="px-4 py-3 text-amber-800 font-semibold">
                        {note}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button onClick={() => setNoteModal({ date, note })}
                            className="text-amber-600 hover:text-amber-800 text-xs">編輯備注</button>
                          <button onClick={() => openAdd(date)}
                            className="text-red-600 hover:text-red-800 text-xs">新增排程</button>
                        </div>
                      </td>
                    </tr>
                  )
                }

                // Empty row (no presentations, no note)
                if (isEmpty) {
                  return (
                    <tr key={date} className="hover:bg-gray-50 opacity-50">
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(date)}</td>
                      <td className="px-4 py-3"><span className="text-gray-300">—</span></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"><span className="text-gray-300">—</span></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3"></td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button onClick={() => openAdd(date)}
                            className="text-red-600 hover:text-red-800 text-xs font-medium">新增</button>
                          <button onClick={() => setNoteModal({ date, note: '' })}
                            className="text-gray-400 hover:text-gray-600 text-xs">備注</button>
                        </div>
                      </td>
                    </tr>
                  )
                }

                // Scheduled row
                return (
                  <tr key={date} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(date)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <div className="font-medium text-gray-800">{s1?.speaker_name || <span className="text-gray-300">—</span>}</div>
                        {s1 && !s1.topic && (
                          <button
                            onClick={() => handleCopyInvite(date, s1.speaker_name, 1)}
                            title="複製邀請訊息"
                            className={`text-xs px-1.5 py-0.5 rounded transition-colors flex-shrink-0 ${copiedInvite === date + '-1' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400 hover:bg-blue-50 hover:text-blue-600'}`}
                          >
                            {copiedInvite === date + '-1' ? '✓' : '邀'}
                          </button>
                        )}
                      </div>
                      {s1?.referral_target && <div className="text-xs text-indigo-600 mt-0.5 whitespace-pre-wrap">{s1.referral_target}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {s1?.topic || <span className="text-xs text-gray-300">{s1 ? '待補' : ''}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <div className="font-medium text-gray-800">{s2?.speaker_name || <span className="text-gray-300">—</span>}</div>
                        {s2 && !s2.topic && (
                          <button
                            onClick={() => handleCopyInvite(date, s2.speaker_name, 2)}
                            title="複製邀請訊息"
                            className={`text-xs px-1.5 py-0.5 rounded transition-colors flex-shrink-0 ${copiedInvite === date + '-2' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400 hover:bg-blue-50 hover:text-blue-600'}`}
                          >
                            {copiedInvite === date + '-2' ? '✓' : '邀'}
                          </button>
                        )}
                      </div>
                      {s2?.referral_target && <div className="text-xs text-indigo-600 mt-0.5 whitespace-pre-wrap">{s2.referral_target}</div>}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {s2?.topic || <span className="text-xs text-gray-300">{s2 ? '待補' : ''}</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {s1?.introducer && <div className="text-xs">{s1.introducer}</div>}
                      {s2?.introducer && <div className="text-xs mt-0.5">{s2.introducer}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={() => handleCopy(date, s1, s2)}
                          className={`text-xs font-medium px-2 py-0.5 rounded transition-colors ${copiedDate === date ? 'bg-green-100 text-green-700' : 'text-gray-500 hover:text-gray-800'}`}
                        >
                          {copiedDate === date ? '已複製！' : '複製'}
                        </button>
                        <button onClick={() => openEdit(date, slots)}
                          className="text-blue-600 hover:text-blue-800 text-xs">編輯</button>
                        <button onClick={() => setDeleteTarget({ date, ids })}
                          className="text-red-500 hover:text-red-700 text-xs">刪除</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit modal */}
      {modal && (
        <ScheduleModal
          members={suggestions}
          initialDate={modal.initialDate}
          lockDate={modal.lockDate}
          editIds={modal.editIds}
          editSlots={modal.editSlots}
          onClose={() => setModal(null)}
          onSaved={fetchData}
        />
      )}

      {/* Note modal */}
      {noteModal && (
        <NoteModal
          date={noteModal.date}
          initialNote={noteModal.note}
          onClose={() => setNoteModal(null)}
          onSaved={fetchData}
        />
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-2">確認刪除</h2>
            <p className="text-gray-600 text-sm mb-4">
              確定要刪除 <strong>{formatDate(deleteTarget.date)}</strong> 的排程？此操作無法復原。
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteTarget(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                取消
              </button>
              <button onClick={() => handleDelete(deleteTarget.date, deleteTarget.ids)}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700">
                確認刪除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
