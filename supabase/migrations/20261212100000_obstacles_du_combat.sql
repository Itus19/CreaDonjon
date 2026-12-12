-- V4-161 (ADR 0167) : les obstacles que le MJ peint sur le plan du combat.
-- Une liste de cases de 1,50 m : { "c": colonne, "r": rangée, "k": sorte },
-- sorte parmi wall (mur, abri total), three_quarters (abri important),
-- half (abri partiel), difficult (terrain difficile). Validée par Zod côté
-- serveur (zObstacles : cases entières, une sorte par case, 2 000 au plus) ;
-- la base garde seulement la forme (un tableau) et la taille.
--
-- RLS inchangée : combats ne s'écrit que par un administrateur du monde
-- (le MJ) et se lit par tout membre du monde. Les joueuses voient donc les
-- cases peintes (ce que la table voit), jamais l'abri calculé, qui ne se
-- stocke pas (règle 16) : il se recalcule à chaque attaque.

alter table public.combats
  add column obstacles jsonb not null default '[]'::jsonb;

alter table public.combats
  add constraint combats_obstacles_check
  check (jsonb_typeof(obstacles) = 'array' and jsonb_array_length(obstacles) <= 2000);
