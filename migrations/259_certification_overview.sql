-- Certifications: a long-form overview for the public page.
--
-- A certification had only a short description, which sits in the cover banner. There was no
-- place to explain what the certification covers, who it is for and what it proves, so the
-- overview carried the facts of the exam but none of its substance.
--
--   overview   rich text from the editor, cleaned on save (app/api/certifications), shown as the
--              first card on the overview. Additive and nullable: existing certifications simply
--              show no Overview card until an author writes one.

ALTER TABLE public.certifications ADD COLUMN IF NOT EXISTS overview text;
