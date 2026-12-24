-- A display name for each tool, set under Site Settings, Tool logos.
--
-- `name` is the lookup key and has to stay lower-case, so it was also what the course and path
-- editors showed. `label` is what people read instead; empty means the name is tidied automatically
-- (toolLabel in lib/tool-icons.ts). Renaming never touches the key, so tagged content keeps its logo.
--
-- `image` becomes optional so a built-in tool can be renamed without uploading a logo for it.

ALTER TABLE public.tool_icons
  ADD COLUMN IF NOT EXISTS label text CHECK (length(btrim(label)) BETWEEN 1 AND 80);

ALTER TABLE public.tool_icons ALTER COLUMN image DROP NOT NULL;

NOTIFY pgrst, 'reload schema';
