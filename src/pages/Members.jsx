import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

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

const EMPTY_FORM = {
  name: '',
  profession: '',
  join_date: '',
  renewal_date: '',
  phone: '',
  status: 'active',
  chain_code: '',
  chain_number: '',
  is_graduated: true,
}

// Decrement chain_number for all active members in the same chain with a higher number
async function renumberChain(chainCode, removedNumber) {
  const { data } = await supabase
    .from('members')
    .select('id, chain_number')
    .eq('chain_code', chainCode)
    .eq('status', 'active')
    .gt('chain_number', removedNumber)
    .order('chain_number')
  for (const m of data || []) {
    await supabase.from('members').update({ chain_number: m.chain_number - 1 }).eq('id', m.id)
  }
}

function MemberModal({ member, onClose, onSaved }) {
  const [form, setForm] = useState(
    member
      ? { ...member, chain_number: member.chain_number ?? '', chain_code: member.chain_code ?? '', phone: member.phone ?? '', is_graduated: member.is_graduated ?? true }
      : EMPTY_FORM
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const isEdit = !!member?.id

  function handleRenew() {
    if (!form.renewal_date) return
    const [year, month, day] = form.renewal_date.split('-')
    setForm(f => ({ ...f, renewal_date: `${parseInt(year) + 1}-${month}-${day}` }))
  }

  function handleChange(e) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function handleChainCodeChange(e) {
    const code = e.target.value
    setForm(f => ({ ...f, chain_code: code, chain_number: '' }))
    if (!code || isEdit) return
    // Auto-suggest next available number in this chain
    const { data } = await supabase
      .from('members')
      .select('chain_number')
      .eq('chain_code', code)
      .eq('status', 'active')
      .order('chain_number', { ascending: false })
      .limit(1)
    const next = data?.[0]?.chain_number ? data[0].chain_number + 1 : 1
    setForm(f => ({ ...f, chain_code: code, chain_number: next }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    const oldStatus = member?.status
    const newStatus = form.status
    const wasActive = oldStatus === 'active'
    const becomesNonActive = newStatus === 'credit' || newStatus === 'inactive'
    const becomesActive = newStatus === 'active' && (oldStatus === 'credit' || oldStatus === 'inactive')

    let chainNumber = form.chain_number !== '' ? parseInt(form.chain_number) : null

    if (isEdit && becomesActive && form.chain_code) {
      // Re-activating: assign next available number in their chain
      const { data } = await supabase
        .from('members')
        .select('chain_number')
        .eq('chain_code', form.chain_code)
        .eq('status', 'active')
        .order('chain_number', { ascending: false })
        .limit(1)
      chainNumber = data?.[0]?.chain_number ? data[0].chain_number + 1 : 1
    }

    if (isEdit && wasActive && becomesNonActive) {
      // Leaving: clear their chain number
      chainNumber = null
    }

    const payload = {
      name: form.name.trim(),
      profession: form.profession.trim(),
      join_date: form.join_date,
      renewal_date: form.renewal_date,
      phone: form.phone.trim() || null,
      status: form.status,
      chain_code: form.chain_code || null,
      chain_number: chainNumber,
      is_graduated: form.is_graduated,
    }

    const { error } = isEdit
      ? await supabase.from('members').update(payload).eq('id', member.id)
      : await supabase.from('members').insert(payload)

    if (error) { setSaving(false); setError(error.message); return }

    // After saving, renumber remaining active members in same chain
    if (isEdit && wasActive && becomesNonActive && member.chain_code && member.chain_number) {
      await renumberChain(member.chain_code, member.chain_number)
    }

    setSaving(false)
    onSaved()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-4">
          {isEdit ? '編輯會員' : '新增會員'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="姓名 *" name="name" value={form.name} onChange={handleChange} required />
          <Field label="專業別 *" name="profession" value={form.profession} onChange={handleChange} required placeholder="例：不動產仲介" />
          <Field label="入會日 *" name="join_date" type="date" value={form.join_date} onChange={handleChange} required />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">續約日 *</label>
            <div className="flex gap-2">
              <input
                type="date"
                name="renewal_date"
                value={form.renewal_date}
                onChange={handleChange}
                required
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
              />
              <button
                type="button"
                onClick={handleRenew}
                className="px-3 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
              >
                續約 +1年
              </button>
            </div>
          </div>
          <Field label="電話" name="phone" value={form.phone} onChange={handleChange} placeholder="選填" />

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">產業鏈</label>
              <select
                name="chain_code"
                value={form.chain_code}
                onChange={handleChainCodeChange}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
              >
                <option value="">— 選擇 —</option>
                {CHAINS.map(c => (
                  <option key={c.code} value={c.code}>{c.code} {c.name}</option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label className="block text-sm font-medium text-gray-700 mb-1">編號</label>
              <input
                type="number"
                name="chain_number"
                value={form.chain_number}
                onChange={handleChange}
                min="1"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">狀態</label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              <option value="active">在籍</option>
              <option value="credit">信用狀</option>
              <option value="inactive">離會</option>
            </select>
          </div>

          <div className="flex items-center justify-between py-1">
            <span className="text-sm font-medium text-gray-700">出村資格（可排主題專講）</span>
            <button
              type="button"
              onClick={() => setForm(f => ({ ...f, is_graduated: !f.is_graduated }))}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.is_graduated ? 'bg-green-500' : 'bg-gray-300'}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.is_graduated ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-50"
            >
              {saving ? '儲存中…' : '儲存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({ label, name, value, onChange, type = 'text', required, placeholder }) {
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

function chainLabel(m) {
  if (!m.chain_code || !m.chain_number) return null
  return `${m.chain_code}${String(m.chain_number).padStart(2, '0')}`
}

function statusBadge(status) {
  if (status === 'active') return 'bg-green-100 text-green-700'
  if (status === 'credit') return 'bg-yellow-100 text-yellow-700'
  return 'bg-gray-100 text-gray-500'
}

function statusLabel(status) {
  if (status === 'active') return '在籍'
  if (status === 'credit') return '信用狀'
  return '離會'
}

export default function Members() {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('active')
  const [modal, setModal] = useState(null)

  async function fetchMembers() {
    setLoading(true)
    const query = supabase
      .from('members')
      .select('*')
      .order('chain_code', { nullsFirst: false })
      .order('chain_number', { nullsFirst: false })
      .order('name')

    if (statusFilter !== 'all') {
      query.eq('status', statusFilter)
    }

    const { data } = await query
    setMembers(data || [])
    setLoading(false)
  }

  useEffect(() => { fetchMembers() }, [statusFilter])

  function formatDate(d) {
    if (!d) return '-'
    return new Date(d + 'T00:00:00').toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' })
  }

  function daysUntilRenewal(renewalDate) {
    return Math.ceil((new Date(renewalDate + 'T00:00:00') - new Date()) / 86400000)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">會員管理</h1>
        <button
          onClick={() => setModal('add')}
          className="px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800"
        >
          ＋ 新增會員
        </button>
      </div>

      <div className="flex gap-2 mb-4">
        {[['active', '在籍'], ['credit', '信用狀'], ['inactive', '離會'], ['all', '全部']].map(([val, label]) => (
          <button
            key={val}
            onClick={() => setStatusFilter(val)}
            className={`px-3 py-1 rounded-full text-sm font-medium border transition-colors ${
              statusFilter === val
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-gray-600 border-gray-300 hover:border-red-400'
            }`}
          >
            {label}
          </button>
        ))}
        <span className="text-sm text-gray-400 self-center ml-2">{members.length} 位</span>
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : members.length === 0 ? (
        <p className="text-gray-400 text-sm">尚無會員資料</p>
      ) : (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">產業鏈</th>
                <th className="px-4 py-3 font-medium">姓名</th>
                <th className="px-4 py-3 font-medium">專業別</th>
                <th className="px-4 py-3 font-medium">入會日</th>
                <th className="px-4 py-3 font-medium">續約日</th>
                <th className="px-4 py-3 font-medium">電話</th>
                <th className="px-4 py-3 font-medium">狀態</th>
                <th className="px-4 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {members.map(m => {
                const days = daysUntilRenewal(m.renewal_date)
                const renewalWarning = days <= 120 && days > 0
                const renewalExpired = days <= 0
                const label = chainLabel(m)
                return (
                  <tr key={m.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      {label ? (
                        <span className="font-mono font-bold text-red-700 text-xs">
                          {label}
                          <span className="ml-1 font-normal text-gray-400">{CHAIN_MAP[m.chain_code]}</span>
                        </span>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-800">{m.name}</td>
                    <td className="px-4 py-3 text-gray-600">{m.profession}</td>
                    <td className="px-4 py-3 text-gray-600">{formatDate(m.join_date)}</td>
                    <td className="px-4 py-3">
                      <span className={renewalExpired ? 'text-red-600 font-medium' : renewalWarning ? 'text-orange-500' : 'text-gray-600'}>
                        {formatDate(m.renewal_date)}
                        {renewalWarning && <span className="ml-1 text-xs">({days}天)</span>}
                        {renewalExpired && <span className="ml-1 text-xs">(已到期)</span>}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{m.phone || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(m.status)}`}>
                        {statusLabel(m.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setModal(m)}
                        className="text-blue-600 hover:text-blue-800 text-xs"
                      >
                        編輯
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <MemberModal
          member={modal === 'add' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={fetchMembers}
        />
      )}
    </div>
  )
}
