-- =============================================
-- 新會員入會流程表
-- 在 Supabase SQL Editor 執行一次即可
-- =============================================

create table if not exists onboardings (
  id uuid primary key default gen_random_uuid(),
  name text not null,                         -- 姓名
  profession text not null,                   -- 行業別
  chain_code text,                            -- 產業鏈代碼；null = 候補（尚未確定）
  mentor text,                                -- 導師
  admin_group smallint check (admin_group between 1 and 5),  -- 行政小組 1–5
  notes text,                                 -- 備註
  steps jsonb not null default '{}'::jsonb,   -- 各步驟完成日：{ "interview": "2026-12-20", ... }
  oath_date date,                             -- 入會宣誓日（= 會員入會日）
  member_id uuid references members(id) on delete set null,  -- 宣誓後同步建立的會員
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'cancelled')),  -- 進行中 / 已出村 / 已中止
  completed_at date,                          -- 公告出村日
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_onboardings_status on onboardings(status);

drop trigger if exists onboardings_updated_at on onboardings;
create trigger onboardings_updated_at
  before update on onboardings
  for each row execute function update_updated_at();

-- 與其他資料表一致（Stage 1）：停用 RLS，導入登入後再改回
alter table onboardings disable row level security;

-- 既有資料表補欄位（2026-12-22）
alter table onboardings add column if not exists admin_group smallint check (admin_group between 1 and 5);
