-- =========================================================
--  Datos de ejemplo: 8 candidatos y 8 premios.
--  Editalos a gusto (o después desde /admin).
--  OJO: borra los candidatos, premios y votos que haya.
-- =========================================================

delete from public.votes;
delete from public.awards;
delete from public.candidates;

insert into public.candidates (name, sort_order) values
  ('Bigbang',  1),
  ('Buitre',   2),
  ('Jbeider',  3),
  ('Nicotio',  4),
  ('Sampaio',  5),
  ('Esnipero', 6),
  ('Pelado',   7),
  ('Gordo',    8);

insert into public.awards (title, description, emoji, sort_order) values
  ('Tibio del año',              null, '🫤', 1),
  ('Carenciada del año',         null, '🥺', 2),
  ('Frase célebre del año',      null, '💬', 3),
  ('Dominado del año',           null, '⛓️', 4),
  ('Bs As MVP',                  null, '🏙️', 5),
  ('No resiste archivo del año', null, '🗄️', 6),
  ('Rabino del año',             null, '🎩', 7),
  ('Video del año',              null, '🎬', 8);

update public.settings
set voting_open = true, show_award_index = 0, show_step = 0, updated_at = now()
where id = 1;
