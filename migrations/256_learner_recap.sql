-- The learner recap's setting: whether it shows, the period it covers and when learners see it.
--
-- On by default. While the four dates are null (never saved) the recap covers the calendar year
-- and shows from 1 December to 31 January, every year, with nobody opening the setting. Saving
-- it on the Platform page stores all four dates, which then stay as saved.
--
-- No new policy: platform_settings' existing policies (public select, instructor or admin write)
-- cover new columns.

BEGIN;

ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS recap_enabled      boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS recap_preset       text    NOT NULL DEFAULT 'year',
  ADD COLUMN IF NOT EXISTS recap_period_start date,
  ADD COLUMN IF NOT EXISTS recap_period_end   date,
  ADD COLUMN IF NOT EXISTS recap_show_from    date,
  ADD COLUMN IF NOT EXISTS recap_show_until   date;

-- Dropped first, so the migration can be run again.
ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_recap_preset_check,
  DROP CONSTRAINT IF EXISTS platform_settings_recap_dates_check;

-- The four dates are all null or all set.
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_recap_preset_check
    CHECK (recap_preset IN ('year', 'first', 'second', 'custom')),
  ADD CONSTRAINT platform_settings_recap_dates_check CHECK (
    num_nonnulls(recap_period_start, recap_period_end, recap_show_from, recap_show_until) = 0
    OR (num_nonnulls(recap_period_start, recap_period_end, recap_show_from, recap_show_until) = 4
        AND recap_period_start <= recap_period_end AND recap_show_from <= recap_show_until)
  );

COMMIT;
