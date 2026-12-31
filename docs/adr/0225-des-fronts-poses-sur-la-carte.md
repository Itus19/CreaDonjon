# 0225 — Des fronts qui glissent, posés comme un fait de la carte (V5-15)

**Contexte.** Chaque ville tirait son ciel d'après sa seule graine : un orage ne passait pas d'une ville à sa voisine. Il fallait des fronts partagés, sans relire la géométrie (470 Ko) à chaque tour et sans changer le ciel d'une partie en cours.

**Options.** Un numéro de version dans les réglages de la partie ; une graine par province ; un repère posé sur chaque ville.

**Décision.**
1. La position d'une ville sous les fronts (km, vents, versant, graine du monde) est une donnée facultative de son climat, posée à l'import et à la naissance d'une partie. La météo reste une fonction pure, jamais stockée (ADR 0116).
2. L'absence de ce repère **est** la version : l'ancien calcul s'applique, au degré près. Pas de réglage à tenir, pas de migration.
3. Les passages fermés sont des lectures du climat et du ciel au moment où l'on arrive devant, jamais un état gardé.

**Conséquences.** Une carte importée avant V5-9 ne dit pas ses vents : il faut la réimporter pour avoir des fronts. Une partie en cours ne les reçoit jamais. La fonte des neiges ne fait pas monter les rivières.
