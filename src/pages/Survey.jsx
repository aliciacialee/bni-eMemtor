import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const RATING_HINT = { 1: '很不滿意', 5: '非常滿意' }

function Rating({ value, onChange, name }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-2" role="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className={`flex h-12 cursor-pointer items-center justify-center rounded-lg border text-lg font-bold transition-colors ${
              value === n
                ? 'border-[#C9A45C] bg-[#C9A45C] text-[#0F1B2D]'
                : 'border-slate-300 bg-white text-slate-700 hover:border-[#C9A45C]'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
            />
            {n}
          </label>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-500">
        <span>{RATING_HINT[1]}</span>
        <span>{RATING_HINT[5]}</span>
      </div>
    </div>
  )
}

function Choice({ type, options, value, onChange, name, wide = false }) {
  const multi = type === 'multi'
  const selected = multi ? value || [] : value
  function toggle(opt) {
    if (!multi) return onChange(opt)
    onChange(selected.includes(opt) ? selected.filter((o) => o !== opt) : [...selected, opt])
  }
  return (
    <div className={`grid gap-2 ${multi && !wide ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {options.map((opt) => {
        const on = multi ? selected.includes(opt) : selected === opt
        return (
          <label
            key={opt}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
              on
                ? 'border-[#C9A45C] bg-[#FBF5E8] font-semibold text-[#0F1B2D]'
                : 'border-slate-300 bg-white text-slate-700 hover:border-[#C9A45C]'
            }`}
          >
            <input
              type={multi ? 'checkbox' : 'radio'}
              name={name}
              checked={on}
              onChange={() => toggle(opt)}
              className="accent-[#C9A45C]"
            />
            {opt}
          </label>
        )
      })}
    </div>
  )
}

const isEmpty = (v) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0)

export default function Survey({ survey }) {
  const [respondent, setRespondent] = useState('')
  const [answers, setAnswers] = useState({})
  const [missing, setMissing] = useState([])
  const [status, setStatus] = useState('idle') // idle | sending | done | error
  const [errorMsg, setErrorMsg] = useState('')

  // 選項要依填答者即時讀取的題目（type: 'linked'），例如許願牆上自己認領過的項目
  const [linked, setLinked] = useState({})
  useEffect(() => {
    const qs = survey.sections.flatMap((s) => s.questions).filter((q) => q.type === 'linked')
    if (!respondent || !qs.length) {
      setLinked({})
      return
    }
    let alive = true
    Promise.all(qs.map(async (q) => [q.id, await q.loadOptions(respondent).catch(() => [])])).then((pairs) => {
      if (alive) setLinked(Object.fromEntries(pairs))
    })
    return () => {
      alive = false
    }
  }, [respondent, survey])
  const ctx = { linked }
  const isRequired = (q) => (typeof q.required === 'function' ? q.required(answers, respondent, ctx) : q.required)

  function setAnswer(id, v) {
    setAnswers((a) => ({ ...a, [id]: v }))
    setMissing((m) => m.filter((x) => x !== id))
  }

  // 依填答者與已填答案，決定要顯示哪些區塊與題目
  const visibleSections = survey.sections
    .filter((sec) => !sec.showIf || sec.showIf(answers, respondent, ctx))
    .map((sec) => ({
      ...sec,
      questions: sec.questions.filter((q) => !q.showIf || q.showIf(answers, respondent, ctx)),
    }))
  const visibleQuestions = visibleSections.flatMap((s) => s.questions)
  const industry = survey.industries?.[respondent]

  async function handleSubmit(e) {
    e.preventDefault()
    const miss = []
    if (!respondent) miss.push('respondent')
    for (const q of visibleQuestions) {
      if (isRequired(q) && (q.type === 'confirm' ? (answers[q.id] || []).length !== q.statements.length : isEmpty(answers[q.id]))) miss.push(q.id)
    }
    if (miss.length) {
      setMissing(miss)
      document.getElementById(`q-${miss[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setStatus('sending')
    // 題目文字和答案一起存，日後改題目或換問卷時，舊資料仍看得懂
    const content = visibleQuestions
      .filter((q) => !isEmpty(answers[q.id]))
      .map((q) => ({ id: q.id, question: q.label, answer: answers[q.id] }))
    if (industry) content.unshift({ id: 'industry', question: '行業別', answer: industry })
    const { error } = await supabase.from('survey_responses').insert({
      event_name: survey.eventName,
      event_date: survey.eventDate,
      respondent,
      answers: content,
    })
    if (error) {
      setStatus('error')
      setErrorMsg(error.message)
    } else {
      setStatus('done')
    }
  }

  let qNo = 1
  const header = (
    <header className="bg-[#0F1B2D] px-5 pb-8 pt-10 text-[#F5F1E8]">
      <div className="mx-auto max-w-xl">
        <p className="text-xs font-medium tracking-[0.3em] text-[#C9A45C]">{survey.chapter}</p>
        <h1 className="mt-2 text-2xl font-black leading-snug">{survey.title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#D8DEE8]">{survey.intro}</p>
      </div>
    </header>
  )

  if (status === 'done') {
    return (
      <div className="min-h-screen bg-[#F7F2E8]">
        {header}
        <main className="mx-auto max-w-xl px-5 py-12 text-center">
          <p className="text-4xl text-[#C9A45C]" aria-hidden="true">✓</p>
          <h2 className="mt-3 text-xl font-bold text-[#0F1B2D]">送出成功，謝謝你！</h2>
          <p className="mt-2 text-sm text-slate-600">你的回饋會用在下一次活動的安排。</p>
          {survey.doneNote?.(respondent) && (
            <div className="mt-6 rounded-xl border-2 border-[#C9A45C] bg-white p-5 text-left">
              <p className="text-xs font-bold tracking-[0.25em] text-[#8A6A2E]">下一步</p>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-[#0F1B2D]">
                {survey.doneNote(respondent)}
              </p>
            </div>
          )}
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F7F2E8]">
      {header}
      <form onSubmit={handleSubmit} noValidate className="mx-auto max-w-xl space-y-6 px-5 py-8">
        <section
          id="q-respondent"
          className={`rounded-xl bg-white p-5 shadow-sm ${missing.includes('respondent') ? 'ring-2 ring-red-400' : ''}`}
        >
          <label htmlFor="respondent" className="block font-semibold text-[#0F1B2D]">
            {qNo++}. 你是哪一位？ <span className="text-red-500">*</span>
          </label>
          <select
            id="respondent"
            value={respondent}
            onChange={(e) => {
              setRespondent(e.target.value)
              setMissing((m) => m.filter((x) => x !== 'respondent'))
            }}
            className="mt-3 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-800 focus:border-[#C9A45C] focus:outline-none"
          >
            <option value="">請選擇</option>
            {survey.respondentOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </section>

        {visibleSections.map((sec) => (
          <div key={sec.title} className="space-y-3">
            <h2 className="px-1 text-xs font-bold tracking-[0.25em] text-[#8A6A2E]">{sec.title}</h2>
            {sec.showIndustry && industry && (
              <p className="rounded-xl bg-[#0F1B2D] px-5 py-3 text-sm text-[#F5F1E8]">
                你的行業別：<span className="font-bold text-[#C9A45C]">{industry}</span>
              </p>
            )}
            {sec.questions.map((q) => {
              const n = qNo++
              const isMissing = missing.includes(q.id)
              return (
                <section
                  key={q.id}
                  id={`q-${q.id}`}
                  className={`rounded-xl bg-white p-5 shadow-sm ${isMissing ? 'ring-2 ring-red-400' : ''}`}
                >
                  <p className="mb-3 font-semibold leading-relaxed text-[#0F1B2D]">
                    {n}. {q.label} {isRequired(q) && <span className="text-red-500">*</span>}
                  </p>
                  {q.type === 'rating' && (
                    <Rating name={q.id} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} />
                  )}
                  {q.hint && <p className="-mt-2 mb-3 text-sm text-slate-500">{q.hint}</p>}
                  {q.type === 'confirm' && (
                    <div className="space-y-2">
                      {q.statements.map((st) => {
                        const checked = (answers[q.id] || []).includes(st)
                        return (
                          <label
                            key={st}
                            className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border-2 px-4 py-3 text-[#0F1B2D] ${
                              checked ? 'border-[#C9A45C] bg-[#FBF5E8]' : 'border-slate-300 bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const cur = answers[q.id] || []
                                setAnswer(q.id, checked ? cur.filter((x) => x !== st) : [...cur, st])
                              }}
                              className="mt-1 h-5 w-5 shrink-0 accent-[#C9A45C]"
                            />
                            <span className="font-semibold leading-relaxed">{st}</span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                  {q.type === 'linked' && (
                    <Choice
                      name={q.id}
                      type="multi"
                      wide
                      options={linked[q.id] || []}
                      value={answers[q.id]}
                      onChange={(v) => setAnswer(q.id, v)}
                    />
                  )}
                  {(q.type === 'single' || q.type === 'multi') && (
                    <Choice
                      name={q.id}
                      type={q.type}
                      options={q.options}
                      value={answers[q.id]}
                      onChange={(v) => setAnswer(q.id, v)}
                    />
                  )}
                  {q.type === 'text' && (
                    <textarea
                      aria-label={q.label}
                      rows={q.rows || 4}
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswer(q.id, e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-[#C9A45C] focus:outline-none"
                      placeholder={q.placeholder || '想到什麼都可以寫'}
                    />
                  )}
                  {isMissing && (
                    <p className="mt-2 text-sm text-red-500">{q.type === 'confirm' ? '請勾選全部承諾才能送出' : '這題必填'}</p>
                  )}
                </section>
              )
            })}
          </div>
        ))}

        {missing.length > 0 && (
          <p className="text-center text-sm text-red-500">還有 {missing.length} 題必填沒有作答</p>
        )}
        {status === 'error' && (
          <p className="text-center text-sm text-red-500">送出失敗，請再試一次（{errorMsg}）</p>
        )}
        <button
          type="submit"
          disabled={status === 'sending'}
          className="h-12 w-full rounded-xl bg-[#0F1B2D] font-bold text-[#F5F1E8] transition-opacity disabled:opacity-60"
        >
          {status === 'sending' ? '送出中…' : '送出問卷'}
        </button>
      </form>
    </div>
  )
}
