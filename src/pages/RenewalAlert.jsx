import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function buildRenewalMessage(name, renewalDateStr) {
  const d = new Date(renewalDateStr)
  const y = d.getFullYear()
  const mo = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const expiryFull = `${y}/${mo}/${day}`

  // One month before expiry
  const prev = new Date(d)
  prev.setMonth(prev.getMonth() - 1)
  const prevMo = String(prev.getMonth() + 1).padStart(2, '0')
  const prevDay = String(prev.getDate()).padStart(2, '0')
  const expiryPrev = `${prevMo}/${prevDay}`

  return `${name}  晚上好\n\n☆溫馨小提醒您的會期於${expiryFull}到期✨️\n＊請於${expiryPrev}前完成所有程序\n\n●續約程序:\n1.請與副主席約時間進行續約訪談\n2.經執事委員會審核通過後由祕財通知並提供續約申請表與付款資訊 \n \n●【續約費逾期政策】\n會員應在會員資格到期日前30天繳納會員費。\n如果在到期日當天尚未支付會員費的將被視為逾期，並將收取NT$1500元逾期費。\n如果在到期日之後15天內尚未繳納會員費，該會員將失去其會員資格。\n\n有任何問題可以找秘書財務（我）協助唷！謝謝`
}

function cardColor(i) {
  if (i === 0) return { card: 'border-red-400 bg-red-50',    month: 'text-red-600' }
  if (i === 1) return { card: 'border-orange-400 bg-orange-50', month: 'text-orange-500' }
  if (i === 2) return { card: 'border-yellow-400 bg-yellow-50', month: 'text-yellow-500' }
  return           { card: 'border-green-400 bg-green-50',   month: 'text-green-600' }
}

// Generate list of {year, month} from startYear/startMonth for `count` months
function generateMonths(startYear, startMonth, count) {
  const result = []
  let y = startYear, m = startMonth
  for (let i = 0; i < count; i++) {
    result.push({ year: y, month: m })
    m++
    if (m > 12) { m = 1; y++ }
  }
  return result
}

// card = header(~108px) + 5 member rows(56px each) + footer(28px) + inner gap(16px)
const CARD_H = 108 + 5 * 56 + 28 + 16

function toLocalDateStr(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function RenewalAlert() {
  const [months, setMonths] = useState([])  // [{ year, month, members[] }]
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(null) // member id

  async function copyMessage(m) {
    await navigator.clipboard.writeText(buildRenewalMessage(m.name, m.renewal_date))
    setCopied(m.id)
    setTimeout(() => setCopied(null), 2000)
  }

  useEffect(() => {
    async function fetch() {
      const today = new Date()

      const { data } = await supabase
        .from('members')
        .select('id, name, profession, renewal_date')
        .eq('status', 'active')
        .gte('renewal_date', toLocalDateStr(today))
        .order('renewal_date')
        .limit(500)

      // Build lookup map by year-month key
      const memberMap = {}
      for (const m of data || []) {
        const d = new Date(m.renewal_date)
        const key = `${d.getFullYear()}-${d.getMonth() + 1}`
        if (!memberMap[key]) memberMap[key] = []
        memberMap[key].push(m)
      }

      // Find last renewal month to determine range
      let endYear = today.getFullYear()
      let endMonth = today.getMonth() + 1 + 11 // default: show 12 months
      for (const m of data || []) {
        const d = new Date(m.renewal_date)
        const yy = d.getFullYear(), mm = d.getMonth() + 1
        if (yy > endYear || (yy === endYear && mm > endMonth)) {
          endYear = yy; endMonth = mm
        }
      }

      // Generate all months from NEXT month to last renewal month (inclusive)
      const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1)
      const start = { y: nextMonth.getFullYear(), m: nextMonth.getMonth() + 1 }
      const totalMonths = (endYear - start.y) * 12 + (endMonth - start.m) + 1
      const allMonths = generateMonths(start.y, start.m, Math.max(totalMonths, 12))

      setMonths(allMonths.map(({ year, month }) => ({
        year,
        month,
        members: memberMap[`${year}-${month}`] || [],
      })))
      setLoading(false)
    }
    fetch()
  }, [])

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-800">續約倒數提醒</h1>
        <p className="text-sm text-gray-500 mt-1">在籍會員按續約月份排列</p>
      </div>

      {loading ? (
        <p className="text-gray-400 text-sm">載入中…</p>
      ) : (
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-4" style={{ width: 'max-content' }}>
            {months.map(({ year, month, members }, i) => {
              const { card, month: monthColor } = cardColor(i)
              return (
                <div
                  key={`${year}-${month}`}
                  className={`border-2 rounded-2xl shadow-sm p-4 flex-shrink-0 w-44 flex flex-col ${card}`}
                  style={{ height: CARD_H }}
                >
                  {/* Header */}
                  <div className="text-center mb-3">
                    <div className={`text-5xl font-black leading-none ${monthColor}`}>
                      {month}月
                    </div>
                    <div className="text-xs text-gray-400 mt-1">{year}</div>
                  </div>

                  {/* Members */}
                  <div className="flex-1 space-y-1 overflow-y-auto">
                    {members.length > 0
                      ? members.map(m => (
                          <div
                            key={m.id}
                            onClick={() => copyMessage(m)}
                            className="relative bg-white/80 rounded-lg px-2 py-1.5 cursor-pointer hover:bg-white transition-colors active:scale-95"
                          >
                            {copied === m.id && (
                              <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-green-100 z-10">
                                <span className="text-xs font-semibold text-green-700">已複製 ✓</span>
                              </div>
                            )}
                            <div className="font-medium text-gray-800 text-sm">{m.name}</div>
                            <div className="text-xs text-gray-500 truncate">{m.profession}</div>
                          </div>
                        ))
                      : <div className="text-xs text-gray-300 text-center pt-4">—</div>
                    }
                  </div>

                  {/* Footer */}
                  <div className="mt-2 text-center text-xs text-gray-400 flex-shrink-0">
                    {members.length} 位
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
