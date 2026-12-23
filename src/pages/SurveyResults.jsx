import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

function avg(nums) {
  if (!nums.length) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

function Bar({ label, count, total }) {
  const pct = total ? Math.round((count / total) * 100) : 0
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-32 shrink-0 text-slate-700">{label}</span>
      <div className="h-3 flex-1 rounded-full bg-slate-100">
        <div className="h-3 rounded-full bg-[#C9A45C]" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-16 shrink-0 text-right tabular-nums text-slate-600">
        {count}（{pct}%）
      </span>
    </div>
  )
}

export default function SurveyResults({ survey }) {
  const allQuestions = survey.sections.flatMap((s) => s.questions)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    supabase
      .from('survey_responses')
      .select('respondent, answers, submitted_at')
      .eq('event_name', survey.eventName)
      .eq('event_date', survey.eventDate)
      .order('submitted_at')
      .then(({ data, error }) => {
        if (error) setError(error.message)
        // answers 是 [{ id, question, answer }]，轉成 { id: answer } 方便統計
        setRows(
          (data || []).map((r) => ({
            ...r,
            answers: Object.fromEntries((r.answers || []).map((a) => [a.id, a.answer])),
          })),
        )
        setLoading(false)
      })
  }, [survey.eventName, survey.eventDate])

  const total = rows.length

  return (
    <div className="min-h-screen bg-[#F7F2E8]">
      <header className="bg-[#0F1B2D] px-5 py-8 text-[#F5F1E8]">
        <div className="mx-auto max-w-3xl">
          <p className="text-xs tracking-[0.3em] text-[#C9A45C]">{survey.chapter}・問卷統計</p>
          <h1 className="mt-2 text-2xl font-black">{survey.title}</h1>
          <p className="mt-2 text-sm text-[#D8DEE8]">已收到 {total} 份回覆</p>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        {loading && <p className="text-slate-500">讀取中…</p>}
        {error && <p className="text-red-500">讀取失敗：{error}</p>}

        {!loading && !error && (
          <>
            <section className="rounded-xl bg-white p-5 shadow-sm">
              <h2 className="mb-3 font-bold text-[#0F1B2D]">填答者</h2>
              <p className="text-sm leading-relaxed text-slate-700">
                {rows.map((r) => r.respondent).join('、') || '—'}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                尚未填寫：
                {survey.respondentOptions
                  .filter((o) => o !== '不告訴你' && !rows.some((r) => r.respondent === o))
                  .join('、') || '無'}
                （選「不告訴你」的人無法對應）
              </p>
            </section>

            {allQuestions.map((q) => {
              const vals = rows.map((r) => r.answers?.[q.id]).filter((v) => v !== undefined && v !== '')
              return (
                <section key={q.id} className="rounded-xl bg-white p-5 shadow-sm">
                  <h2 className="mb-3 font-bold leading-relaxed text-[#0F1B2D]">{q.label}</h2>

                  {q.type === 'rating' && (
                    <>
                      <p className="mb-3 text-3xl font-black text-[#8A6A2E]">
                        {avg(vals)?.toFixed(1) ?? '—'}
                        <span className="ml-1 text-base font-medium text-slate-500">/ 5 平均</span>
                      </p>
                      <div className="space-y-1.5">
                        {[5, 4, 3, 2, 1].map((n) => (
                          <Bar key={n} label={`${n} 分`} count={vals.filter((v) => v === n).length} total={vals.length} />
                        ))}
                      </div>
                    </>
                  )}

                  {(q.type === 'single' || q.type === 'multi') && (
                    <div className="space-y-1.5">
                      {q.options.map((opt) => (
                        <Bar
                          key={opt}
                          label={opt}
                          count={vals.filter((v) => (Array.isArray(v) ? v.includes(opt) : v === opt)).length}
                          total={q.type === 'multi' ? total : vals.length}
                        />
                      ))}
                    </div>
                  )}

                  {q.type === 'confirm' && (
                    <div className="space-y-2 text-sm text-slate-700">
                      {q.statements.map((st) => {
                        const who = rows.filter((r) => (r.answers?.[q.id] || []).includes(st)).map((r) => r.respondent)
                        return (
                          <p key={st}>
                            <span className="font-semibold">{st}</span>
                            <br />
                            已勾選 <span className="text-xl font-black text-[#8A6A2E]">{who.length}</span> 人：{who.join('、') || '—'}
                          </p>
                        )
                      })}
                    </div>
                  )}
                  {(q.type === 'text' || q.type === 'linked') && (
                    <ul className="space-y-2 text-sm text-slate-700">
                      {rows
                        .filter((r) => r.answers?.[q.id])
                        .map((r, i) => (
                          <li key={i} className="rounded-lg bg-slate-50 p-3">
                            <span className="mr-2 font-semibold text-[#8A6A2E]">
                              {r.respondent}
                              {r.answers.industry && `（${r.answers.industry}）`}
                            </span>
                            <span className="whitespace-pre-line">
                              {Array.isArray(r.answers[q.id]) ? r.answers[q.id].join('\n') : r.answers[q.id]}
                            </span>
                          </li>
                        ))}
                      {!vals.length && <li className="text-slate-400">尚無回覆</li>}
                    </ul>
                  )}
                </section>
              )
            })}
          </>
        )}
      </main>
    </div>
  )
}
