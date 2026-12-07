# ☐ V3.2-184 — Choisir le calendrier et l'âge du monde avant de jouer · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Un monde neuf prend le calendrier républicain (Vendémiaire, Primidi…) sans qu'on l'ait choisi, et un monde importé d'Azgaar n'a pas de date du jour, ce qui coupe l'âge des personnages, la saison et la date de la scène d'ouverture. L'auteur (7 décembre 2026) veut par défaut les jours, mois et saisons usuels (jeudi, décembre, hiver), avec le choix du calendrier en début de partie. Il demande aussi où se règle « l'âge du monde », la durée d'histoire simulée à la Dwarf Fortress : elle existe dans le moteur (10 à 2 000 ans, `simulateHistory`) mais l'import la fixe seul (300 ans, ou de quoi couvrir la plus vieille guerre de la carte), sans réglage.

**À faire.**
- Un calendrier grégorien (12 mois de 28 à 31 jours, semaine de 7 jours, sans année bissextile) à côté du républicain dans `src/core/calendar/`, et le grégorien devient le défaut d'un monde neuf (`DEFAULT_CALENDAR`). Un monde qui a déjà enregistré son calendrier ne change pas.
- L'import Azgaar règle la date du jour sur l'année présente de la carte.
- Écran « Nouvelle partie » et import d'une carte : le choix du calendrier, et l'âge du monde (durée d'histoire simulée). **Esquisses d'abord**, choix de l'auteur avant de coder.
- Spec `specs/generation-du-monde.md` §8.2 et §9.3 si l'âge du monde devient réglable.

**Sous-tâches Haiku** : planche « Nouvelle partie » du catalogue.

**Critères d'acceptation**
- [ ] Un monde neuf a les mois et jours de la semaine usuels ; le républicain reste au choix.
- [ ] Un monde importé d'Azgaar a une date du jour à son année présente ; l'âge d'un personnage s'y calcule.
- [ ] L'âge du monde choisi à l'import change la durée de la chronique simulée (test du noyau).

**Dépend de.** V3.2-183.

**Ce qui a été fait** (à remplir à la clôture).
