-- Old memory may include browser snapshots. Keep it out of trusted reads until
-- Coach regenerates it from the owner's server-side records.
ALTER TABLE public.coach_knowledge_bases
  ADD COLUMN source_version smallint NOT NULL DEFAULT 0;

DROP POLICY "Users manage own coach knowledge" ON public.coach_knowledge_bases;
CREATE POLICY "Users read own coach knowledge" ON public.coach_knowledge_bases
  FOR SELECT TO authenticated USING (user_id = auth.uid());

REVOKE ALL ON public.coach_knowledge_bases FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.coach_knowledge_bases TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.coach_knowledge_bases TO service_role;
