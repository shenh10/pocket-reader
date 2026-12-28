CREATE TABLE IF NOT EXISTS public.papers (
  arxiv_id text PRIMARY KEY CHECK (arxiv_id ~ '^[0-9]{2}(0[1-9]|1[012])\.[0-9]{4,5}$'),
  slug text UNIQUE NOT NULL CHECK (slug = arxiv_id OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL, authors text, abstract text,
  arxiv_url text NOT NULL, pdf_url text, hf_url text,
  tags text[] NOT NULL DEFAULT '{}',
  tier text NOT NULL CHECK (tier IN ('top','picks','extra')),
  upvotes integer CHECK (upvotes >= 0), paper_date date NOT NULL,
  recommendation text NOT NULL, body_md text, content_hash text NOT NULL,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.papers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.papers FROM PUBLIC;
DROP POLICY IF EXISTS papers_read ON public.papers;
CREATE POLICY papers_read ON public.papers FOR SELECT USING (published = true);
DO $$
DECLARE reader text;
BEGIN
  FOR reader IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','aiinfra_app')
    AND oid <> (SELECT relowner FROM pg_class WHERE oid = 'public.papers'::regclass)
  LOOP
    EXECUTE format('REVOKE ALL ON public.papers FROM %I', reader);
    EXECUTE format('GRANT SELECT ON public.papers TO %I', reader);
  END LOOP;
END $$;
