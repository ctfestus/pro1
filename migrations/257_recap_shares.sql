-- Learner recap links: a learner can turn their recap into a link anyone can open
-- (/recap/<code>). Off until the learner creates it; deleting the row turns the link off.
--
-- The row keeps a copy of the recap as it was when the link was made (only what the slides show)
-- and the learner's name, so the public page needs nothing else of theirs. The code is random, so
-- links cannot be guessed from names. One link per learner per period.
--
-- Written and read through the server (service role): learners create and remove links through
-- /api/student/recap/share, and the public page reads by code. Learners may also read their own.

BEGIN;

CREATE TABLE IF NOT EXISTS public.recap_shares (
  code          text        PRIMARY KEY,
  student_id    uuid        NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  period_from   date        NOT NULL,
  period_to     date        NOT NULL,
  learner_name  text        NOT NULL DEFAULT '',
  recap         jsonb       NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, period_from, period_to)
);

ALTER TABLE public.recap_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recap_shares_own_select ON public.recap_shares;
CREATE POLICY recap_shares_own_select ON public.recap_shares
  FOR SELECT TO authenticated USING (student_id = auth.uid());

COMMIT;
