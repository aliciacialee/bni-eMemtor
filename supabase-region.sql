-- =============================================
-- 區域分會人數統計（A、B、C 區共用）
-- 在 Supabase SQL Editor 執行一次即可
-- =============================================

-- 分會清單：名稱、所屬區、狀態、啟動日都可在頁面上修改
create table if not exists region_chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,                    -- 分會名稱
  name_en text,                                 -- 英文名（可空白）
  zone text check (zone in ('A', 'B', 'C')),    -- 所屬區；null = 尚未分區
  status text not null default 'launched'
    check (status in ('launched', 'preparing')),-- 已啟動 / 籌備中
  launch_date date,                             -- 啟動日；null = 未定
  sort_order integer not null default 0,
  created_at timestamptz default now()
);

-- 每日人數：每個分會每天一筆，同一天再存會覆蓋
create table if not exists region_chapter_counts (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references region_chapters(id) on delete cascade,
  report_date date not null,                    -- 統計日
  joined integer not null default 0,            -- 已入會
  confirmed integer not null default 0,         -- 確定入會
  prospective integer not null default 0,       -- 準備加入
  at_risk integer not null default 0,           -- 未來三個月可能流失
  note text,
  updated_at timestamptz default now(),
  unique (chapter_id, report_date)
);

create index if not exists idx_region_counts_date on region_chapter_counts(report_date);

-- 與其他資料表一致（Stage 1）：停用 RLS，導入登入後再改回
alter table region_chapters       disable row level security;
alter table region_chapter_counts disable row level security;

-- 初始分會（2026-12-21 更新）；所屬區先空著，到頁面「分會設定」填
insert into region_chapters (name, name_en, status, launch_date, sort_order) values
  ('新天地', 'Nexus',     'preparing', '2027-01-26', 1),
  ('新領袖', 'Leaders',   'preparing', '2026-12-21', 2),
  ('新幸福', 'Happiness', 'preparing', null,         3),
  ('新太洋', null,        'launched',  null,         4),
  ('新同心', null,        'launched',  null,         5),
  ('新生活', null,        'launched',  null,         6),
  ('新元享', null,        'launched',  null,         7),
  ('新能量', null,        'launched',  null,         8),
  ('新勢力', null,        'launched',  null,         9)
on conflict (name) do nothing;

-- 區域會員名單：由 BNI「會員資格會期報告」與「會員資格到期報告」合併匯入
-- 同一分會同名者視為同一人，重新匯入時以最新報告覆蓋
create table if not exists region_members (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references region_chapters(id) on delete cascade,
  surname text not null,                -- 姓
  given_name text not null,             -- 名
  first_start_date date,                -- 累計開始日期（第一次入會）
  current_start_date date,              -- 最近開始日期（本期）
  total_tenure_months integer,          -- 累計會齡（月）
  current_tenure_months integer,        -- 本期會齡（月）
  membership_status text,               -- 會員資格狀態：現任／待定續約
  expiry_date date,                     -- 到期日
  auto_renewal boolean,                 -- 自動續約
  report_date date,                     -- 報告日期
  updated_at timestamptz default now(),
  unique (chapter_id, surname, given_name)
);
create index if not exists idx_region_members_expiry on region_members(expiry_date);
alter table region_members disable row level security;

-- 區域行事曆：由「2026-2027 AVCA區域 行事曆」2027 分頁整理匯入
-- 連續兩天的課（M1、M2）合併為一筆（start_date～end_date）；上午、下午場合併為同一筆的 time_text
create table if not exists region_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  start_date date not null,
  end_date date not null,
  time_text text,                       -- 例：09:00-12:00、14:00-17:00
  location text,
  note text,
  category text,                        -- 國家培訓（M1、M2、工作坊）／區域培訓／會議／大型活動
  source text default '2026-2027 AVCA區域 行事曆',
  created_at timestamptz default now()
);
create index if not exists idx_region_events_start on region_events(start_date);
alter table region_events disable row level security;
