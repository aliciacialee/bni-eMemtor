-- =============================================
-- 活動問卷回覆表（所有活動問卷共用）
-- 在 Supabase SQL Editor 執行一次即可
-- =============================================

create table if not exists survey_responses (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,                       -- 活動名稱，例如「新天地 12/16 線上交流」
  event_date date not null,                       -- 活動日期
  respondent text not null,                       -- 填答者（可為「不告訴你」）
  answers jsonb not null,                         -- 問卷內容：[{ id, question, answer }, ...]
  submitted_at timestamptz not null default now() -- 填答時間
);

create index if not exists idx_survey_responses_event on survey_responses(event_name, event_date);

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

-- =============================================
-- 會員追蹤紀錄（DnA 追蹤每位會員的邀約名單）
-- 已於 2026-12-24 建立；只開放新增與讀取
-- =============================================
create table if not exists member_followups (
  id uuid primary key default gen_random_uuid(),
  chapter text not null default '新天地',
  member text not null,
  item text,          -- 名單項目；null = 整體紀錄；'__owner__' = 負責 DnA
  status text,
  note text,
  author text,
  created_at timestamptz not null default now()
);
