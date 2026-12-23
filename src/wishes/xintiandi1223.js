// 新天地 12/23 線上交流｜許願牆（找隊友互動）
// 資料存在 survey_responses：answers 內 type = 'wish'（許願）或 'help'（認領）

export const wishBoard = {
  eventName: '新天地 12/23 許願牆',
  eventDate: '2026-12-23',
  chapter: 'BNI NEXUS 新天地',
  title: '12/23 許願牆',
  basePath: '/wish/xintiandi-1223',
  people: [
    'Anna',
    '韋鴒',
    '芷菱',
    'Robin',
    '沛亞',
    'David',
    'Sylvie',
    'Alicia（DnA）',
    '俞萱（DnA）',
    '政儒（DnA）',
    '簡建中',
    '何雅蘭',
  ],
  // 12/16 會議中會員說過「想認識」的對象，預先放上願望牆
  seedWishes: [
    ['Anna', '地政士（代書）'],
    ['Anna', '會計師'],
    ['Anna', '民事律師'],
    ['Anna', '勞資顧問'],
    ['韋鴒', '保險主管'],
    ['韋鴒', '資產傳承講座合作單位'],
    ['韋鴒', '人力仲介'],
    ['韋鴒', '長照服務'],
    ['沛亞', '輕醫美（簡單雷射）'],
    ['沛亞', '美髮'],
    ['David', '醫師'],
  ].map(([respondent, industry], i) => ({
    id: `seed-${i + 1}`,
    respondent,
    answers: [
      { id: 'type', answer: 'wish' },
      { id: 'industry', answer: industry },
    ],
  })),
}
