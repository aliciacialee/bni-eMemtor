import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const NAME_KEY = 'wish-board-name'

function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}
function saveName(n) {
  try {
    localStorage.setItem(NAME_KEY, n)
  } catch {
    /* 無法儲存就算了 */
  }
}

const field = (answers, id) => (answers || []).find((a) => a.id === id)?.answer

function Header({ board, subtitle }) {
  return (
    <header className="bg-[#0F1B2D] px-5 pb-7 pt-9 text-[#F5F1E8]">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-medium tracking-[0.3em] text-[#C9A45C]">{board.chapter}</p>
        <h1 className="mt-2 text-2xl font-black leading-snug sm:text-3xl">{board.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#D8DEE8]">{subtitle}</p>
      </div>
    </header>
  )
}

function NameSelect({ id, board, value, onChange }) {
  // 記得這支手機／電腦上次選的名字；選過就只顯示名字，要換再點「更換」
  const [editing, setEditing] = useState(!value)
  if (value && !editing) {
    return (
      <div className="flex h-11 items-center justify-between rounded-lg border border-[#C9A45C] bg-[#FBF5E8] px-3">
        <span className="text-slate-800">
          我是 <span className="font-bold text-[#0F1B2D]">{value}</span>
        </span>
        <button type="button" onClick={() => setEditing(true)} className="text-sm font-semibold text-[#8A6A2E] underline">
          更換
        </button>
      </div>
    )
  }
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => {
        onChange(e.target.value)
        saveName(e.target.value)
        if (e.target.value) setEditing(false)
      }}
      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-800 focus:border-[#C9A45C] focus:outline-none"
    >
      <option value="">請選擇你的名字</option>
      {board.people.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  )
}


/* ---------- 誰是隊友？五力找隊友 ---------- */
const FIVE = [
  { key: 'top', dir: '上', zh: '同事', en: 'Team Members', desc: '公司夥伴、合夥人、前同事', pos: 'sm:col-start-2 sm:row-start-1' },
  { key: 'left', dir: '左', zh: '供應商', en: 'Suppliers', desc: '你的上下游廠商與合作廠商', pos: 'sm:col-start-1 sm:row-start-2' },
  { key: 'center', dir: '中', zh: 'BNI 會員', en: 'BNI Members', desc: '其他分會跟你同專業別的人', pos: 'sm:col-start-2 sm:row-start-2' },
  { key: 'right', dir: '右', zh: '生活圈', en: 'Networking', desc: '社團、同好、校友、家長圈', pos: 'sm:col-start-3 sm:row-start-2' },
  { key: 'bottom', dir: '下', zh: '客戶', en: 'Customers', desc: '滿意的老客戶，最願意幫你介紹', pos: 'sm:col-start-2 sm:row-start-3' },
]

function FiveForces() {
  return (
    <section className="mt-10 rounded-2xl bg-[#0F1B2D] p-6 text-[#F5F1E8] sm:p-8">
      <p className="text-xs font-medium tracking-[0.3em] text-[#C9A45C]">找隊友的方向</p>
      <h2 className="mt-1 text-xl font-black sm:text-2xl">誰是隊友？從哪裡找？</h2>
      <p className="mt-1 text-sm text-[#B9C2D0]">從這五個方向想一想，你需要哪一種隊友。</p>
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:grid-rows-3">
        {FIVE.map((f) => {
          // BNI 會員：電腦上仍在十字中間；手機直排時排到最後，不特別強調
          const center = f.key === 'center'
          return (
            <div
              key={f.key}
              className={`${f.pos} ${center ? 'order-last sm:order-none' : ''} rounded-xl border border-[#2C3D57] bg-[#17263D] p-4`}
            >
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xs font-bold text-[#C9A45C]">{f.dir}</span>
                <span className="text-lg font-black">{f.zh}</span>
                <span className="text-xs text-[#B9C2D0]">{f.en}</span>
              </p>
              <p className="mt-1 text-sm leading-relaxed">{f.desc}</p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- 許願頁 ---------- */
export function WishSubmit({ board }) {
  const [name, setName] = useState(loadName)
  const [industry, setIndustry] = useState('')
  const [status, setStatus] = useState('idle') // idle | sending | done | error
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!name || !industry.trim()) {
      setError('請選擇你是誰，並寫下需要的行業別')
      return
    }
    setStatus('sending')
    setError('')
    const { error } = await supabase.from('survey_responses').insert({
      event_name: board.eventName,
      event_date: board.eventDate,
      respondent: name,
      answers: [
        { id: 'type', question: '類型', answer: 'wish' },
        { id: 'industry', question: '我需要的行業別', answer: industry.trim() },
      ],
    })
    if (error) {
      setStatus('error')
      setError(`送出失敗，請再試一次（${error.message}）`)
    } else {
      setStatus('done')
      setIndustry('')
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F2E8]">
      <Header board={board} subtitle="寫下你想認識的行業，大家一起幫你找隊友。" />
      <main className="mx-auto max-w-xl px-5 py-8">
        {status === 'done' ? (
          <div className="rounded-xl bg-white p-6 text-center shadow-sm">
            <p className="text-4xl text-[#C9A45C]" aria-hidden="true">✦</p>
            <h2 className="mt-2 text-xl font-bold text-[#0F1B2D]">許願成功！</h2>
            <p className="mt-1 text-sm text-slate-600">去願望牆看看，誰可以幫你。</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStatus('idle')}
                className="h-12 rounded-xl border-2 border-[#0F1B2D] font-bold text-[#0F1B2D]"
              >
                再許一個
              </button>
              <Link
                to={`${board.basePath}/wall`}
                className="flex h-12 items-center justify-center rounded-xl bg-[#0F1B2D] font-bold text-[#F5F1E8]"
              >
                看願望牆
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-5 rounded-xl bg-white p-5 shadow-sm">
            <div>
              <label htmlFor="wish-name" className="mb-2 block font-semibold text-[#0F1B2D]">
                你是哪一位？
              </label>
              <NameSelect id="wish-name" board={board} value={name} onChange={setName} />
            </div>
            <div>
              <label htmlFor="wish-industry" className="mb-2 block font-semibold text-[#0F1B2D]">
                我需要的行業別
              </label>
              <input
                id="wish-industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="例如：物理治療師、企業人資主管"
                className="h-12 w-full rounded-lg border border-slate-300 px-3 text-slate-800 focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button
              type="submit"
              disabled={status === 'sending'}
              className="h-12 w-full rounded-xl bg-[#0F1B2D] font-bold text-[#F5F1E8] disabled:opacity-60"
            >
              {status === 'sending' ? '送出中…' : '許下願望'}
            </button>
            <p className="text-center text-sm">
              <Link to={`${board.basePath}/wall`} className="font-semibold text-[#8A6A2E] underline">
                直接看願望牆
              </Link>
            </p>
          </form>
        )}
        <FiveForces />
      </main>
    </div>
  )
}

/* ---------- 願望牆 ---------- */
function HelpForm({ board, wish, onDone }) {
  const [name, setName] = useState(loadName)
  const [contact, setContact] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!name || !contact.trim()) {
      setError('請選擇你是誰，並寫下你可以介紹的人脈')
      return
    }
    setSending(true)
    const { error } = await supabase.from('survey_responses').insert({
      event_name: board.eventName,
      event_date: board.eventDate,
      respondent: name,
      answers: [
        { id: 'type', question: '類型', answer: 'help' },
        { id: 'wish_id', question: '認領的願望', answer: wish.id },
        { id: 'contact', question: '我可以介紹的人脈', answer: contact.trim() },
      ],
    })
    setSending(false)
    if (error) setError(`送出失敗：${error.message}`)
    else onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="mt-3 space-y-2 rounded-lg bg-[#FBF5E8] p-3">
      <NameSelect id={`help-name-${wish.id}`} board={board} value={name} onChange={setName} />
      <input
        aria-label="我可以介紹的人脈"
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        placeholder="我可以介紹誰？例如：我表姊是物理治療師"
        className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#C9A45C] focus:outline-none"
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button
        type="submit"
        disabled={sending}
        className="h-11 w-full rounded-lg bg-[#C9A45C] text-sm font-bold text-[#0F1B2D] disabled:opacity-60"
      >
        {sending ? '送出中…' : '送出'}
      </button>
    </form>
  )
}

export function WishWall({ board }) {
  const [rows, setRows] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('survey_responses')
      .select('id, respondent, answers, submitted_at')
      .eq('event_name', board.eventName)
      .eq('event_date', board.eventDate)
      .order('submitted_at')
    if (error) setError(error.message)
    else {
      setError('')
      setRows(data || [])
    }
    setLoaded(true)
  }, [board.eventName, board.eventDate])

  // 會議中即時更新：每 5 秒重新讀取
  useEffect(() => {
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])

  const allWishes = [...(board.seedWishes || []), ...rows.filter((r) => field(r.answers, 'type') === 'wish')]
  // 同一個人的願望排在一起，順序依第一次出現
  const order = [...new Set(allWishes.map((w) => w.respondent))]
  const wishes = order.flatMap((name) => allWishes.filter((w) => w.respondent === name))
  const helpsFor = (id) =>
    rows.filter((r) => field(r.answers, 'type') === 'help' && field(r.answers, 'wish_id') === id)

  return (
    <div className="min-h-screen bg-[#F7F2E8]">
      <Header
        board={board}
        subtitle={`${wishes.length} 個願望｜看到你認識的人，按「我可以幫忙」寫下來。`}
      />
      <main className="mx-auto max-w-5xl px-5 py-8">
        <div className="mb-5 flex justify-end">
          <Link
            to={board.basePath}
            className="rounded-lg bg-[#0F1B2D] px-4 py-2.5 text-sm font-bold text-[#F5F1E8]"
          >
            ＋ 我也要許願
          </Link>
        </div>
        {!loaded && <p className="text-slate-500">讀取中…</p>}
        {error && <p className="text-red-500">讀取失敗：{error}</p>}
        {loaded && wishes.length === 0 && (
          <p className="rounded-xl bg-white p-8 text-center text-slate-500 shadow-sm">還沒有人許願，當第一個吧！</p>
        )}
        {wishes.length > 0 && (
          <div className="overflow-hidden rounded-xl bg-white shadow-sm">
            <table className="w-full border-collapse text-left">
              <thead className="hidden bg-[#0F1B2D] text-sm text-[#C9A45C] sm:table-header-group">
                <tr>
                  <th className="w-32 px-5 py-3 font-bold">許願人</th>
                  <th className="w-56 px-5 py-3 font-bold">需要的行業別</th>
                  <th className="px-5 py-3 font-bold">誰可以幫忙</th>
                  <th className="w-40 px-5 py-3" aria-label="動作"></th>
                </tr>
              </thead>
              <tbody>
                {wishes.map((w, i) => {
                  const helps = helpsFor(w.id)
                  const firstOfPerson = i === 0 || wishes[i - 1].respondent !== w.respondent
                  return (
                    <tr
                      key={w.id}
                      className={`block border-slate-200 sm:table-row ${firstOfPerson ? 'border-t-2' : 'border-t'} ${i % 2 ? 'bg-[#FBF8F1]' : 'bg-white'}`}
                    >
                      <td className="block px-5 pt-4 text-sm font-bold text-[#8A6A2E] sm:table-cell sm:py-4 sm:align-top">
                        {firstOfPerson ? w.respondent : <span className="sm:invisible">{w.respondent}</span>}
                      </td>
                      <td className="block px-5 pt-1 text-lg font-black text-[#0F1B2D] sm:table-cell sm:py-4 sm:align-top">
                        {field(w.answers, 'industry')}
                      </td>
                      <td className="block px-5 pt-2 sm:table-cell sm:py-4 sm:align-top">
                        {helps.length === 0 ? (
                          <span className="text-sm text-slate-400">還沒有人認領</span>
                        ) : (
                          <ul className="space-y-1.5">
                            {helps.map((h) => (
                              <li key={h.id} className="text-sm leading-relaxed text-slate-700">
                                <span className="font-bold text-[#8A6A2E]">{h.respondent}：</span>
                                {field(h.answers, 'contact')}
                              </li>
                            ))}
                          </ul>
                        )}
                        {openId === w.id && (
                          <HelpForm
                            board={board}
                            wish={w}
                            onDone={() => {
                              setOpenId(null)
                              load()
                            }}
                          />
                        )}
                      </td>
                      <td className="block px-5 pb-4 pt-3 sm:table-cell sm:py-4 sm:align-top">
                        {openId === w.id ? (
                          <button
                            type="button"
                            onClick={() => setOpenId(null)}
                            className="h-10 w-full rounded-lg text-sm font-semibold text-slate-500 underline"
                          >
                            取消
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setOpenId(w.id)}
                            className="h-10 w-full rounded-lg border-2 border-[#C9A45C] text-sm font-bold text-[#8A6A2E] hover:bg-[#FBF5E8]"
                          >
                            🙋 我可以幫忙
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <FiveForces />
      </main>
    </div>
  )
}
