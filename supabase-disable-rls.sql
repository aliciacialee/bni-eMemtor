-- Stage 1：停用 RLS，允許公開讀寫（無需登入）
-- Stage 2 導入 Auth 後再改回 RLS + policies

ALTER TABLE members       DISABLE ROW LEVEL SECURITY;
ALTER TABLE presentations DISABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_slots  DISABLE ROW LEVEL SECURITY;
ALTER TABLE one_on_ones   DISABLE ROW LEVEL SECURITY;
