-- Learners held in the outstanding cohort move to the alumni cohort once their bootcamp's access
-- period is over. Their courses were already closed while they owed, so they are not given the
-- 14-day notice: they move on the first daily run after the access end, and are welcomed.
--
-- What they still owe is written off in the same transaction: the enrollment is released, as
-- subscribing does (migration 171). Its payments, installments and receipts stay on record, and
-- released_at dates the write-off; every collection path (payments list, access recalculation,
-- daily sweep, reminders, the learner's banner) already ignores a released enrollment.

CREATE OR REPLACE FUNCTION public.graduate_outstanding_student(p_student_id uuid, p_cohort_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_alumni uuid; v_outstanding uuid; v_student public.students%ROWTYPE; v_access_end date;
BEGIN
  SELECT alumni_cohort_id, outstanding_cohort_id INTO v_alumni, v_outstanding
    FROM public.payment_config WHERE id='default';
  IF v_alumni IS NULL OR v_outstanding IS NULL OR p_cohort_id IN (v_alumni, v_outstanding) THEN RETURN false; END IF;
  SELECT * INTO v_student FROM public.students WHERE id=p_student_id FOR UPDATE;
  IF NOT FOUND OR v_student.cohort_id IS DISTINCT FROM v_outstanding
     OR v_student.original_cohort_id IS DISTINCT FROM p_cohort_id OR v_student.role <> 'student' THEN
    RETURN false;
  END IF;
  SELECT (c.end_date + make_interval(months => COALESCE(s.post_bootcamp_access_months, 3)))::date
    INTO v_access_end
    FROM public.cohorts c
    LEFT JOIN public.cohort_payment_settings s ON s.cohort_id = c.id
   WHERE c.id = p_cohort_id AND c.cohort_kind = 'bootcamp';
  IF v_access_end IS NULL OR v_access_end >= current_date THEN RETURN false; END IF;
  UPDATE public.students SET cohort_id=v_alumni, original_cohort_id=NULL WHERE id=p_student_id;
  UPDATE public.bootcamp_enrollments SET released_at=now(), updated_at=now()
   WHERE student_id=p_student_id AND released_at IS NULL;
  INSERT INTO public.bootcamp_graduations (student_id, cohort_id, moved_at)
  VALUES (p_student_id, p_cohort_id, now())
  ON CONFLICT (student_id, cohort_id) DO UPDATE SET moved_at = now()
    WHERE public.bootcamp_graduations.moved_at IS NULL;
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.graduate_outstanding_student(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.graduate_outstanding_student(uuid,uuid) TO service_role;
