-- =========================================================
--  Datos de ejemplo: 8 candidatos y 9 premios.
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

insert into public.awards (title, description, emoji, sort_order, reason_mode, nominated) values
  ('Tibio del año',              null, '🌡️', 1, 'none', false),
  ('Carenciada del año',         null, '🤡', 2, 'text_video', false),
  ('Frase célebre del año',      null, '💬', 3, 'text', false),
  ('Dominado del año',           null, '🦮', 4, 'none', false),
  ('Bs As MVP',                  null, '🏙️', 5, 'none', false),
  ('No resiste archivo del año', null, '🗄️', 6, 'none', false),
  ('Rabino del año',             null, '✡️', 7, 'none', false),
  ('Video del año',              null, '🎬', 8, 'none', true),
  ('Sticker del año',            null, '🗿', 9, 'none', true);

update public.settings
set voting_open = true, show_award_index = -1, show_step = 0, show_done = '{}', updated_at = now()
where id = 1;
