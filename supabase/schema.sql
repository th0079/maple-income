-- ==============================================================================
-- Maple Income (메이플스토리 인컴) - Supabase Database Schema & RLS Policies
-- 새 Supabase 프로젝트의 SQL Editor에서 1회 실행한다. (여러 번 실행해도 안전)
-- ==============================================================================

-- 사용자별 전체 데이터 스냅샷 (사용자당 1행)
-- 로컬 데이터 전체(API 키 제외)를 JSON → gzip → base64로 인코딩해 payload에 저장한다.
CREATE TABLE IF NOT EXISTS public.user_snapshots (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    payload TEXT NOT NULL,
    format_version INTEGER NOT NULL DEFAULT 1,
    app_version TEXT NOT NULL DEFAULT '',
    payload_bytes INTEGER NOT NULL DEFAULT 0,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 본인 행만 SELECT/INSERT/UPDATE/DELETE 가능
ALTER TABLE public.user_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_snapshots_isolate_policy" ON public.user_snapshots;
CREATE POLICY "user_snapshots_isolate_policy" ON public.user_snapshots
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
