-- Opportunities: jobs and internships that staff post for students (Release 1).
--
-- Staff (admins and instructors) publish directly; there is no approval step and no employer
-- account in this release. Students apply on the employer's own site or by email, so nothing
-- about an application is stored here.
--
--   partner_id        set when the job is a partner's: its logo, cover and description show
--                     under About the company. NULL for an external company. ON DELETE SET
--                     NULL keeps the job, which then reads as an external company's.
--   company_name      always stored, so a job keeps its company if the partner is deleted.
--   company_logo      an external company's logo. A partner job shows the partner's logo.
--   deadline          the last day to apply. The job is open through the end of that day in
--                     UTC. "Expired" is never stored: lists compare deadline with today.
--   responsibilities  and qualifications: one item per line, shown as bullet points.
--   search_text       title, company and skills in lower case, written by the API, so the
--                     student search runs in the database.
--   status            published or closed. Closing hides a job at once; reopening shows it.
--
-- Reads and writes go through app/api/opportunities and app/api/partners/jobs with the
-- service role. RLS still limits direct table access to staff.
--
-- partners.cover_url: a wide image shown at the top of About the company on a partner's jobs.

ALTER TABLE public.partners ADD COLUMN IF NOT EXISTS cover_url text;

CREATE TABLE IF NOT EXISTS public.job_opportunities (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id        uuid        REFERENCES public.partners(id) ON DELETE SET NULL,
  company_name      text        NOT NULL,
  company_logo      text,
  title             text        NOT NULL,
  employment_type   text        NOT NULL
                                  CHECK (employment_type IN ('full_time','part_time','internship','national_service','contract','freelance','graduate_trainee','other')),
  work_mode         text        NOT NULL CHECK (work_mode IN ('on_site','hybrid','remote')),
  location          text        NOT NULL,
  deadline          date        NOT NULL,
  salary            text,
  description       text        NOT NULL,
  responsibilities  text        NOT NULL,
  qualifications    text,
  skills            text[]      NOT NULL DEFAULT '{}',
  application_url   text        CHECK (application_url ~ '^https://[^/?#@[:space:]]+\.[^/?#@[:space:]]+([/?#][^[:space:]]*)?$'),
  application_email text        CHECK (application_email ~ '^[^[:space:]@<>()",;:?&=/\\]+@[^[:space:]@<>()",;:?&=/\\]+\.[^[:space:]@<>()",;:?&=/\\]+$'),
  search_text       text        NOT NULL DEFAULT '',
  status            text        NOT NULL DEFAULT 'published' CHECK (status IN ('published','closed')),
  created_by        uuid        REFERENCES public.students(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT job_opportunities_one_application_method
    CHECK ((application_url IS NULL) <> (application_email IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_job_opportunities_open
  ON public.job_opportunities (deadline) WHERE status = 'published';

DROP TRIGGER IF EXISTS trg_job_opportunities_updated_at ON public.job_opportunities;
CREATE TRIGGER trg_job_opportunities_updated_at
  BEFORE UPDATE ON public.job_opportunities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.job_opportunities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Instructors manage job opportunities" ON public.job_opportunities;
CREATE POLICY "Instructors manage job opportunities"
  ON public.job_opportunities FOR ALL TO authenticated
  USING ((SELECT public.is_instructor_or_admin()))
  WITH CHECK ((SELECT public.is_instructor_or_admin()));
