-- "Available to everyone" becomes a layer on top of cohort and plan access instead of a
-- replacement for it, and can end on its own.
--
-- Free content is mostly a time-limited promotion. Until now turning the switch on required an
-- empty cohort list (migrations 174 and 186), so every promotion wiped the item's cohorts and plan
-- tags, and ending it meant rebuilding them by hand and re-sending assignment emails. Every access
-- check already reads "open to everyone OR in one of these cohorts", so keeping the cohorts while
-- the switch is on changes nobody's access; turning it off now returns the item to exactly the
-- access it had before.
--
-- free_until is the last day of the promotion (inclusive). The hourly subscription-expiry-sweep
-- turns the switch off once that day has passed (lib/free-promotions.ts). Empty means it stays
-- free until someone turns it off. A date only makes sense while the switch is on.

DO $$
DECLARE r record;
BEGIN
  -- Named in 174/186, but a database built from festman-fresh-schema.sql has the inline,
  -- auto-named version, so find them by what they check rather than by name.
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, c.conname
    FROM pg_constraint c
    WHERE c.contype = 'c'
      AND c.conrelid IN ('public.courses'::regclass, 'public.virtual_experiences'::regclass,
                         'public.learning_paths'::regclass, 'public.certifications'::regclass)
      AND pg_get_constraintdef(c.oid) ILIKE '%available_to_everyone%cardinality(cohort_ids)%'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;

ALTER TABLE public.courses             ADD COLUMN IF NOT EXISTS free_until date;
ALTER TABLE public.virtual_experiences ADD COLUMN IF NOT EXISTS free_until date;
ALTER TABLE public.learning_paths      ADD COLUMN IF NOT EXISTS free_until date;
ALTER TABLE public.certifications      ADD COLUMN IF NOT EXISTS free_until date;

ALTER TABLE public.courses             DROP CONSTRAINT IF EXISTS courses_free_until_needs_everyone;
ALTER TABLE public.courses             ADD CONSTRAINT courses_free_until_needs_everyone
  CHECK (free_until IS NULL OR available_to_everyone);
ALTER TABLE public.virtual_experiences DROP CONSTRAINT IF EXISTS virtual_experiences_free_until_needs_everyone;
ALTER TABLE public.virtual_experiences ADD CONSTRAINT virtual_experiences_free_until_needs_everyone
  CHECK (free_until IS NULL OR available_to_everyone);
ALTER TABLE public.learning_paths      DROP CONSTRAINT IF EXISTS learning_paths_free_until_needs_everyone;
ALTER TABLE public.learning_paths      ADD CONSTRAINT learning_paths_free_until_needs_everyone
  CHECK (free_until IS NULL OR available_to_everyone);
ALTER TABLE public.certifications      DROP CONSTRAINT IF EXISTS certifications_free_until_needs_everyone;
ALTER TABLE public.certifications      ADD CONSTRAINT certifications_free_until_needs_everyone
  CHECK (free_until IS NULL OR available_to_everyone);

-- A published path had to name a cohort or be open to everyone (migrations 023, 186). With open
-- access now ending on a date, a promoted path with no cohorts of its own must be able to fall
-- back to reaching nobody, as a course, experience or certification already can; otherwise the
-- sweep that ends the promotion fails on this constraint.
ALTER TABLE public.learning_paths DROP CONSTRAINT IF EXISTS check_published_requires_cohort;

-- save_learning_path (migration 227) writes a fixed column list, so free_until joins it.
CREATE OR REPLACE FUNCTION public.save_learning_path(
  p_path_id             uuid,
  p_instructor_id       uuid,
  p_expected_updated_at timestamptz,
  p_patch               jsonb,
  p_changed_track_ids   text[],
  p_core_changed        boolean
) RETURNS text LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_row public.learning_paths;
  v_new public.learning_paths;
BEGIN
  SELECT * INTO v_row FROM public.learning_paths
    WHERE id = p_path_id AND instructor_id = p_instructor_id AND updated_at = p_expected_updated_at
    FOR UPDATE;
  IF NOT FOUND THEN RETURN 'stale'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.learning_path_progress
    WHERE learning_path_id = p_path_id
      AND completed_at IS NOT NULL
      AND (track_id = ANY (p_changed_track_ids) OR (p_core_changed AND track_id IS NULL))
  ) THEN
    RETURN 'completed';
  END IF;

  v_new := jsonb_populate_record(v_row, COALESCE(p_patch, '{}'::jsonb));

  UPDATE public.learning_paths SET
    title                 = v_new.title,
    description           = v_new.description,
    cover_image           = v_new.cover_image,
    badge_image_url       = v_new.badge_image_url,
    item_ids              = v_new.item_ids,
    tracks                = v_new.tracks,
    tracks_optional       = v_new.tracks_optional,
    overview              = v_new.overview,
    skills                = v_new.skills,
    who_should_take       = v_new.who_should_take,
    tools                 = v_new.tools,
    cohort_ids            = v_new.cohort_ids,
    available_to_everyone = v_new.available_to_everyone,
    free_until            = v_new.free_until,
    status                = v_new.status,
    next_path_id          = v_new.next_path_id
  WHERE id = p_path_id;
  RETURN 'ok';
END $$;

REVOKE EXECUTE ON FUNCTION public.save_learning_path(uuid, uuid, timestamptz, jsonb, text[], boolean) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.save_learning_path(uuid, uuid, timestamptz, jsonb, text[], boolean) TO service_role;

COMMENT ON COLUMN public.courses.free_until IS
  'Last day of a free promotion (inclusive). The hourly sweep turns available_to_everyone off after it. Cohorts and plans are kept throughout.';
