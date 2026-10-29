import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export default function OneOnOne() {
  const [members, setMembers] = useState([])
  const [completed, setCompleted] = useState(new Set()) // "smallerId|largerId"
  const [activeGroup, setActiveGroup] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(null)
  const [dbError, setDbError] = useState(null)

  async function fetchData() {
    setLoading(true)
    const [{ data: membersData }, { data: onoData }] = await Promise.all([
      supabase
        .from('members')
        .select('id, name, profession, admin_group')
        .eq('status', 'active')
        .not('admin_group', 'is', null)
        .order('name'),
      supabase.from('one_on_ones').select('member1_id, member2_id'),
    ])

    const mList = membersData || []
    setMembers(mList)

    const set = new Set()
    for (const r of onoData || []) {
      set.add(`${r.member1_id}|${r.member2_id}`)
    }
    setCompleted(set)

    const groups = [...new Set(mList.map(m => m.admin_group))].sort((a, b) => a - b)
    setActiveGroup(prev => (prev !== null ? prev : groups[0] ?? null))
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  // Always normalise so the smaller UUID string is first
  function pairKey(idA, idB) {
    return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`
  }

  async function togglePair(idA, idB) {
    const [m1, m2] = idA < idB ? [idA, idB] : [idB, idA]
    const key = `${m1}|${m2}`
    if (toggling === key) return
    setToggling(key)

    setDbError(null)
    if (completed.has(key)) {
      const { error } = await supabase.from('one_on_ones').delete().eq('member1_id', m1).eq('member2_id', m2)
      if (error) { setDbError(error.message); setToggling(null); return }
      setCompleted(prev => { const s = new Set(prev); s.delete(key); return s })
    } else {
      const { error } = await supabase.from('one_on_ones').insert({ member1_id: m1, member2_id: m2 })
      if (error) { setDbError(error.message); setToggling(null); return }
      setCompleted(prev => new Set(prev).add(key))
    }
    setToggling(null)
  }

  const groups = [...new Set(members.map(m => m.admin_group))].sort((a, b) => a - b)
  const groupMembers = members.filter(m => m.admin_group === activeGroup)
  const n = groupMembers.length
  const totalPairs = n * (n - 1) / 2
  const completedPairs = groupMembers.reduce((count, m, i) =>
    count + groupMembers.slice(i + 1).filter(m2 => completed.has(pairKey(m.id, m2.id))).length
  , 0)
  const pct = totalPairs > 0 ? Math.round((completedPairs / totalPairs) * 100) : 0

  if (loading) return <p className="text-gray-400 text-sm">載入中…</p>

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-800">一對一統計</h1>
        <p className="text-sm text-gray-400 mt-0.5">點選格子切換「已完成／未完成」</p>
      </div>
      {dbError && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          DB 錯誤：{dbError}
        </div>
      )}

      {groups.length === 0 ? (
        <div className="bg-white rounded-xl shadow p-10 text-center text-gray-400 text-sm">
          尚未為任何會員設定行政小組。
        </div>
      ) : (
        <>
          {/* Group tabs */}
          <div className="flex gap-2 mb-5 flex-wrap">
            {groups.map(g => {
              const gMembers = members.filter(m => m.admin_group === g)
              const gTotal = gMembers.length * (gMembers.length - 1) / 2
              const gDone = gMembers.reduce((c, m, i) =>
                c + gMembers.slice(i + 1).filter(m2 => completed.has(pairKey(m.id, m2.id))).length
              , 0)
              return (
                <button
                  key={g}
                  onClick={() => setActiveGroup(g)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeGroup === g
                      ? 'bg-red-700 text-white'
                      : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  第{g}組
                  <span className={`ml-1.5 text-xs ${activeGroup === g ? 'text-red-200' : 'text-gray-400'}`}>
                    {gDone}/{gTotal}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Progress bar */}
          <div className="bg-white rounded-xl shadow px-5 py-4 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">第{activeGroup}組完成進度</span>
              <span className="text-sm font-bold text-red-700">{completedPairs} / {totalPairs} 組（{pct}%）</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-2.5">
              <div
                className="bg-red-600 h-2.5 rounded-full transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-xs text-gray-400 mt-1.5">{n} 位成員，共 {totalPairs} 組配對</p>
          </div>

          {/* Matrix */}
          {n < 2 ? (
            <p className="text-gray-400 text-sm">此組成員不足兩人。</p>
          ) : (
            <div className="bg-white rounded-xl shadow overflow-auto">
              <table className="text-sm border-collapse">
                <thead>
                  <tr>
                    {/* top-left corner cell */}
                    <th className="min-w-28 w-28" />
                    {/* column headers: members[1] … members[n-1] */}
                    {groupMembers.slice(1).map(m => (
                      <th key={m.id} className="px-2 py-3 text-center min-w-16 w-16">
                        <div className="text-xs font-medium text-gray-600 truncate max-w-14 mx-auto">{m.name}</div>
                        <div className="text-xs text-gray-400 truncate max-w-14 mx-auto">{m.profession}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {/* row headers: members[0] … members[n-2] */}
                  {groupMembers.slice(0, -1).map((rowMember, rowIdx) => (
                    <tr key={rowMember.id}>
                      <td className="px-3 py-2 border-r border-gray-100">
                        <div className="text-xs font-medium text-gray-700 whitespace-nowrap">{rowMember.name}</div>
                        <div className="text-xs text-gray-400 whitespace-nowrap">{rowMember.profession}</div>
                      </td>
                      {/* columns: members[1] … members[n-1], colIdx is offset by 1 */}
                      {groupMembers.slice(1).map((colMember, colIdx) => {
                        // valid pair when colIdx >= rowIdx (upper triangle)
                        if (colIdx < rowIdx) {
                          return <td key={colMember.id} className="bg-gray-50" />
                        }
                        const key = pairKey(rowMember.id, colMember.id)
                        const done = completed.has(key)
                        const busy = toggling === key
                        return (
                          <td key={colMember.id} className="px-2 py-2 text-center">
                            <button
                              onClick={() => togglePair(rowMember.id, colMember.id)}
                              disabled={busy}
                              title={`${rowMember.name} × ${colMember.name}`}
                              className={`w-9 h-9 rounded-lg text-sm font-bold transition-colors disabled:opacity-40 ${
                                done
                                  ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                  : 'bg-gray-100 text-gray-300 hover:bg-gray-200 hover:text-gray-500'
                              }`}
                            >
                              {done ? '✓' : '·'}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
