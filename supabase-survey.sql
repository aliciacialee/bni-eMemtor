-- =============================================
-- 問卷回覆表（新天地 12/16 線上交流滿意度等）
-- 在 Supabase SQL Editor 執行一次即可
-- =============================================

create table if not exists survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id text not null,               -- 問卷代號，例如 xintiandi-2026-12-16
  respondent text not null,              -- 填答者（可為「不告訴你」）
  answers jsonb not null,                -- 其餘題目的答案
  created_at timestamptz default now()
);

create index if not exists idx_survey_responses_survey on survey_responses(survey_id);

-- 只開放新增與讀取，不開放修改、刪除
alter table survey_responses enable row level security;

create policy "anyone can submit"
  on survey_responses for insert
  to anon, authenticated
  with check (true);

create policy "anyone can read"
  on survey_responses for select
  to anon, authenticated
  using (true);
