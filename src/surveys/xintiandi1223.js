import { supabase } from '../lib/supabase'
import { wishBoard } from '../wishes/xintiandi1223'
import { chains } from '../wishes/chains'

// 新天地 2026/12/23 線上交流回饋＋30 秒自我介紹文案

const INDUSTRIES = {
  Anna: '退休金與保險傳承規劃',
  韋鴒: '生命禮儀',
  芷菱: '產物保險',
  Robin: 'AI 課程推廣',
  沛亞: '牙科諮詢',
  David: '私廚會所',
  Sylvie: '甜點外燴',
}
const DNA = ['Alicia（DnA）', '俞萱（DnA）', '政儒（DnA）']

// 讀取這位填答者在 12/23 許願牆上按「我可以幫忙」寫下的項目
async function loadMyHelps(respondent) {
  // 12/16 會議中，這位會員說過「可以邀約」的人脈（產業鏈表上的「可邀約」）
  const fromMatrix = chains.flatMap((c) =>
    c.items.filter(([, tag, who]) => tag === 'inv' && who === respondent).map(([name]) => `邀請「${name}」（我之前說過可以邀約）`),
  )
  const { data, error } = await supabase
    .from('survey_responses')
    .select('id, respondent, answers')
    .eq('event_name', wishBoard.eventName)
    .eq('event_date', wishBoard.eventDate)
  if (error) return fromMatrix
  const get = (r, id) => (r.answers || []).find((a) => a.id === id)?.answer
  const wishes = [...wishBoard.seedWishes, ...data.filter((r) => get(r, 'type') === 'wish')]
  const fromWall = data
    .filter((r) => r.respondent === respondent && get(r, 'type') === 'help')
    .map((h) => {
      const w = wishes.find((x) => x.id === get(h, 'wish_id'))
      const target = w ? `幫 ${w.respondent} 找「${get(w, 'industry')}」` : '許願牆上的認領'
      return `${target}：${get(h, 'contact')}`
    })
  return [...fromMatrix, ...fromWall]
}
const hasHelps = (_a, _r, ctx) => (ctx?.linked?.invite_from_wall || []).length > 0

const isMember = (_answers, respondent) => Boolean(INDUSTRIES[respondent])

export const survey = {
  eventName: '新天地 12/23 線上交流',
  eventDate: '2026-12-23',
  chapter: 'BNI NEXUS 新天地',
  title: '12/23 線上交流回饋＋自我介紹文案',
  intro:
    '謝謝你參加 12/23 的線上交流！請在 12/25（五）前填完。會員請一併寫下 30 秒自我介紹的草稿，DnA 會依你寫的內容，約你一起討論怎麼精煉。',
  respondentOptions: [...Object.keys(INDUSTRIES), ...DNA],
  industries: INDUSTRIES,
  // 送出成功後的提醒（只給會員看）
  doneNote: (respondent) =>
    INDUSTRIES[respondent]
      ? '請主動找 DnA（Alicia、俞萱、政儒）約時間，一起把你的 30 秒自我介紹精煉到最好。\n12/29（二）早上 7:00 早起練習會，就用這份自我介紹上場！'
      : null,
  sections: [
    {
      title: '整體感受',
      questions: [
        { id: 'overall', type: 'rating', label: '整體來說，你對這次線上交流的滿意度？', required: true },
      ],
    },
    {
      title: '本週環節',
      questions: [
        {
          id: 'case_share',
          type: 'rating',
          label: '何雅蘭、簡建中的合作案例分享，你的滿意度？',
          required: true,
        },
        { id: 'teammate', type: 'rating', label: '「找隊友時間」，你的滿意度？', required: true },
      ],
    },
    {
      title: '邀約行動',
      questions: [
        {
          id: 'invite_from_wall',
          type: 'linked',
          label: '這週你要行動的邀約是哪幾個？（可複選）',
          hint: '包含你之前說過可以邀約的人脈，以及今晚在許願牆按「我可以幫忙」寫下的內容。',
          loadOptions: loadMyHelps,
          showIf: hasHelps,
          required: true,
        },
        {
          id: 'invite_target',
          type: 'text',
          label: '這週我（還）想邀誰？',
          placeholder: '例如：做物理治療的朋友 王小明',
          rows: 2,
          // 許願牆上有認領紀錄的人，這題改為選填
          required: (a, r, ctx) => !hasHelps(a, r, ctx),
        },
        {
          id: 'invite_help',
          type: 'multi',
          label: '邀約時，你需要哪些協助？（可複選）',
          options: ['開口邀約', '怎麼介紹 BNI', '有人陪我去喝咖啡', '目前不需要協助', '其他'],
          required: true,
        },
        {
          id: 'invite_help_other',
          type: 'text',
          label: '你選了「其他」，需要什麼協助？',
          rows: 2,
          required: false,
          showIf: (answers) => (answers.invite_help || []).includes('其他'),
        },
        {
          id: 'dna_commit',
          type: 'confirm',
          label: '我的承諾',
          statements: [
            '我會在 2 天內主動和 DnA 團隊預約線上討論，一起規劃我的邀約行動。',
            '我會找 DnA 一起討論，設計我的 30 秒自我介紹及會員簡報。',
          ],
          required: true,
          showIf: isMember,
        },
      ],
    },
    {
      title: '30 秒自我介紹文案',
      showIf: isMember,
      showIndustry: true,
      questions: [
        {
          id: 'intro_value',
          type: 'text',
          label: '你的產品或服務，能幫客戶帶來什麼價值？',
          placeholder: '例如：幫家族企業規劃傳承，讓財富順利交棒。',
          rows: 3,
          required: true,
        },
        {
          id: 'intro_usp',
          type: 'text',
          label: '你的獨特之處：同行那麼多，客戶為什麼選你？',
          placeholder: '例如：20 年經驗、專做某一類客戶、別人沒有的服務流程',
          rows: 3,
          required: true,
        },
        {
          id: 'intro_referral',
          type: 'text',
          label: '你想要的引薦：越具體越好，寫出行業、職稱或一個情境',
          placeholder: '例如：正在辦公司家庭日的企業人資主管',
          rows: 3,
          required: true,
        },
        {
          id: 'intro_draft',
          type: 'text',
          label: '我的 30 秒自我介紹文案（自由發揮，選填）',
          placeholder: '把上面三點串起來，用你自己的話寫一段 30 秒的自我介紹',
          rows: 6,
          required: false,
        },
      ],
    },
    {
      title: '其他',
      questions: [
        {
          id: 'suggestion',
          type: 'text',
          label: '其他建議（選填）',
          placeholder: '想到什麼都可以寫',
          rows: 3,
          required: false,
        },
      ],
    },
  ],
}
