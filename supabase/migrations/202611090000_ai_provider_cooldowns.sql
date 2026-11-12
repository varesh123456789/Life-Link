-- Migration: 202611090000_ai_provider_cooldowns.sql
-- Description: Multi-instance distributed cooldown and rate-limit tracking for Karishma AI providers (Gemini, Groq, OpenRouter)

CREATE TABLE IF NOT EXISTS public.ai_provider_cooldowns (
    provider TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational', 'cooling_down', 'daily_quota_exhausted')),
    cooldown_until TIMESTAMPTZ,
    retry_after_seconds INTEGER,
    reason TEXT,
    last_error_code TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE public.ai_provider_cooldowns ENABLE ROW LEVEL SECURITY;

-- Allow service role full access
DROP POLICY IF EXISTS "Service role can manage ai_provider_cooldowns" ON public.ai_provider_cooldowns;
CREATE POLICY "Service role can manage ai_provider_cooldowns"
    ON public.ai_provider_cooldowns
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Allow authenticated and anon to read cooldown status (to inform frontend fallback state if queried directly)
DROP POLICY IF EXISTS "Anyone can view ai_provider_cooldowns" ON public.ai_provider_cooldowns;
CREATE POLICY "Anyone can view ai_provider_cooldowns"
    ON public.ai_provider_cooldowns
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Seed initial records for the three providers
INSERT INTO public.ai_provider_cooldowns (provider, status, updated_at)
VALUES 
    ('gemini', 'operational', timezone('utc'::text, now())),
    ('groq', 'operational', timezone('utc'::text, now())),
    ('openrouter', 'operational', timezone('utc'::text, now()))
ON CONFLICT (provider) DO NOTHING;

