-- =========================================================
--  Datos de ejemplo: 8 candidatos y 8 premios.
--  Editalos a gusto (o después desde /admin).
--  OJO: borra los candidatos, premios y votos que haya.
-- =========================================================

delete from public.votes;
delete from public.awards;
delete from public.candidates;

insert into public.candidates (name, sort_order) values
  ('El Tano',  1),
  ('La Colo',  2),
  ('Juanchi',  3),
  ('Flor',     4),
  ('El Ruso',  5),
  ('Mica',     6),
  ('Nacho',    7),
  ('Sofi',     8);

insert into public.awards (title, description, emoji, sort_order) values
  ('El Impuntual de Oro',         'Dijo "estoy saliendo" y todavía no se había bañado.',            '⏰', 1),
  ('Audio de 7 Minutos',          'Para quien manda podcasts por WhatsApp en vez de mensajes.',    '🎙️', 2),
  ('La Excusa del Año',           'La mejor (o peor) excusa para clavar el visto a un plan.',      '🛋️', 3),
  ('"Último y Me Voy"',           'Lo dijo a las 2. Se fue a las 7. Con el sol.',                  '🥃', 4),
  ('Revelación del Año',          'Nadie lo vio venir. Ni él/ella.',                               '✨', 5),
  ('La Peor Decisión',            'Una idea que sonaba bárbara en el momento.',                    '🤦', 6),
  ('El Alma de la Previa',        'Sin esta persona, la previa es un velorio.',                    '🎉', 7),
  ('Desaparecido en Acción',      'Visto por última vez en marzo. Se lo busca.',                   '👻', 8);

update public.settings
set voting_open = true, show_award_index = 0, show_step = 0, updated_at = now()
where id = 1;
