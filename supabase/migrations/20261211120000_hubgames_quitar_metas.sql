-- Fuera las metas mensuales (#31): el Inicio ya no las enseña ni las guarda. Se va la tabla con sus políticas y su
-- disparador; el progreso se calculaba con los datos sincronizados, así que no se pierde nada más.
drop table if exists public.hubgames_monthly_goals;
