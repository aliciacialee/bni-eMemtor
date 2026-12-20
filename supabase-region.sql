-- =============================================
-- 區域分會人數統計（A、B、C 區共用）
-- 在 Supabase SQL Editor 執行一次即可
-- =============================================

-- 分會清單：名稱、所屬區、狀態、啟動日都可在頁面上修改
create table if not exists region_chapters (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,                    -- 分會名稱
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

-- 初始分會（2026-12-20）；所屬區先空著，到頁面「分會設定」填
insert into region_chapters (name, status, launch_date, sort_order) values
  ('新太洋', 'launched',  null,         1),
  ('新中心', 'launched',  null,         2),
  ('新生活', 'launched',  null,         3),
  ('新遠想', 'launched',  null,         4),
  ('新兩',   'launched',  null,         5),
  ('新勢力', 'launched',  null,         6),
  ('新幸福', 'preparing', null,         7),
  ('新領袖', 'preparing', '2026-12-21', 8),
  ('新天地', 'preparing', '2027-01-26', 9)
on conflict (name) do nothing;
