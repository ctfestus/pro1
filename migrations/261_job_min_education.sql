-- Job board: the lowest education a job asks for, so How you match can compare it with the
-- education on a student's profile. NULL (not set) and 'none' both mean no requirement is
-- shown. Anything more specific, such as the field of study, stays in qualifications.

ALTER TABLE public.job_opportunities ADD COLUMN IF NOT EXISTS min_education text;

ALTER TABLE public.job_opportunities DROP CONSTRAINT IF EXISTS job_opportunities_min_education_check;
ALTER TABLE public.job_opportunities ADD CONSTRAINT job_opportunities_min_education_check
  CHECK (min_education IS NULL OR min_education IN ('none','diploma','bachelor','master'));
