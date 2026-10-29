-- =============================================
-- BNI 新太洋 分會管理工具 - Supabase Schema
-- =============================================

-- 會員資料表
create table members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  profession text not null,          -- 專業別
  join_date date not null,           -- 入會日
  renewal_date date not null,        -- 續約日
  phone text,                        -- 電話
  status text not null default 'active' check (status in ('active', 'inactive')),  -- 在籍/離會
  admin_group integer check (admin_group between 1 and 5),  -- 行政小組（1–5）
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 五分鐘專講記錄表
create table presentations (
  id uuid primary key default gen_random_uuid(),
  date date not null,                -- 專講日期
  slot integer not null check (slot in (1, 2)),  -- 當週第1或第2位
  member_id uuid references members(id) on delete set null,
  speaker_name text not null,        -- 主講人姓名（保留避免會員被刪時資料消失）
  profession text,                   -- 專業別（同上）
  topic text,                        -- 產業主題，null代表「市調中」
  referral_target text,              -- 引薦對象
  introducer text,                   -- 引言人
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(date, slot)
);

-- 每週專講 slots 管理表（用於排程）
create table weekly_slots (
  id uuid primary key default gen_random_uuid(),
  friday_date date not null unique,  -- 該週五日期
  is_active boolean not null default true,  -- false = 關閉該週專講
  cancel_reason text,                -- 關閉原因（如：國定假日、BOD日）
  created_at timestamptz default now()
);

-- 一對一配對記錄表
create table one_on_ones (
  id uuid primary key default gen_random_uuid(),
  member1_id uuid not null references members(id) on delete cascade,
  member2_id uuid not null references members(id) on delete cascade,
  completed_at date not null default current_date,
  created_at timestamptz default now(),
  check (member1_id::text < member2_id::text),  -- 確保較小的 UUID 永遠是 member1
  unique(member1_id, member2_id)
);

create index idx_one_on_ones_member1 on one_on_ones(member1_id);
create index idx_one_on_ones_member2 on one_on_ones(member2_id);

-- 更新時間自動觸發器
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger members_updated_at
  before update on members
  for each row execute function update_updated_at();

create trigger presentations_updated_at
  before update on presentations
  for each row execute function update_updated_at();

-- 索引
create index idx_presentations_date on presentations(date);
create index idx_presentations_member_id on presentations(member_id);
create index idx_members_renewal_date on members(renewal_date);
create index idx_members_status on members(status);
create index idx_weekly_slots_friday on weekly_slots(friday_date);
