-- 260: private answers for "Check the AI" course exercises.
--
-- Students can read courses.questions, so the verdict, correct query and hidden data of these
-- exercises cannot live there. They go in a table students have no policy for, as
-- assignment_answer_keys does (migration 142). The course route reads it with the service role.

CREATE TABLE IF NOT EXISTS public.course_answer_keys (
  course_id   uuid        NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  question_id text        NOT NULL,
  key         jsonb       NOT NULL,  -- AnswerCheckKey in lib/answer-check.ts
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, question_id)
);

ALTER TABLE public.course_answer_keys ENABLE ROW LEVEL SECURITY;

-- Owning instructor or admin only. No student policy, so RLS denies students all access.
DROP POLICY IF EXISTS "course_answer_keys: instructor manage" ON public.course_answer_keys;
CREATE POLICY "course_answer_keys: instructor manage"
  ON public.course_answer_keys FOR ALL
  USING      ((SELECT public.is_instructor_or_admin()) AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND (c.user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()))))
  WITH CHECK ((SELECT public.is_instructor_or_admin()) AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = course_id AND (c.user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()))));

DROP TRIGGER IF EXISTS trg_course_answer_keys_updated_at ON public.course_answer_keys;
CREATE TRIGGER trg_course_answer_keys_updated_at
  BEFORE UPDATE ON public.course_answer_keys FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
