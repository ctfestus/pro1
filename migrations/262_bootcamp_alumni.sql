-- Bootcamp alumni: a cohort, chosen in Payments settings, that bootcamp students move into once
-- their bootcamp and its post-bootcamp access period have ended. It has no content, so their
-- bootcamp courses close, while certificates, portfolio and handed-in work stay theirs.
--
-- The move itself is made by the daily outstanding sweep (lib/bootcamp-alumni.ts), 14 days after
-- a notice email. This migration adds the setting and the graduation record, lets an alumnus buy
-- a subscription (until now a bootcamp student could subscribe only with no cohort at all), and
-- keeps past assignment work readable, and closed to edits, once its author has left the cohort.

ALTER TABLE public.payment_config
  ADD COLUMN IF NOT EXISTS alumni_cohort_id uuid REFERENCES public.cohorts(id) ON DELETE SET NULL;

-- One row per learner and bootcamp cohort they graduated from: when the notice was claimed and
-- sent, and when they moved. It outlives the move, so a graduate is still known as one after
-- they subscribe (and leave the alumni cohort) or their subscription lapses. Written only by the
-- sweep with the service role; staff may read it.
CREATE TABLE IF NOT EXISTS public.bootcamp_graduations (
  student_id        uuid        NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  cohort_id         uuid        NOT NULL REFERENCES public.cohorts(id) ON DELETE CASCADE,
  notice_claimed_at timestamptz,
  notice_sent_at    timestamptz,
  moved_at          timestamptz,
  welcome_sent_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, cohort_id)
);
ALTER TABLE public.bootcamp_graduations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bootcamp_graduations: staff read" ON public.bootcamp_graduations;
CREATE POLICY "bootcamp_graduations: staff read" ON public.bootcamp_graduations FOR SELECT
  USING ((SELECT public.is_instructor_or_admin()));

-- True when the cohort is the configured alumni cohort.
CREATE OR REPLACE FUNCTION public.is_alumni_cohort(p_cohort_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT p_cohort_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payment_config WHERE id='default' AND alumni_cohort_id=p_cohort_id
  );
$$;
-- Signed-in learners may ask too: the student page uses it to tell an alumnus from a bootcamp
-- learner, and the answer says nothing beyond whether a cohort is the alumni one.
REVOKE EXECUTE ON FUNCTION public.is_alumni_cohort(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_alumni_cohort(uuid) TO authenticated, service_role;

-- Migration 173's rules, with the alumni cohort counted as no cohort, so an alumnus may move to
-- the individual model (subscribe).
CREATE OR REPLACE FUNCTION public.claim_student_enrollment_model(p_student_id uuid,p_requested_model text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_current text; v_cohort_id uuid; v_original_cohort_id uuid; v_free boolean;
BEGIN
  IF p_requested_model NOT IN ('bootcamp','individual') THEN RAISE EXCEPTION 'invalid enrollment model: %',p_requested_model; END IF;
  SELECT enrollment_model,cohort_id,original_cohort_id INTO v_current,v_cohort_id,v_original_cohort_id
  FROM public.students WHERE id=p_student_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'student % not found',p_student_id; END IF;
  IF v_current=p_requested_model THEN RETURN; END IF;
  v_free := (v_cohort_id IS NULL OR public.is_alumni_cohort(v_cohort_id)) AND v_original_cohort_id IS NULL;
  IF v_current IS NULL THEN
    IF p_requested_model='individual' AND NOT v_free THEN
      RAISE EXCEPTION 'remove this student from their bootcamp cohort before assigning an individual subscription' USING ERRCODE='unique_violation';
    END IF;
    UPDATE public.students SET enrollment_model=p_requested_model WHERE id=p_student_id;
    RETURN;
  END IF;
  IF v_current='bootcamp' AND p_requested_model='individual' AND v_free THEN
    UPDATE public.bootcamp_enrollments SET released_at=COALESCE(released_at,now()),updated_at=now()
    WHERE student_id=p_student_id AND released_at IS NULL;
    UPDATE public.students SET enrollment_model='individual' WHERE id=p_student_id;
    RETURN;
  END IF;
  IF v_current='individual' AND p_requested_model='bootcamp' AND v_free
     AND NOT EXISTS (SELECT 1 FROM public.individual_subscriptions WHERE student_id=p_student_id AND status='active')
     AND NOT EXISTS (SELECT 1 FROM public.subscription_payment_requests WHERE student_id=p_student_id AND status IN ('pending','confirmation_submitted')) THEN
    UPDATE public.students SET enrollment_model='bootcamp' WHERE id=p_student_id;
    RETURN;
  END IF;
  RAISE EXCEPTION 'student % already belongs to the % enrollment model',p_student_id,v_current USING ERRCODE='unique_violation';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_student_enrollment_model(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_student_enrollment_model(uuid,text) TO service_role;

-- Migration 191's request, with an alumnus allowed to be billed for a plan.
CREATE OR REPLACE FUNCTION public.create_individual_subscription_payment_request(
  p_student_id uuid, p_plan_id uuid, p_duration_months integer, p_amount numeric,
  p_currency text, p_due_date date, p_created_by uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_plan public.subscription_plans%ROWTYPE;
  v_plan_kind text;
  v_subscription public.individual_subscriptions%ROWTYPE;
  v_student_model text;
  v_student_cohort uuid;
  v_request_id uuid;
  v_currency text;
BEGIN
  IF p_duration_months NOT IN (1,3,6,12) THEN RAISE EXCEPTION 'durationMonths must be one of 1, 3, 6, or 12'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'amount must be greater than 0'; END IF;
  IF p_due_date IS NULL OR p_due_date < current_date THEN RAISE EXCEPTION 'payment deadline cannot be in the past'; END IF;
  v_currency := upper(btrim(COALESCE(p_currency,'')));
  IF v_currency='' THEN RAISE EXCEPTION 'currency is required'; END IF;

  SELECT enrollment_model,cohort_id INTO v_student_model,v_student_cohort FROM public.students WHERE id=p_student_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'student not found'; END IF;
  IF v_student_model='bootcamp' AND NOT public.is_alumni_cohort(v_student_cohort) THEN
    RAISE EXCEPTION 'bootcamp learners cannot purchase an individual subscription' USING ERRCODE='unique_violation';
  END IF;

  -- Under the lock above, so a checkout cannot appear between this and the insert below.
  IF EXISTS(
    SELECT 1 FROM public.paystack_subscription_transactions t
    WHERE t.student_id=p_student_id AND t.request_id IS NULL
      AND (t.status IN('initialized','pending','ongoing','processing','queued','needs_review')
           OR (t.status='success' AND t.processed_payment_id IS NULL))
  ) THEN
    RAISE EXCEPTION 'an online checkout is already open for this learner' USING ERRCODE='55006';
  END IF;

  SELECT * INTO v_plan FROM public.subscription_plans WHERE id=p_plan_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'subscription plan not found'; END IF;
  SELECT cohort_kind INTO v_plan_kind FROM public.cohorts WHERE id=v_plan.cohort_id;
  IF v_plan.status<>'active' OR v_plan_kind NOT IN ('legacy_individual','subscription_plan') THEN
    RAISE EXCEPTION 'subscription plan is not active or has an invalid access cohort';
  END IF;
  SELECT * INTO v_subscription FROM public.individual_subscriptions WHERE student_id=p_student_id;
  IF FOUND AND v_subscription.plan_id<>p_plan_id THEN RAISE EXCEPTION 'change the student plan before assigning a renewal payment'; END IF;

  INSERT INTO public.subscription_payment_requests(
    student_id,subscription_id,plan_id,plan_name,kind,duration_months,amount,currency,due_date,created_by
  ) VALUES (
    p_student_id,CASE WHEN v_subscription.id IS NULL THEN NULL ELSE v_subscription.id END,
    p_plan_id,v_plan.name,CASE WHEN v_subscription.id IS NULL THEN 'purchase' ELSE 'renewal' END,
    p_duration_months,p_amount,v_currency,p_due_date,p_created_by
  ) RETURNING id INTO v_request_id;
  RETURN jsonb_build_object('ok',true,'requestId',v_request_id,'planName',v_plan.name);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_individual_subscription_payment_request(uuid,uuid,integer,numeric,text,date,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_individual_subscription_payment_request(uuid,uuid,integer,numeric,text,date,uuid) TO service_role;

-- A learner keeps sight of every assignment they handed in, whatever cohort they are in now, so an
-- alumnus still finds their past submissions under Assignments. A definer function, because the
-- submissions policy reads assignments and a direct subquery here would recurse.
CREATE OR REPLACE FUNCTION public.has_submitted_assignment(p_assignment_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.assignment_submissions s
    WHERE s.assignment_id = p_assignment_id
      AND s.status <> 'draft'
      AND (s.student_id = (SELECT auth.uid()) OR (SELECT auth.uid()) = ANY (s.participants))
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_submitted_assignment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_submitted_assignment(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "assignments: select" ON public.assignments;
CREATE POLICY "assignments: select"
  ON public.assignments FOR SELECT
  USING (
    (SELECT public.is_instructor_or_admin())
    OR created_by = (SELECT auth.uid())
    OR (
      status = 'published'
      AND (
        public.is_bootcamp_cohort_member(cohort_ids)
        OR (group_ids && public.my_group_ids())
      )
    )
    -- Work handed in keeps its assignment readable, even once the assignment is closed.
    OR (status IN ('published','closed') AND public.has_submitted_assignment(id))
  );

-- The title and cover of each of the caller's own certificates. The cards read them from the
-- content tables under RLS, which hides a bootcamp course once its learner has moved to alumni:
-- the certificate stayed, but its card lost its name. Only the title and cover, never the course.
CREATE OR REPLACE FUNCTION public.my_certificate_titles()
RETURNS TABLE(certificate_id uuid, title text, cover_image text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT c.id, COALESCE(co.title, ve.title, lp.title), COALESCE(co.cover_image, ve.cover_image)
  FROM public.certificates c
  LEFT JOIN public.courses co ON co.id = c.course_id
  LEFT JOIN public.virtual_experiences ve ON ve.id = c.ve_id
  LEFT JOIN public.learning_paths lp ON lp.id = c.learning_path_id
  WHERE c.student_id = (SELECT auth.uid()) AND NOT c.revoked;
$$;
REVOKE EXECUTE ON FUNCTION public.my_certificate_titles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_certificate_titles() TO authenticated, service_role;

-- A group submission stays readable to everyone credited on it after the group is gone: moving
-- cohort removes group membership, which was the only way a participant could read it.
DROP POLICY IF EXISTS "assignment_submissions: select" ON public.assignment_submissions;
CREATE POLICY "assignment_submissions: select"
  ON public.assignment_submissions FOR SELECT
  USING (
    student_id = (SELECT auth.uid())
    OR (SELECT auth.uid()) = ANY (participants)
    OR group_id IN (SELECT group_id FROM public.group_members WHERE student_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin())
    OR EXISTS (SELECT 1 FROM public.students WHERE id = (SELECT auth.uid()) AND role = 'instructor')
    OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_id AND a.created_by = (SELECT auth.uid()))
  );

-- Edits only while the assignment is still assigned to the learner (their bootcamp cohort or
-- group). Work handed in before leaving the cohort becomes read-only.
DROP POLICY IF EXISTS "assignment_submissions: student update" ON public.assignment_submissions;
CREATE POLICY "assignment_submissions: student update"
  ON public.assignment_submissions FOR UPDATE
  USING (
    status IN ('draft','submitted')
    AND EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_submissions.assignment_id AND a.status = 'published'
      AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids()))
    AND (
      (group_id IS NULL AND student_id = (SELECT auth.uid()))
      OR EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = assignment_submissions.group_id
          AND student_id = (SELECT auth.uid())
          AND is_leader = true
      )
    )
  )
  WITH CHECK (
    status IN ('draft','submitted')
    AND EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_submissions.assignment_id AND a.status = 'published'
      AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids()))
    AND (
      (group_id IS NULL AND student_id = (SELECT auth.uid()))
      OR EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = assignment_submissions.group_id
          AND student_id = (SELECT auth.uid())
          AND is_leader = true
          AND public.valid_group_participants(
            assignment_submissions.group_id,
            assignment_submissions.participants
          )
          AND (
            assignment_submissions.status = 'draft'
            OR cardinality(assignment_submissions.participants) > 0
          )
      )
    )
  );

-- The move to the alumni cohort, in one transaction: the cohort change and the graduation record
-- land together or not at all. Rechecked under the row lock: still in that bootcamp cohort, not
-- held in the outstanding cohort, sent a notice (the sweep decides the day), and nothing unpaid
-- unless payment exempt. False when any of that no longer holds: the learner stays where they are.
CREATE OR REPLACE FUNCTION public.graduate_bootcamp_student(p_student_id uuid, p_cohort_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_alumni uuid; v_student public.students%ROWTYPE;
BEGIN
  SELECT alumni_cohort_id INTO v_alumni FROM public.payment_config WHERE id='default';
  IF v_alumni IS NULL OR v_alumni = p_cohort_id THEN RETURN false; END IF;
  SELECT * INTO v_student FROM public.students WHERE id=p_student_id FOR UPDATE;
  IF NOT FOUND OR v_student.cohort_id IS DISTINCT FROM p_cohort_id OR v_student.original_cohort_id IS NOT NULL
     OR v_student.role <> 'student' THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.bootcamp_graduations
                 WHERE student_id=p_student_id AND cohort_id=p_cohort_id
                   AND notice_sent_at IS NOT NULL AND moved_at IS NULL) THEN
    RETURN false;
  END IF;
  IF NOT v_student.payment_exempt AND EXISTS (
    SELECT 1 FROM public.bootcamp_enrollments
    WHERE student_id=p_student_id AND released_at IS NULL AND access_status NOT IN ('completed','waived')
  ) THEN
    RETURN false;
  END IF;
  UPDATE public.students SET cohort_id=v_alumni WHERE id=p_student_id;
  UPDATE public.bootcamp_graduations SET moved_at=now() WHERE student_id=p_student_id AND cohort_id=p_cohort_id;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.graduate_bootcamp_student(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.graduate_bootcamp_student(uuid,uuid) TO service_role;

-- A group submission's files stay readable to everyone credited on it, as the submission does.
-- Files are added or removed only while the assignment is still assigned to the learner: work
-- handed in before leaving the cohort is read-only, attachments included.
DROP POLICY IF EXISTS "assignment_submission_files: select" ON public.assignment_submission_files;
CREATE POLICY "assignment_submission_files: select"
  ON public.assignment_submission_files FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.assignment_submissions s
      WHERE s.id = submission_id AND (
        s.student_id = (SELECT auth.uid())
        OR (SELECT auth.uid()) = ANY (s.participants)
        OR (SELECT public.is_admin())
        OR EXISTS (SELECT 1 FROM public.students WHERE id = (SELECT auth.uid()) AND role = 'instructor')
        OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = s.assignment_id AND a.created_by = (SELECT auth.uid()))
      )
    )
  );
DROP POLICY IF EXISTS "assignment_submission_files: student upload" ON public.assignment_submission_files;
CREATE POLICY "assignment_submission_files: student upload"
  ON public.assignment_submission_files FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.assignment_submissions s
      JOIN public.assignments a ON a.id = s.assignment_id
      WHERE s.id = submission_id AND s.student_id = (SELECT auth.uid()) AND s.status != 'graded'
        AND a.status = 'published' AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids())
    )
  );
DROP POLICY IF EXISTS "assignment_submission_files: student delete own" ON public.assignment_submission_files;
CREATE POLICY "assignment_submission_files: student delete own"
  ON public.assignment_submission_files FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.assignment_submissions s
      JOIN public.assignments a ON a.id = s.assignment_id
      WHERE s.id = submission_id AND s.student_id = (SELECT auth.uid()) AND s.status = 'draft'
        AND a.status = 'published' AND (public.is_bootcamp_cohort_member(a.cohort_ids) OR a.group_ids && public.my_group_ids())
    )
  );

-- A released solution stays visible to the participants of a passing group submission after the
-- group is gone (migrations 145, 149, 150 required current group membership as well).
DROP POLICY IF EXISTS "assignment_solutions: released select" ON public.assignment_solutions;
CREATE POLICY "assignment_solutions: released select"
  ON public.assignment_solutions FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.assignment_submissions s
    JOIN public.assignments a ON a.id = s.assignment_id
    WHERE s.assignment_id = assignment_solutions.assignment_id
      AND s.status = 'graded'
      AND s.score IS NOT NULL
      AND s.score >= public.assignment_pass_mark(a.config)
      AND (
        s.student_id = (SELECT auth.uid())
        OR (
          s.group_id IS NOT NULL
          AND (SELECT auth.uid()) = ANY(s.participants)
        )
      )
  ));
