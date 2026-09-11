import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const CHAINS = [
  { code: 'I', name: '美麗心靈' },
  { code: 'E', name: '守護健康' },
  { code: 'A', name: '幸福人生' },
  { code: 'B', name: '房地產' },
  { code: 'G', name: '設計工程組' },
  { code: 'C', name: '財富金融' },
  { code: 'D', name: '企業服務' },
  { code: 'H', name: '餐飲食品組' },
  { code: 'F', name: '行銷活動組' },
]

const CHAIN_MAP = Object.fromEntries(CHAINS.map(c => [c.code, c.name]))

// Sort order: follow CHAINS array order
const CHAIN_ORDER = Object.fromEntries(CHAINS.map((c, i) => [c.code, i]))

export default function ChainList() {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function fetchData() {
      const { data } = await supabase
        .from('members')
        .select('name, profession, chain_code, chain_number')
        .eq('status', 'active')
        .not('chain_code', 'is', null)
        .not('chain_number', 'is', null)
      setMembers(
        (data || []).sort((a, b) => {
          const orderDiff = (CHAIN_ORDER[a.chain_code] ?? 99) - (CHAIN_ORDER[b.chain_code] ?? 99)
          return orderDiff !== 0 ? orderDiff : a.chain_number - b.chain_number
        })
      )
      setLoading(false)
    }
    fetchData()
  }, [])

  const text = members
    .map(m => {
      const num = String(m.chain_number).padStart(2, '0')
      return `${m.chain_code}${num}${CHAIN_MAP[m.chain_code] || ''}/${m.name}/${m.profession}`
    })
    .join('\n')

  async function handleCopy() {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">產業鏈名單</h1>
          <p className="text-sm text-gray-500 mt-0.5">在籍會員 · 依產業鏈排序 · {loading ? '…' : `${members.length} 位`}</p>
        </div>
        <button
          onClick={handleCopy}
          disabled={loading || members.length === 0}
          className="px-4 py-2 bg-red-700 text-white rounded-lg text-sm font-medium hover:bg-red-800 disabled:opacity-40"
        >
          {copied ? '✓ 已複製' : '複製全部'}
        </button>
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : members.length === 0 ? (
        <p className="text-gray-400 text-sm">尚無已分配產業鏈的在籍會員</p>
      ) : (
        <textarea
          readOnly
          value={text}
          rows={members.length + 2}
          className="w-full font-mono text-sm bg-white border border-gray-200 rounded-xl shadow p-4 text-gray-800 resize-none focus:outline-none focus:ring-2 focus:ring-red-300"
        />
      )}
    </div>
  )
}
