import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

// 與會員管理頁相同的產業鏈代碼
const CHAINS = [
  { code: 'I', name: '美麗心靈' },
  { code: 'E', name: '守護健康' },
  { code: 'A', name: '幸福人生' },
  { code: 'B', name: '房地產' },
  { code: 'G', name: '設計工程' },
  { code: 'C', name: '財富金融' },
  { code: 'D', name: '企業服務' },
  { code: 'F', name: '餐飲食品' },
  { code: 'H', name: '行銷活動' },
]
const CHAIN_MAP = Object.fromEntries(CHAINS.map(c => [c.code, c.name]))

// 入會流程：依階段分組，key 存進資料庫，請勿任意更改既有 key
const PHASES = [
  {
    name: '入會審核',
    steps: [
      { key: 'interview', label: '副主席與委員會訪談' },
      { key: 'profession_confirm', label: '區董確認行業別' },
      { key: 'committee_vote', label: '委員會投票' },
      { key: 'fee_notice', label: '秘財通知繳費' },
    ],
  },
  {
    name: '入會準備',
    steps: [
      { key: 'mentor_invite', label: '邀請導師，並邀請導師入群' },
      { key: 'golden72', label: '進行黃金 72 小時' },
    ],
  },
  {
    name: '入會宣誓',
    steps: [
      { key: 'oath', label: '入會宣誓', note: '勾選後同步到會員管理，入會日 = 宣誓日' },
      { key: 'groups_invite', label: '主席邀請會員進入各交流群組' },
      { key: 'reserve_fund', label: '秘財通知會員繳交分會公積金' },
    ],
  },
  {
    name: '導師培訓',
    steps: [
      { key: 'mentor_w12', label: '導師培訓 第 1–2 週' },
      { key: 'mentor_w34', label: '導師培訓 第 3–4 週' },
      { key: 'mentor_w56', label: '導師培訓 第 5–6 週' },
      { key: 'mentor_w78', label: '導師培訓 第 7–8 週' },
    ],
  },
  {
    name: '五表審核',
    steps: [
      { key: 'five_forms', label: '會員五表逐項完成' },
      { key: 'review_head_mentor', label: '五表通過總導師審核' },
      { key: 'review_secretary', label: '通過秘財審核' },
      { key: 'review_vp', label: '通過副主席審核' },
      { key: 'review_president', label: '通過主席審核' },
    ],
  },
  {
    name: '出村',
    steps: [{ key: 'graduation', label: '公告出村', note: '勾選後此人流程完成，會員管理同步標記已出村' }],
  },
]
const ALL_STEPS = PHASES.flatMap((p, pi) => p.steps.map(s => ({ ...s, phase: p.name, phaseIndex: pi })))
const TOTAL = ALL_STEPS.length
const PHASE_COLORS = [
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-red-100 text-red-700',
  'bg-amber-100 text-amber-700',
  'bg-teal-100 text-teal-700',
  'bg-green-100 text-green-700',
]

function today() {
  return new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD（本地時區）
}

function addYears(dateStr, n) {
  const [y, m, d] = dateStr.split('-')
  return `${parseInt(y) + n}-${m}-${d}`
}

function daysSince(dateStr) {
  return Math.floor((new Date(today() + 'T00:00:00') - new Date(dateStr + 'T00:00:00')) / 86400000)
}

function shortDate(d) {
  if (!d) return ''
  const [, m, day] = d.split('-')
  return `${parseInt(m)}/${parseInt(day)}`
}

// 目前進度：第一個還沒完成的步驟
function progressOf(o) {
  const steps = o.steps || {}
  const done = ALL_STEPS.filter(s => steps[s.key]).length
  const current = ALL_STEPS.find(s => !steps[s.key]) || null
  const dates = Object.values(steps).filter(Boolean).sort()
  const lastDate = dates[dates.length - 1] || (o.created_at ? o.created_at.slice(0, 10) : today())
  return { done, current, lastDate }
}

// 讀取最新的 steps 再只改一個 key，避免多人同時操作時互相覆蓋
async function setStep(id, key, value, extra = {}) {
  const { data, error } = await supabase.from('onboardings').select('steps').eq('id', id).single()
  if (error) return error
  const steps = { ...(data.steps || {}) }
  if (value) steps[key] = value
  else delete steps[key]
  const { error: err } = await supabase.from('onboardings').update({ steps, ...extra }).eq('id', id)
  return err
}

async function nextChainNumber(code) {
  const { data } = await supabase
    .from('members')
    .select('chain_number')
    .eq('chain_code', code)
    .eq('status', 'active')
    .order('chain_number', { ascending: false })
    .limit(1)
  return data?.[0]?.chain_number ? data[0].chain_number + 1 : 1
}

// ---------- 新增 / 編輯候選人 ----------
function CandidateModal({ candidate, onClose, onSaved }) {
  const isEdit = !!candidate
  const [form, setForm] = useState({
    name: candidate?.name ?? '',
    profession: candidate?.profession ?? '',
    chain_code: candidate?.chain_code ?? '',
    mentor: candidate?.mentor ?? '',
    notes: candidate?.notes ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const set = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const payload = {
      name: form.name.trim(),
      profession: form.profession.trim(),
      chain_code: form.chain_code || null,
      mentor: form.mentor.trim() || null,
      notes: form.notes.trim() || null,
    }
    const { error } = isEdit
      ? await supabase.from('onboardings').update(payload).eq('id', candidate.id)
      : await supabase.from('onboardings').insert(payload)
    setSaving(false)
    if (error) return setError(error.message)
    onSaved()
    onClose()
  }

  async function handleStatus(status) {
    const msg = status === 'cancelled'
      ? `確定中止「${candidate.name}」的入會流程？之後可在「已中止」裡恢復。`
      : `恢復「${candidate.name}」的入會流程？`
    if (!window.confirm(msg)) return
    const { error } = await supabase.from('onboardings').update({ status }).eq('id', candidate.id)
    if (error) return setError(error.message)
    onSaved()
    onClose()
  }

  async function handleDelete() {
    const extra = candidate.member_id ? '\n（已同步到會員管理的資料不會被刪除）' : ''
    if (!window.confirm(`確定永久刪除「${candidate.name}」的入會流程紀錄？此動作無法復原。${extra}`)) return
    const { error } = await supabase.from('onboardings').delete().eq('id', candidate.id)
    if (error) return setError(error.message)
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">{isEdit ? '編輯新會員資料' : '新增新會員'}</h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input label="姓名 *" name="name" value={form.name} onChange={set} required />
          <Input label="行業別 *" name="profession" value={form.profession} onChange={set} required placeholder="例：室內設計" />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">產業鏈</label>
            <select
              name="chain_code"
              value={form.chain_code}
              onChange={set}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              <option value="">候補（尚未確定）</option>
              {CHAINS.map(c => (
                <option key={c.code} value={c.code}>{c.code} {c.name}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 mt-1">編號不用填，宣誓同步到會員管理時會自動接在該產業鏈最後一號</p>
          </div>
          <Input label="導師" name="mentor" value={form.mentor} onChange={set} placeholder="選填，邀請導師後再填也可以" />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">備註</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={set}
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
              取消
            </button>
            <button type="submit" disabled={saving} className="flex-1 px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-50">
              {saving ? '儲存中…' : '儲存'}
            </button>
          </div>
          {isEdit && (
            <div className="flex justify-between pt-2 border-t border-gray-100 text-xs">
              {candidate.status === 'cancelled' ? (
                <button type="button" onClick={() => handleStatus('in_progress')} className="text-blue-600 hover:text-blue-800">恢復流程</button>
              ) : candidate.status === 'in_progress' ? (
                <button type="button" onClick={() => handleStatus('cancelled')} className="text-gray-500 hover:text-gray-700">中止流程</button>
              ) : <span />}
              <button type="button" onClick={handleDelete} className="text-red-500 hover:text-red-700">刪除紀錄</button>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}

function Input({ label, name, value, onChange, type = 'text', required, placeholder }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
      />
    </div>
  )
}

// ---------- 入會宣誓：同步到會員管理 ----------
function OathModal({ candidate, onClose, onSaved }) {
  const [oathDate, setOathDate] = useState(today())
  const [renewalDate, setRenewalDate] = useState(addYears(today(), 1))
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const relinking = !!candidate.member_id

  function changeOath(v) {
    setOathDate(v)
    if (v) setRenewalDate(addYears(v, 1))
  }

  async function handleConfirm() {
    setSaving(true)
    setError(null)
    let memberId = candidate.member_id

    if (memberId) {
      // 之前已同步過（例如取消勾選後重勾）：只更新入會日與續約日
      const { error } = await supabase.from('members').update({ join_date: oathDate, renewal_date: renewalDate }).eq('id', memberId)
      if (error) { setSaving(false); return setError(error.message) }
    } else {
      const chainNumber = candidate.chain_code ? await nextChainNumber(candidate.chain_code) : null
      const { data, error } = await supabase
        .from('members')
        .insert({
          name: candidate.name,
          profession: candidate.profession,
          join_date: oathDate,
          renewal_date: renewalDate,
          phone: phone.trim() || null,
          status: 'active',
          chain_code: candidate.chain_code || null,
          chain_number: chainNumber,
        })
        .select('id')
        .single()
      if (error) { setSaving(false); return setError(error.message) }
      memberId = data.id
    }

    const err = await setStep(candidate.id, 'oath', oathDate, { oath_date: oathDate, member_id: memberId })
    setSaving(false)
    if (err) return setError(err.message)
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-1">入會宣誓完成</h2>
        <p className="text-sm text-gray-500 mb-4">
          {relinking
            ? `「${candidate.name}」已在會員管理裡，這次只會更新入會日與續約日。`
            : `「${candidate.name}」會同步新增到會員管理，狀態為在籍。`}
        </p>
        <div className="space-y-3">
          <Input label="宣誓日（= 入會日）" name="oath" type="date" value={oathDate} onChange={e => changeOath(e.target.value)} required />
          <Input label="續約日" name="renewal" type="date" value={renewalDate} onChange={e => setRenewalDate(e.target.value)} required />
          {!relinking && (
            <Input label="電話" name="phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="選填" />
          )}
          <div className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 space-y-0.5">
            <div>姓名：{candidate.name}　行業別：{candidate.profession}</div>
            <div>
              產業鏈：{candidate.chain_code
                ? `${candidate.chain_code} ${CHAIN_MAP[candidate.chain_code]}（自動接最後一號）`
                : '候補，未分配（之後可到會員管理設定）'}
            </div>
          </div>
        </div>
        {error && <p className="text-red-600 text-sm mt-3">{error}</p>}
        <div className="flex gap-2 pt-4">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">取消</button>
          <button
            onClick={handleConfirm}
            disabled={saving || !oathDate || !renewalDate}
            className="flex-1 px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-50"
          >
            {saving ? '同步中…' : relinking ? '確認' : '確認並加入會員管理'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------- 單一新會員卡片 ----------
function CandidateCard({ o, expanded, onToggle, onEdit, onOath, onChanged }) {
  const { done, current, lastDate } = progressOf(o)
  const steps = o.steps || {}
  const [busy, setBusy] = useState(null)
  const stay = daysSince(lastDate)

  async function toggle(step) {
    const checked = !!steps[step.key]

    if (step.key === 'oath' && !checked) return onOath(o)
    if (step.key === 'oath' && checked) {
      if (!window.confirm('取消勾選入會宣誓？\n已同步到會員管理的資料會保留，不會被刪除。')) return
      setBusy(step.key)
      await setStep(o.id, 'oath', null, { oath_date: null })
      setBusy(null)
      return onChanged()
    }

    if (step.key === 'graduation' && !checked) {
      const missing = ALL_STEPS.filter(s => s.key !== 'graduation' && !steps[s.key])
      if (missing.length > 0 && !window.confirm(`還有 ${missing.length} 個步驟沒勾：\n${missing.map(s => '・' + s.label).join('\n')}\n\n仍要公告出村並結束流程嗎？`)) return
      setBusy(step.key)
      const d = today()
      await setStep(o.id, 'graduation', d, { status: 'completed', completed_at: d })
      if (o.member_id) await supabase.from('members').update({ is_graduated: true }).eq('id', o.member_id)
      setBusy(null)
      return onChanged()
    }
    if (step.key === 'graduation' && checked) {
      setBusy(step.key)
      await setStep(o.id, 'graduation', null, { status: 'in_progress', completed_at: null })
      if (o.member_id) await supabase.from('members').update({ is_graduated: false }).eq('id', o.member_id)
      setBusy(null)
      return onChanged()
    }

    setBusy(step.key)
    await setStep(o.id, step.key, checked ? null : today())
    setBusy(null)
    onChanged()
  }

  async function changeDate(step, value) {
    if (!value) return
    const extra = step.key === 'oath' ? { oath_date: value } : step.key === 'graduation' ? { completed_at: value } : {}
    await setStep(o.id, step.key, value, extra)
    if (step.key === 'oath' && o.member_id) {
      await supabase.from('members').update({ join_date: value }).eq('id', o.member_id)
    }
    onChanged()
  }

  const phaseIdx = current ? current.phaseIndex : PHASES.length - 1
  const pct = Math.round((done / TOTAL) * 100)

  return (
    <div className="bg-white rounded-xl shadow overflow-hidden">
      <button onClick={onToggle} className="w-full text-left px-4 py-3 hover:bg-gray-50">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-bold text-gray-800">{o.name}</span>
          <span className="text-sm text-gray-500">{o.profession}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${o.chain_code ? 'bg-gray-100 text-gray-600' : 'bg-orange-50 text-orange-600'}`}>
            {o.chain_code ? `${o.chain_code} ${CHAIN_MAP[o.chain_code]}` : '產業鏈候補'}
          </span>
          {o.mentor && <span className="text-xs text-gray-400">導師 {o.mentor}</span>}
          {o.member_id && <span className="text-xs text-green-600">✓ 已入會員管理</span>}
          <span className="ml-auto text-xs text-gray-400">{expanded ? '收合 ▲' : '展開 ▼'}</span>
        </div>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-red-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs text-gray-500 w-12 text-right">{done}/{TOTAL}</span>
        </div>
        <div className="flex items-center gap-2 mt-1.5 text-xs">
          {o.status === 'completed' ? (
            <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700">已出村 {shortDate(o.completed_at)}</span>
          ) : o.status === 'cancelled' ? (
            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">已中止</span>
          ) : (
            <>
              <span className={`px-2 py-0.5 rounded-full ${PHASE_COLORS[phaseIdx]}`}>{PHASES[phaseIdx].name}</span>
              <span className="text-gray-600">下一步：{current?.label}</span>
              <span className={stay >= 14 ? 'text-red-600 font-medium' : stay >= 7 ? 'text-orange-500' : 'text-gray-400'}>
                · 已停留 {stay} 天
              </span>
            </>
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-gray-100 px-4 py-3">
          <div className="grid gap-4 md:grid-cols-2">
            {PHASES.map((phase, pi) => (
              <div key={phase.name}>
                <div className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full mb-1.5 ${PHASE_COLORS[pi]}`}>{phase.name}</div>
                <ul className="space-y-1">
                  {phase.steps.map(step => {
                    const date = steps[step.key]
                    const isCurrent = o.status === 'in_progress' && current?.key === step.key
                    return (
                      <li key={step.key} className={`flex items-start gap-2 rounded-lg px-2 py-1 ${isCurrent ? 'bg-red-50' : ''}`}>
                        <input
                          type="checkbox"
                          checked={!!date}
                          disabled={busy === step.key || o.status === 'cancelled'}
                          onChange={() => toggle(step)}
                          className="mt-0.5 h-4 w-4 accent-red-700 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm ${date ? 'text-gray-400 line-through' : isCurrent ? 'text-red-800 font-medium' : 'text-gray-700'}`}>
                            {step.label}
                          </div>
                          {step.note && !date && <div className="text-xs text-gray-400">{step.note}</div>}
                        </div>
                        {date && (
                          <input
                            type="date"
                            value={date}
                            disabled={o.status === 'cancelled'}
                            onChange={e => changeDate(step, e.target.value)}
                            className="text-xs text-gray-500 border border-transparent hover:border-gray-200 rounded px-1"
                            title="點擊修改完成日"
                          />
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          {o.notes && <p className="text-xs text-gray-500 mt-3 bg-gray-50 rounded-lg p-2 whitespace-pre-wrap">備註：{o.notes}</p>}
          <div className="flex justify-end mt-3">
            <button onClick={() => onEdit(o)} className="text-blue-600 hover:text-blue-800 text-xs">編輯資料</button>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- 頁面 ----------
export default function Onboarding() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [statusFilter, setStatusFilter] = useState('in_progress')
  const [phaseFilter, setPhaseFilter] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [modal, setModal] = useState(null) // 'add' | candidate
  const [oathFor, setOathFor] = useState(null)

  async function fetchRows() {
    const { data, error } = await supabase.from('onboardings').select('*').order('created_at')
    if (error) setLoadError(error.message)
    else { setRows(data || []); setLoadError(null) }
    setLoading(false)
  }

  useEffect(() => { fetchRows() }, [])

  const counts = useMemo(() => ({
    in_progress: rows.filter(r => r.status === 'in_progress').length,
    completed: rows.filter(r => r.status === 'completed').length,
    cancelled: rows.filter(r => r.status === 'cancelled').length,
  }), [rows])

  // 每個階段目前有哪些人（停留最久的排前面）
  const phaseMembers = useMemo(() => {
    const groups = PHASES.map(() => [])
    rows.filter(r => r.status === 'in_progress').forEach(r => {
      const { current, lastDate } = progressOf(r)
      groups[current ? current.phaseIndex : PHASES.length - 1].push({ ...r, lastDate })
    })
    groups.forEach(g => g.sort((a, b) => a.lastDate.localeCompare(b.lastDate)))
    return groups
  }, [rows])

  function jumpTo(id) {
    setPhaseFilter(null)
    setExpanded(id)
    setTimeout(() => document.getElementById(`ob-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const visible = useMemo(() => {
    let list = rows.filter(r => r.status === statusFilter)
    if (statusFilter === 'in_progress' && phaseFilter !== null) {
      list = list.filter(r => {
        const { current } = progressOf(r)
        return (current ? current.phaseIndex : PHASES.length - 1) === phaseFilter
      })
    }
    if (statusFilter === 'in_progress') {
      // 停留最久的排最前面，提醒優先處理
      list = [...list].sort((a, b) => progressOf(a).lastDate.localeCompare(progressOf(b).lastDate))
    } else if (statusFilter === 'completed') {
      list = [...list].sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''))
    }
    return list
  }, [rows, statusFilter, phaseFilter])

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">新會員入會</h1>
          <p className="text-sm text-gray-500 mt-0.5">入會流程 checklist · 共 {TOTAL} 步</p>
        </div>
        <button onClick={() => setModal('add')} className="px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800">
          ＋ 新增新會員
        </button>
      </div>

      <div className="flex gap-2 mb-3">
        {[['in_progress', '進行中'], ['completed', '已出村'], ['cancelled', '已中止']].map(([val, label]) => (
          <button
            key={val}
            onClick={() => { setStatusFilter(val); setPhaseFilter(null) }}
            className={`px-3 py-1 rounded-full text-sm font-medium border transition-colors ${
              statusFilter === val ? 'bg-red-700 text-white border-red-700' : 'bg-white text-gray-600 border-gray-300 hover:border-red-400'
            }`}
          >
            {label} {counts[val]}
          </button>
        ))}
      </div>

      {statusFilter === 'in_progress' && counts.in_progress > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-4">
          {PHASES.map((p, i) => (
            <div
              key={p.name}
              className={`rounded-xl px-3 py-2 border transition-colors ${
                phaseFilter === i ? 'border-red-500 bg-red-50' : 'border-gray-200 bg-white'
              }`}
            >
              <button
                onClick={() => setPhaseFilter(phaseFilter === i ? null : i)}
                className="w-full flex items-center justify-between text-xs text-gray-500 hover:text-red-700"
                title="只看這個階段"
              >
                <span>{i + 1}. {p.name}</span>
                <span className="text-gray-400">{phaseMembers[i].length || ''}</span>
              </button>
              <div className="flex flex-wrap gap-1 mt-1.5 min-h-[1.5rem]">
                {phaseMembers[i].length === 0 ? (
                  <span className="text-xs text-gray-300">—</span>
                ) : (
                  phaseMembers[i].map(m => {
                    const stay = daysSince(m.lastDate)
                    return (
                      <button
                        key={m.id}
                        onClick={() => jumpTo(m.id)}
                        title={`${m.profession} · 已停留 ${stay} 天`}
                        className={`px-2 py-0.5 rounded-full text-xs font-medium hover:ring-2 hover:ring-red-300 ${PHASE_COLORS[i]} ${
                          stay >= 14 ? 'ring-1 ring-red-500' : stay >= 7 ? 'ring-1 ring-orange-400' : ''
                        }`}
                      >
                        {m.name}
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : loadError ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-800">
          讀取失敗：{loadError}
          <div className="text-xs mt-1">如果是第一次使用，請先在 Supabase SQL Editor 執行 supabase-onboarding.sql 建立資料表。</div>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-gray-400 text-sm">
          {statusFilter === 'in_progress' ? (phaseFilter !== null ? '這個階段目前沒有人' : '目前沒有進行中的新會員，按右上角「新增新會員」開始') : '沒有資料'}
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map(o => (
            <div key={o.id} id={`ob-${o.id}`} className="scroll-mt-4">
            <CandidateCard
              o={o}
              expanded={expanded === o.id}
              onToggle={() => setExpanded(expanded === o.id ? null : o.id)}
              onEdit={setModal}
              onOath={setOathFor}
              onChanged={fetchRows}
            />
            </div>
          ))}
        </div>
      )}

      {modal && (
        <CandidateModal candidate={modal === 'add' ? null : modal} onClose={() => setModal(null)} onSaved={fetchRows} />
      )}
      {oathFor && <OathModal candidate={oathFor} onClose={() => setOathFor(null)} onSaved={fetchRows} />}
    </div>
  )
}
