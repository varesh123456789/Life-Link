-- Migration: 202610210001_karishma_text_rag_mvp.sql
-- Karishma Text-RAG MVP Schema
-- Enables pgvector, creates ai_sources, ai_knowledge_chunks, and vector matching RPC.

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- 2. Create ai_sources table (Authoritative Source Manifest)
CREATE TABLE IF NOT EXISTS public.ai_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('document', 'guideline', 'faq', 'medical_authority', 'platform_doc')),
    authority TEXT NOT NULL, -- e.g., 'Life-Link', 'WHO', 'NBTC'
    url TEXT,
    version TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ai_sources_title_version UNIQUE (title, version)
);

-- 3. Create ai_knowledge_chunks table (768-dim Embeddings for gemini-embedding-001)
CREATE TABLE IF NOT EXISTS public.ai_knowledge_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id UUID NOT NULL REFERENCES public.ai_sources(id) ON DELETE CASCADE,
    chunk_text TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    page_number INTEGER,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding extensions.vector(768) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Create Indexes
CREATE INDEX IF NOT EXISTS idx_ai_sources_type ON public.ai_sources(source_type);
CREATE INDEX IF NOT EXISTS idx_ai_knowledge_chunks_source_id ON public.ai_knowledge_chunks(source_id);
CREATE INDEX IF NOT EXISTS idx_ai_knowledge_chunks_chunk_index ON public.ai_knowledge_chunks(source_id, chunk_index);

-- Vector similarity index using HNSW with cosine distance
CREATE INDEX IF NOT EXISTS idx_ai_knowledge_chunks_embedding
    ON public.ai_knowledge_chunks
    USING hnsw (embedding extensions.vector_cosine_ops);

-- 5. Row Level Security (RLS)
ALTER TABLE public.ai_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- Read policies: Authenticated users can select (direct anonymous access revoked; external access via RPC)
CREATE POLICY "ai_sources_authenticated_select" ON public.ai_sources
    FOR SELECT TO authenticated
    USING (true);

CREATE POLICY "ai_knowledge_chunks_authenticated_select" ON public.ai_knowledge_chunks
    FOR SELECT TO authenticated
    USING (true);

-- Write policies: Restricted strictly to super_admin and service_role
CREATE POLICY "ai_sources_service_role_all" ON public.ai_sources
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

CREATE POLICY "ai_knowledge_chunks_service_role_all" ON public.ai_knowledge_chunks
    FOR ALL TO service_role
    USING (true)
    WITH CHECK (true);

-- 6. RPC: match_ai_knowledge_chunks
-- Cosine similarity: 1 - (embedding <=> query_embedding)
CREATE OR REPLACE FUNCTION public.match_ai_knowledge_chunks(
    query_embedding extensions.vector(768),
    match_threshold FLOAT DEFAULT 0.65,
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    source_id UUID,
    source_title TEXT,
    source_authority TEXT,
    chunk_text TEXT,
    chunk_index INT,
    metadata JSONB,
    similarity FLOAT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    safe_match_count INT;
    safe_threshold FLOAT;
BEGIN
    safe_match_count := LEAST(GREATEST(COALESCE(match_count, 5), 1), 20);
    safe_threshold := COALESCE(match_threshold, 0.65);

    RETURN QUERY
    SELECT
        c.id,
        c.source_id,
        s.title AS source_title,
        s.authority AS source_authority,
        c.chunk_text,
        c.chunk_index,
        c.metadata,
        (1 - (c.embedding <=> query_embedding))::FLOAT AS similarity
    FROM public.ai_knowledge_chunks c
    JOIN public.ai_sources s ON s.id = c.source_id
    WHERE (1 - (c.embedding <=> query_embedding)) >= safe_threshold
    ORDER BY c.embedding <=> query_embedding ASC
    LIMIT safe_match_count;
END;
$$;

-- Grant execution permissions on the RPC
GRANT EXECUTE ON FUNCTION public.match_ai_knowledge_chunks(extensions.vector(768), FLOAT, INT)
    TO authenticated, anon, service_role;
