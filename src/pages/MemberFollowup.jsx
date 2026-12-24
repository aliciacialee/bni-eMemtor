import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { survey as survey1223 } from '../surveys/xintiandi1223'
import { wishBoard } from '../wishes/xintiandi1223'

// 新天地會員追蹤：每位會員一頁，給 DnA 分頭追蹤
const CHAPTER = '新天地'
const MEMBERS = Object.keys(survey1223.industries) // Anna、韋鴒、芷菱、Robin、沛亞、David、Sylvie
const DNA = ['Alicia', '俞萱', '政儒']
const STATUSES = ['未聯繫', '已聯繫', '已約咖啡', '已出席', '已入會', '暫緩']
const STATUS_STYLE = {
  未聯繫: 'bg-gray-100 text-gray-600',
  已聯繫: 'bg-sky-100 text-sky-800',
  已約咖啡: 'bg-amber-100 text-amber-800',
  已出席: 'bg-violet-100 text-violet-800',
  已入會: 'bg-emerald-100 text-emerald-800',
  暫緩: 'bg-rose-100 text-rose-700',
}
const OWNER = '__owner__'
const TODO = '__todo__:'
// 會員與 DnA 共同待辦：雙方都確認完成，這一項才算完成
const SIDES = ['會員', 'DnA']
const ALL_TODOS = [
  { key: 'survey', text: '12/25（五）前填完 12/23 問卷，寫下 30 秒自我介紹草稿', auto: { 會員: (i) => Boolean(i.resp) } },
  { key: 'strategy', text: '會員與 DnA 一起討論邀約策略：邀誰、怎麼開口、誰陪同（問卷送出後 2 天內約好）' },
  { key: 'intro', text: '一起精煉 30 秒自我介紹及會員簡報' },
  { key: 'invite', text: '這週邀一位想要的隊友（需要時 DnA 陪同第一次咖啡會議）' },
  { key: 'track', text: '每週一起更新邀約名單的狀態' },
  { key: '1229', text: '12/29（二）07:00 早起練習會，用新的自我介紹上場' },
  { key: '0126', text: '1/26（二）06:30 正式啟動，帶著邀約的隊友出席' },
]
const AUTHOR_KEY = 'followup-author'

const get = (answers, id) => (answers || []).find((a) => a.id === id)?.answer
const fmt = (ts) => {
  const d = new Date(ts)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function loadAuthor() {
  try {
    return localStorage.getItem(AUTHOR_KEY) || ''
  } catch {
    return ''
  }
}
function saveAuthor(v) {
  try {
    localStorage.setItem(AUTHOR_KEY, v)
  } catch {
    /* 無法儲存就算了 */
  }
}

// 讀取所有需要的資料：12/23 問卷、許願牆、追蹤紀錄
function useChapterData() {
  const [state, setState] = useState({ loading: true, error: '', survey: [], wall: [], notes: [] })
  const load = useCallback(async () => {
    const [s, w, n] = await Promise.all([
      supabase
        .from('survey_responses')
        .select('respondent, answers, submitted_at')
        .eq('event_name', survey1223.eventName)
        .order('submitted_at'),
      supabase
        .from('survey_responses')
        .select('id, respondent, answers, submitted_at')
        .eq('event_name', wishBoard.eventName)
        .order('submitted_at'),
      supabase.from('member_followups').select('*').eq('chapter', CHAPTER).order('created_at'),
    ])
    const error = s.error?.message || w.error?.message || n.error?.message || ''
    setState({ loading: false, error, survey: s.data || [], wall: w.data || [], notes: n.data || [] })
  }, [])
  useEffect(() => {
    load()
  }, [load])
  return [state, load]
}

// 整理某位會員的資料
function memberInfo(name, data) {
  const resp = [...data.survey].reverse().find((r) => r.respondent === name) // 最新一份
  const a = resp?.answers
  const wishes = [...wishBoard.seedWishes, ...data.wall.filter((r) => get(r.answers, 'type') === 'wish')]
  const myWishes = wishes.filter((w) => w.respondent === name)
  const myHelps = data.wall
    .filter((r) => r.respondent === name && get(r.answers, 'type') === 'help')
    .map((h) => {
      const w = wishes.find((x) => x.id === get(h.answers, 'wish_id'))
      return `幫 ${w ? w.respondent : '?'} 找「${w ? get(w.answers, 'industry') : '?'}」：${get(h.answers, 'contact')}`
    })
  // 要追蹤的名單：問卷勾選的邀約、另外想邀的人、許願牆上答應幫忙的
  const items = []
  for (const x of get(a, 'invite_from_wall') || []) items.push({ label: x, from: '這週要行動的邀約' })
  const extra = get(a, 'invite_target')
  if (extra) items.push({ label: extra, from: '這週還想邀的人' })
  for (const x of myHelps) if (!items.some((i) => i.label === x)) items.push({ label: x, from: '許願牆：我可以幫忙' })
  const notes = data.notes.filter((n) => n.member === name)
  const latest = (item) => [...notes].reverse().find((n) => n.item === item && n.status)
  const owner = [...notes].reverse().find((n) => n.item === OWNER)?.note || ''
  const base = { resp }
  const side = (t, who) => {
    const last = [...notes].reverse().find((n) => n.item === `${TODO}${t.key}:${who}`)
    if (last) return { done: last.status === '完成', by: last.author, at: last.created_at, manual: true }
    if (t.auto?.[who]?.(base)) return { done: true, auto: true }
    return { done: false }
  }
  const todo = (t) => {
    const sides = Object.fromEntries(SIDES.map((w) => [w, side(t, w)]))
    return { sides, done: SIDES.every((w) => sides[w].done) }
  }
  const todoDone = ALL_TODOS.filter((t) => todo(t).done).length
  return { resp, a, myWishes, items, notes, latest, owner, todo, todoDone }
}

/* ---------------- 總覽 ---------------- */
export function MemberFollowupIndex() {
  const [data] = useChapterData()
  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto max-w-5xl px-4 py-5">
          <div className="text-xl font-bold">新天地 會員追蹤</div>
          <div className="text-xs text-slate-300">每位會員一頁：自我介紹、邀約名單、DnA 追蹤紀錄</div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {data.loading && <p className="text-gray-500">讀取中…</p>}
        {data.error && <p className="text-red-600">讀取失敗：{data.error}</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MEMBERS.map((m) => {
            const info = memberInfo(m, data)
            const done = info.items.filter((i) => ['已出席', '已入會'].includes(info.latest(i.label)?.status)).length
            return (
              <Link
                key={m}
                to={`/xintiandi/members/${encodeURIComponent(m)}`}
                className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-transparent hover:ring-slate-300"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-gray-900">{m}</span>
                  <span className="text-xs text-gray-500">{survey1223.industries[m]}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${info.owner ? 'bg-slate-800 text-white' : 'bg-gray-100 text-gray-500'}`}>
                    負責 DnA：{info.owner || '未指派'}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 ${info.resp ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>
                    {info.resp ? '已填問卷' : '尚未填問卷'}
                  </span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
                    名單 {info.items.length}｜已出席/入會 {done}
                  </span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-600">
                    待辦 {info.todoDone}/{ALL_TODOS.length}
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </main>
    </div>
  )
}

/* ---------------- 單一會員 ---------------- */
function Field({ label, children }) {
  if (!children || (Array.isArray(children) && !children.length)) return null
  return (
    <div>
      <div className="text-xs font-semibold text-gray-400">{label}</div>
      <div className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-gray-800">{children}</div>
    </div>
  )
}

function NoteForm({ member, item, author, onSaved, withStatus = true, initialStatus = '' }) {
  const [status, setStatus] = useState(initialStatus)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save(e) {
    e.preventDefault()
    if (!author) return setError('請先在頁面上方選擇你是哪位 DnA')
    if (!note.trim() && (!withStatus || status === initialStatus)) return setError('請寫下紀錄或更新狀態')
    setSaving(true)
    const { error } = await supabase.from('member_followups').insert({
      chapter: CHAPTER,
      member,
      item,
      status: withStatus ? status || null : null,
      note: note.trim() || null,
      author,
    })
    setSaving(false)
    if (error) setError(`儲存失敗：${error.message}`)
    else {
      setNote('')
      setError('')
      onSaved()
    }
  }
  return (
    <form onSubmit={save} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-start">
      {withStatus && (
        <select
          aria-label="狀態"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-10 rounded-lg border border-gray-300 bg-white px-2 text-sm"
        >
          <option value="">狀態</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      )}
      <input
        aria-label="追蹤紀錄"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="寫下追蹤紀錄，例如：12/26 已傳訊息，約下週喝咖啡"
        className="h-10 flex-1 rounded-lg border border-gray-300 px-3 text-sm"
      />
      <button
        type="submit"
        disabled={saving}
        className="h-10 shrink-0 rounded-lg bg-slate-800 px-4 text-sm font-semibold text-white disabled:opacity-60"
      >
        {saving ? '儲存中…' : '儲存'}
      </button>
      {error && <p className="text-xs text-red-600 sm:basis-full">{error}</p>}
    </form>
  )
}

function History({ notes }) {
  if (!notes.length) return null
  return (
    <ul className="mt-2 space-y-1 border-l-2 border-gray-200 pl-3">
      {[...notes].reverse().map((n) => (
        <li key={n.id} className="text-xs text-gray-600">
          <span className="text-gray-400">{fmt(n.created_at)}・{n.author || '—'}</span>
          {n.status && (
            <span className={`ml-2 rounded-full px-1.5 py-0.5 ${STATUS_STYLE[n.status] || 'bg-gray-100'}`}>{n.status}</span>
          )}
          {n.note && <span className="ml-2 text-gray-800">{n.note}</span>}
        </li>
      ))}
    </ul>
  )
}

export function MemberFollowupPage() {
  const { name: raw } = useParams()
  const name = decodeURIComponent(raw || '')
  const [data, reload] = useChapterData()
  const [author, setAuthorState] = useState(loadAuthor)
  const setAuthor = (v) => {
    setAuthorState(v)
    saveAuthor(v)
  }
  const info = useMemo(() => memberInfo(name, data), [name, data])
  const a = info.a

  async function setOwner(v) {
    await supabase.from('member_followups').insert({ chapter: CHAPTER, member: name, item: OWNER, note: v, author: author || null })
    reload()
  }

  async function toggleTodo(t, who, done) {
    if (!author) {
      alertMsg('請先在頁面上方選擇你是哪位 DnA')
      return
    }
    await supabase
      .from('member_followups')
      .insert({ chapter: CHAPTER, member: name, item: `${TODO}${t.key}:${who}`, status: done ? '完成' : '未完成', author })
    reload()
  }
  const [msg, alertMsg] = useState('')

  if (!MEMBERS.includes(name)) {
    return (
      <div className="p-8 text-center text-gray-600">
        找不到這位會員。<Link to="/xintiandi/members" className="underline">回會員追蹤</Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-4">
          <div>
            <div className="text-xs text-slate-300">新天地 會員追蹤</div>
            <div className="text-2xl font-bold">
              {name}
              <span className="ml-2 text-sm font-normal text-slate-300">{survey1223.industries[name]}</span>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-300">負責 DnA</span>
              <select
                value={info.owner}
                onChange={(e) => setOwner(e.target.value)}
                className="rounded-lg border border-slate-600 bg-slate-700 px-2 py-1.5 text-white"
              >
                <option value="">未指派</option>
                {DNA.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-300">我是</span>
              <select
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="rounded-lg border border-slate-600 bg-slate-700 px-2 py-1.5 text-white"
              >
                <option value="">選擇 DnA</option>
                {DNA.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <Link to="/xintiandi/members" className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20">
              ← 全部會員
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        {data.loading && <p className="text-gray-500">讀取中…</p>}
        {data.error && <p className="text-red-600">讀取失敗：{data.error}</p>}
        {msg && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {msg}
            <button type="button" onClick={() => alertMsg('')} className="ml-2 underline">
              知道了
            </button>
          </p>
        )}

        {/* 自我介紹 */}
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-gray-900">自我介紹</h2>
            <span className="text-xs text-gray-400">
              {info.resp ? `12/23 問卷・${fmt(info.resp.submitted_at)} 填寫` : '尚未填寫 12/23 問卷'}
            </span>
          </div>
          {info.resp ? (
            <div className="mt-3 space-y-3">
              <Field label="產品或服務帶來的價值">{get(a, 'intro_value')}</Field>
              <Field label="獨特之處">{get(a, 'intro_usp')}</Field>
              <Field label="想要的引薦">{get(a, 'intro_referral')}</Field>
              {get(a, 'intro_draft') && (
                <div className="rounded-lg bg-amber-50 p-3">
                  <div className="text-xs font-semibold text-amber-800">30 秒自我介紹文案</div>
                  <div className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-800">{get(a, 'intro_draft')}</div>
                </div>
              )}
              <Field label="邀約需要的協助">
                {[...(get(a, 'invite_help') || []), get(a, 'invite_help_other')].filter(Boolean).join('、')}
              </Field>
              <Field label="承諾">{(get(a, 'dna_commit') || []).map((c) => `✓ ${c}`).join('\n')}</Field>
            </div>
          ) : (
            <p className="mt-3 text-sm text-gray-500">這位會員還沒填問卷，可以提醒他填：{`/survey/xintiandi-1223`}</p>
          )}
          {info.myWishes.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-semibold text-gray-400">許願牆：想認識的行業</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {info.myWishes.map((w) => (
                  <span key={w.id} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700">
                    {get(w.answers, 'industry')}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 待辦 */}
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-gray-900">待辦事項</h2>
            <span className="text-xs text-gray-400">
              完成 {info.todoDone}/{ALL_TODOS.length}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500">每一項由會員和 DnA 各自確認，兩邊都勾了才算完成。</p>
          <ul className="mt-3 space-y-2">
            {ALL_TODOS.map((t, idx) => {
              const st = info.todo(t)
              return (
                <li
                  key={t.key}
                  className={`flex flex-col gap-2 rounded-lg border px-3 py-2.5 sm:flex-row sm:items-center ${st.done ? 'border-emerald-200 bg-emerald-50' : 'border-gray-200'}`}
                >
                  <span className="flex flex-1 items-start gap-2">
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${st.done ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                      {st.done ? '✓' : idx + 1}
                    </span>
                    <span className={`text-sm ${st.done ? 'text-gray-500 line-through' : 'text-gray-800'}`}>{t.text}</span>
                  </span>
                  <span className="flex shrink-0 gap-2 pl-7 sm:pl-0">
                    {SIDES.map((who) => {
                      const sd = st.sides[who]
                      return (
                        <label
                          key={who}
                          title={sd.manual ? `${sd.by || '—'}・${fmt(sd.at)}` : sd.auto ? '問卷已送出，自動確認' : ''}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${sd.done ? 'border-emerald-300 bg-white text-emerald-700' : 'border-gray-200 bg-white text-gray-500'}`}
                        >
                          <input
                            type="checkbox"
                            checked={sd.done}
                            onChange={(e) => toggleTodo(t, who, e.target.checked)}
                            className="h-3.5 w-3.5 accent-emerald-600"
                          />
                          {who === '會員' ? name : 'DnA'}確認
                          {sd.manual && <span className="text-gray-400">{fmt(sd.at).split(' ')[0]}</span>}
                        </label>
                      )
                    })}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        {/* 名單 */}
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">邀約名單</h2>
          <p className="text-xs text-gray-400">來自 12/23 問卷與許願牆；每一筆可以更新狀態、寫追蹤紀錄</p>
          {info.items.length === 0 && <p className="mt-3 text-sm text-gray-500">目前沒有名單。</p>}
          <ul className="mt-3 divide-y divide-gray-100">
            {info.items.map((it) => {
              const last = info.latest(it.label)
              return (
                <li key={it.label} className="py-3">
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="flex-1 text-sm font-semibold leading-relaxed text-gray-900">{it.label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[last?.status || '未聯繫']}`}>
                      {last?.status || '未聯繫'}
                    </span>
                  </div>
                  <div className="text-xs text-gray-400">{it.from}</div>
                  <NoteForm
                    key={`${it.label}-${last?.id || 'new'}`}
                    member={name}
                    item={it.label}
                    author={author}
                    onSaved={reload}
                    initialStatus={last?.status || ''}
                  />
                  <History notes={info.notes.filter((n) => n.item === it.label)} />
                </li>
              )
            })}
          </ul>
        </section>

        {/* 整體紀錄 */}
        <section className="rounded-xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">DnA 追蹤紀錄</h2>
          <p className="text-xs text-gray-400">自我介紹討論、一對一、其他想記下的事</p>
          <NoteForm member={name} item={null} author={author} onSaved={reload} withStatus={false} />
          <History notes={info.notes.filter((n) => n.item === null)} />
        </section>
      </main>
    </div>
  )
}
