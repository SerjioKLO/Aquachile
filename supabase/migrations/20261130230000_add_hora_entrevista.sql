ALTER TABLE public.resultado_evaluacion
ADD COLUMN IF NOT EXISTS hora_entrevista time without time zone;
