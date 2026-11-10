import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

// Parse SpreadsheetML (.xls exported as XML) and return array of row objects { colIndex: value }
function parseSpreadsheetML(xmlText) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xmlText, 'text/xml')
  const ns = 'urn:schemas-microsoft-com:office:spreadsheet'
  const rows = doc.getElementsByTagNameNS(ns, 'Row')
  const result = []
  for (const row of rows) {
    const cells = row.getElementsByTagNameNS(ns, 'Cell')
    const rowData = {}
    let colIdx = 0
    for (const cell of cells) {
      const idxAttr = cell.getAttributeNS(ns, 'Index')
      if (idxAttr) colIdx = parseInt(idxAttr)
      else colIdx++
      const data = cell.getElementsByTagNameNS(ns, 'Data')[0]
      rowData[colIdx] = data ? data.textContent : ''
    }
    result.push(rowData)
  }
  return result
}

// Extract member stats from parsed rows
function extractPalmsStats(rows) {
  const SKIP = new Set(['來賓', 'BNI', '總數', '姓氏', ''])
  const stats = []
  // Data starts at row index 8 (row 9 in 1-based); row 8 is column headers
  for (let i = 8; i < rows.length; i++) {
    const r = rows[i]
    const lastName = (r[1] || '').trim()
    if (SKIP.has(lastName)) continue
    const firstName = (r[2] || '').trim()
    stats.push({
      fullName: lastName + firstName,
      oneOnOne: Math.round(parseFloat(r[14] || '0')),
      guests: Math.round(parseFloat(r[13] || '0')),
    })
  }
  return stats
}

export default function OneOnOne() {
  const [members, setMembers] = useState([])
  const [completed, setCompleted] = useState(new Set()) // "smallerId|largerId"
  const [activeGroup, setActiveGroup] = useState(null)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(null)
  const [dbError, setDbError] = useState(null)
  const [palmsStats, setPalmsStats] = useState({}) // { memberId: { oneOnOne, guests } }
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState(null) // { matched, unmatched }
  const fileInputRef = useRef(null)

  async function fetchData() {
    setLoading(true)
    const [{ data: membersData }, { data: onoData }, { data: palmsData }] = await Promise.all([
      supabase
        .from('members')
        .select('id, name, profession, admin_group')
        .eq('status', 'active')
        .not('admin_group', 'is', null)
        .order('name'),
      supabase.from('one_on_ones').select('member1_id, member2_id'),
      supabase.from('palms_stats').select('member_id, one_on_one_count, guest_count'),
    ])

    const mList = membersData || []
    setMembers(mList)

    const set = new Set()
    for (const r of onoData || []) {
      set.add(`${r.member1_id}|${r.member2_id}`)
    }
    setCompleted(set)

    const palmsMap = {}
    for (const r of palmsData || []) {
      palmsMap[r.member_id] = { oneOnOne: r.one_on_one_count, guests: r.guest_count }
    }
    setPalmsStats(palmsMap)

    const groups = [...new Set(mList.map(m => m.admin_group))].sort((a, b) => a - b)
    setActiveGroup(prev => (prev !== null ? prev : groups[0] ?? null))
    setLoading(false)
  }

  async function handlePalmsUpload(e) {
    const file = e.target.files?.[0]
    if (!fileInputRef.current) return
    fileInputRef.current.value = ''
    if (!file) return

    setUploading(true)
    setUploadResult(null)
    setDbError(null)

    try {
      const xmlText = await file.text()
      const rows = parseSpreadsheetML(xmlText)
      const stats = extractPalmsStats(rows)

      const normalize = s => s.replace(/\s+/g, '')
      const matched = []
      const unmatched = []

      for (const stat of stats) {
        const member = members.find(m => normalize(m.name) === normalize(stat.fullName))
        if (member) {
          matched.push({ memberId: member.id, ...stat })
        } else {
          unmatched.push(stat.fullName)
        }
      }

      if (matched.length > 0) {
        // Overwrite: delete all then insert
        const { error: delErr } = await supabase.from('palms_stats').delete().neq('member_id', '00000000-0000-0000-0000-000000000000')
        if (delErr) throw new Error(delErr.message)

        const inserts = matched.map(m => ({
          member_id: m.memberId,
          one_on_one_count: m.oneOnOne,
          guest_count: m.guests,
        }))
        const { error: insErr } = await supabase.from('palms_stats').insert(inserts)
        if (insErr) throw new Error(insErr.message)

        const palmsMap = {}
        for (const m of matched) {
          palmsMap[m.memberId] = { oneOnOne: m.oneOnOne, guests: m.guests }
        }
        setPalmsStats(palmsMap)
      }

      setUploadResult({ matched: matched.length, unmatched })
    } catch (err) {
      setDbError(err.message)
    } finally {
      setUploading(false)
    }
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

  const hasPalms = Object.keys(palmsStats).length > 0
  const groupOneOnOneTotal = groupMembers.reduce((sum, m) => sum + (palmsStats[m.id]?.oneOnOne ?? 0), 0)
  const groupGuestTotal = groupMembers.reduce((sum, m) => sum + (palmsStats[m.id]?.guests ?? 0), 0)

  if (loading) return <p className="text-gray-400 text-sm">載入中…</p>

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-800">一對一統計</h1>
          <p className="text-sm text-gray-400 mt-0.5">點選格子切換「已完成／未完成」</p>
        </div>
        <div className="flex-shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls"
            className="hidden"
            onChange={handlePalmsUpload}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-3 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {uploading ? '上傳中…' : '上傳 PALMS 表'}
          </button>
        </div>
      </div>

      {uploadResult && (
        <div className={`mb-4 px-4 py-3 rounded-lg text-sm border ${uploadResult.unmatched.length > 0 ? 'bg-yellow-50 border-yellow-200 text-yellow-800' : 'bg-green-50 border-green-200 text-green-800'}`}>
          <p className="font-medium">上傳完成：已比對 {uploadResult.matched} 位會員</p>
          {uploadResult.unmatched.length > 0 && (
            <p className="mt-1 text-xs">未比對到：{uploadResult.unmatched.join('、')}</p>
          )}
        </div>
      )}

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

          {/* Progress bar + PALMS group totals */}
          <div className="bg-white rounded-xl shadow px-5 py-4 mb-4 flex gap-5 items-center">
            <div className="flex-1 min-w-0">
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
            {hasPalms && (
              <div className="border-l border-gray-100 pl-5 flex gap-5 flex-shrink-0">
                <div className="text-center">
                  <div className="text-4xl font-black text-blue-600 leading-none">{groupOneOnOneTotal}</div>
                  <div className="text-xs text-gray-400 mt-1.5">一對一次數</div>
                </div>
                <div className="text-center">
                  <div className="text-4xl font-black text-orange-500 leading-none">{groupGuestTotal}</div>
                  <div className="text-xs text-gray-400 mt-1.5">來賓數</div>
                </div>
              </div>
            )}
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
          {/* PALMS 統計 */}
          {Object.keys(palmsStats).length > 0 && (() => {
            const palmsMembers = members
              .filter(m => m.admin_group === activeGroup && palmsStats[m.id])
              .sort((a, b) => (palmsStats[b.id]?.oneOnOne ?? 0) - (palmsStats[a.id]?.oneOnOne ?? 0))
            if (palmsMembers.length === 0) return null
            return (
              <div className="mt-8">
                <h2 className="text-base font-bold text-gray-800 mb-3">PALMS 統計</h2>
                <div className="bg-white rounded-xl shadow overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 bg-gray-50">
                        <th className="text-left px-4 py-2 font-medium text-gray-500 text-xs">會員</th>
                        <th className="text-center px-4 py-2 font-medium text-gray-500 text-xs">一對一次數</th>
                        <th className="text-center px-4 py-2 font-medium text-gray-500 text-xs">來賓數</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {palmsMembers.map(m => {
                        const s = palmsStats[m.id]
                        return (
                          <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-gray-800">{m.name}</div>
                              <div className="text-xs text-gray-400">{m.profession}</div>
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <span className="inline-block min-w-8 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold text-sm">
                                {s.oneOnOne}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <span className="inline-block min-w-8 px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 font-semibold text-sm">
                                {s.guests}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          })()}

          {/* All-groups PALMS summary + Top 3 guests */}
          {hasPalms && (
            <div className="mt-10 flex flex-col gap-6">
              {/* Groups side-by-side */}
              <div>
                <h2 className="text-base font-bold text-gray-800 mb-3">各組統計</h2>
                <div className="flex gap-3 flex-wrap">
                  {groups.map(g => {
                    const gMembers = members.filter(m => m.admin_group === g)
                    const gOneOnOne = gMembers.reduce((sum, m) => sum + (palmsStats[m.id]?.oneOnOne ?? 0), 0)
                    const gGuests = gMembers.reduce((sum, m) => sum + (palmsStats[m.id]?.guests ?? 0), 0)
                    return (
                      <div key={g} className="bg-white rounded-xl shadow px-5 py-4 flex-1 min-w-28">
                        <div className="text-xs font-bold text-gray-500 mb-3">第{g}組</div>
                        <div className="flex gap-5">
                          <div className="text-center">
                            <div className="text-3xl font-black text-blue-600 leading-none">{gOneOnOne}</div>
                            <div className="text-xs text-gray-400 mt-1">一對一</div>
                          </div>
                          <div className="text-center">
                            <div className="text-3xl font-black text-orange-500 leading-none">{gGuests}</div>
                            <div className="text-xs text-gray-400 mt-1">來賓</div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Top 3 by guests */}
              {(() => {
                const top3 = members
                  .filter(m => (palmsStats[m.id]?.guests ?? 0) > 0)
                  .sort((a, b) => (palmsStats[b.id]?.guests ?? 0) - (palmsStats[a.id]?.guests ?? 0))
                  .slice(0, 3)
                if (top3.length === 0) return null
                const medals = ['🥇', '🥈', '🥉']
                return (
                  <div>
                    <h2 className="text-base font-bold text-gray-800 mb-3">來賓之星</h2>
                    <div className="bg-white rounded-xl shadow overflow-hidden">
                      {top3.map((m, i) => (
                        <div key={m.id} className="flex items-center gap-3 px-4 py-3 border-b border-gray-50 last:border-0">
                          <span className="text-2xl w-8 flex-shrink-0">{medals[i]}</span>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-800">{m.name}</div>
                            <div className="text-xs text-gray-400">{m.profession}</div>
                          </div>
                          <div className="flex items-baseline gap-1">
                            <span className="text-3xl font-black text-orange-500 leading-none">{palmsStats[m.id].guests}</span>
                            <span className="text-xs text-gray-400">位</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>
          )}
        </>
      )}
    </div>
  )
}
