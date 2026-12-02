-- When the year in review email was last sent from the Learner recap settings. Shown beside the
-- send button, and used to refuse a second send within a few minutes of the first.
--
-- No new policy: platform_settings' existing policies (public select, instructor or admin write)
-- cover new columns.

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS recap_email_sent_at timestamptz;
