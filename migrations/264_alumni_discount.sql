-- The alumni offer: a percentage off a bootcamp alumnus's first subscription payment, open for 30
-- days from the day they move to the alumni cohort. One rate for every plan; empty means no offer.
-- The price is worked out by the server at checkout (lib/alumni-offer.ts); this only stores it.
ALTER TABLE public.payment_config
  ADD COLUMN IF NOT EXISTS alumni_discount_percent numeric(5,2);

ALTER TABLE public.payment_config
  DROP CONSTRAINT IF EXISTS payment_config_alumni_discount_percent;
ALTER TABLE public.payment_config
  ADD CONSTRAINT payment_config_alumni_discount_percent
    CHECK (alumni_discount_percent IS NULL OR (alumni_discount_percent > 0 AND alumni_discount_percent < 100));
