# ☑ V5-41 — Briques nouvelles : le temps, la transmutation, la catastrophe · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les trois poignées les plus lourdes (§7.6). Une fois le ticket fait, on fige, on vieillit, on annule un round, on change une matière, et un sort démesuré touche une ville.

**À faire.**
- Le temps : figer, vieillir, hâter ; remonter d'un round par un instantané du combat. Remonter plus loin demande des points de retour de toute la partie : **s'arrêter et demander à l'auteur** avant de l'ouvrir.
- La transmutation agit sur les denrées et les prix ; la catastrophe sur la population et les lieux d'une région, par les faits de la simulation (ADR 0182).
- Lignes directrices à écrire par Fable : ce que chaque poignée a le droit de toucher.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Annuler le dernier round rend les points de vie et les positions du round précédent (test).
- [x] Une boule de feu de 1,5 km de rayon sur une ville y écrit une catastrophe datée, avec ses morts (test).

**Dépend de.** V5-31.

**Ce qui a été fait** (1er janvier 2027, sans migration).
- Quatre pouvoirs de plus à l'atelier : figer, vieillir, reprendre un round, transmuter ; et une zone jusqu'à 3 km.
- En solo, le round repris relit l'état que le journal garde déjà pour « Annuler ce tour » : blessures, places, sac, effets, round. Les places se relèvent désormais au début de chaque tour, donc l'annulation ordinaire les rend aussi.
- Transmuter change les lots du sac ; un cinquième de la valeur se perd. Aucun prix ne s'écrit.
- Vieillir suit la règle de tous (`vieillir.ts`) pour qui a une vie tenue par les règles, l'âge de son espèce pour les autres ; la mort devient un haut fait.
- Un sort de dégâts de 150 m de rayon ou plus frappe la ville où l'on est, ou celle que la phrase nomme quand il porte à l'horizon : morts comptés, gens et lieux connus tirés, fait daté que l'histoire reprend (ADR 0230).
- Un sort composé qui ralentit, affaiblit ou rapetisse pose enfin ce qu'il change sur la ligne de combat : avant, seuls ses états tenaient.

**Limites.** Solo seulement, comme toute la magie composée jusqu'à V5-42. Un effet expiré pendant le round repris ne revient pas. Une quête ou une page changée pendant ce round non plus. Jamais essayé sur la vraie base ni dans une vraie partie.

**Choix à confirmer par l'auteur** : `specs/poignees-du-temps-et-de-la-matiere.md` §7, les défauts ont été pris.

**Essai en partie (2027-01-01).** Une partie solo sans classe, jouée par les vraies routes sur une base locale neuve : arrêter le temps, vieillir, reprendre un round, transmuter, ravager une ville proche puis la sienne, et « Annuler ce tour » après coup. Réparé à cette occasion : la scène de la ville ravagée se perdait à la fin du tour ; annuler un tour ne remettait pas le compte des rounds ; un sort en points disait avoir dépensé un emplacement ; et, hors de ce ticket, tout ce qui demandait « la personne qui joue » lisait `gm_user_id`, vide dans une partie solo (`services/quiJoue.ts` le lit désormais parmi les membres) : annuler, quêtes, plan, réactions et attaques d'opportunité étaient refusés.
