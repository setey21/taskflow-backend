BEGIN;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS created_by BIGINT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

UPDATE public.tasks
SET updated_at = created_at
WHERE updated_at IS NULL;

ALTER TABLE public.tasks
  ALTER COLUMN updated_at SET DEFAULT CURRENT_TIMESTAMP,
  ALTER COLUMN updated_at SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tasks_created_by_fkey'
      AND conrelid = 'public.tasks'::regclass
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_created_by_fkey
      FOREIGN KEY (created_by)
      REFERENCES public.users (id)
      ON DELETE SET NULL;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS tasks_created_by_created_at_idx
  ON public.tasks (created_by, created_at DESC)
  WHERE created_by IS NOT NULL;

COMMENT ON COLUMN public.tasks.created_by IS
  'Owning user; NULL is retained for legacy tasks whose owner is unknown.';

COMMIT;
