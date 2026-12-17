// 新天地 2026/12/16 線上交流滿意度問卷

const MEMBERS = ['Anna', '韋鴒', '芷菱', 'Robin', '沛亞', 'David', 'Sylvie', 'Thomas']
const AMBASSADORS = ['俞萱（助理大使）', '政儒（助理大使）']

export const survey = {
  eventName: '新天地 12/16 線上交流',
  eventDate: '2026-12-16',
  chapter: 'BNI NEXUS 新天地',
  title: '12/16 線上交流｜滿意度問卷',
  intro: '謝謝你參加 12/16 的線上交流！花 2 分鐘告訴我們你的感受，幫助下一次辦得更好。',
  respondentOptions: [...MEMBERS, ...AMBASSADORS, '不告訴你'],
  sections: [
    {
      title: '整體感受',
      questions: [
        { id: 'overall', type: 'rating', label: '整體來說，你對這次線上交流的滿意度？', required: true },
      ],
    },
    {
      title: '時長',
      questions: [
        {
          id: 'duration_feel',
          type: 'single',
          label: '這次活動總共 90 分鐘，你覺得：',
          options: ['太短，還想多聊', '剛好', '有點長', '太長'],
          required: true,
        },
        {
          id: 'ideal_duration',
          type: 'single',
          label: '之後的線上交流，你覺得多長最理想？',
          options: ['60 分鐘', '75 分鐘', '90 分鐘', '120 分鐘'],
          required: true,
        },
      ],
    },
    {
      title: '三個環節',
      questions: [
        { id: 'part1', type: 'rating', label: '第一環節「自我介紹」，你的滿意度？', required: true },
        {
          id: 'part2',
          type: 'rating',
          label: '第二環節「我能解決什麼問題與最近的成就感」，你的滿意度？',
          required: true,
        },
        {
          id: 'part3',
          type: 'rating',
          label: '第三環節「想認識的人與我可以介紹的人」，你的滿意度？',
          required: true,
        },
      ],
    },
    {
      title: '實際效果',
      questions: [
        {
          id: 'follow_up',
          type: 'single',
          label: '這次活動後，你有沒有想進一步聯繫的會員？',
          options: ['有，已經聯繫了', '有，還沒聯繫', '還沒有'],
          required: true,
        },
        {
          id: 'follow_up_members',
          type: 'multi',
          label: '想聯繫的是哪幾位？（選填，可複選）',
          options: [...MEMBERS, ...AMBASSADORS],
          required: false,
        },
      ],
    },
    {
      title: '開放建議',
      questions: [
        {
          id: 'suggestion',
          type: 'text',
          label: '下次線上交流，你希望加入或改變什麼？（選填）',
          required: false,
        },
      ],
    },
  ],
}

export const allQuestions = survey.sections.flatMap((s) => s.questions)
