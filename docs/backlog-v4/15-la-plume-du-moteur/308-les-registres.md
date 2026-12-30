# ☑ V4-308 — Les registres : le ton de la partie, celui du lieu, et la longueur selon la situation · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §8 · ADR 0198.

**Objectif.** Toutes les tournures ont le même ton neutre. Une fois le ticket fait, la plume écrit dans le registre réglé pour la partie (sobre, âpre à la manière du réglage « Récit » de l'auteur, soutenu), le colore selon le lieu (un bouge, un temple, une cour) et adapte la longueur : bref en combat, ample en arrivant quelque part.

**À faire.**
- Un registre est une condition de tournure (V4-304) et un rang dans les champs lexicaux (V4-307) : aucune mécanique nouvelle.
- Le registre de la partie vient de `table_settings.recit` (réglage existant) ; celui du lieu se déduit de sa sorte et de sa richesse, jamais stocké.
- La personne du récit (« tu », « vous », troisième personne) devient un réglage que l'accordeur applique (V4-305).
- Une table des longueurs visées par situation (arrivée, tour calme, jet, combat, voyage, repos), reprise par le plan (V4-306).
- Les contenus durs suivent les réglages de contenu de la partie : le réglage coupe la mise en scène, jamais les faits.

**Sous-tâches Haiku** : vérifier que chaque symbole a au moins une tournure par registre.

**Critères d'acceptation**
- [x] Le même tour donne trois textes distincts aux trois registres, avec les mêmes faits (test).
- [x] Un tour de combat ne dépasse pas la longueur visée (test).
- [x] Un symbole sans tournure dans un registre retombe sur le registre sobre, sans trou.

**Dépend de.** V4-304, V4-306, V4-307.

**Ce qui a été fait** (30 décembre 2026)
- Trois tons : `sobre` (les tournures d'avant, sans condition, et le repli), `apre` et `soutenu`. Environ 700 tournures nouvelles dans `src/i18n/plume/registres/` : la scène, le geste du personnage, le combat, le temps long. Une tournure du ton choisi pèse dix fois une ordinaire : près d'une phrase sur deux est du ton, le reste garde la variété.
- Le réglage est `table_settings.recit.registre_plume`, sans migration. Défaut : âpre, celui du « Récit » de l'auteur. Le champ libre `registre` reste la consigne du modèle. Personne ne peut encore le changer à l'écran : c'est V4-316.
- Le lieu ne change pas de ton mais de mots (`motsEnSituationFr.ts`) : un temple, un bouge et une cour puisent dans des champs à eux.
- Les longueurs visées sont une table par situation et par ton (`plan.ts`). La personne du récit était déjà un réglage (V4-319).
- La violence crue coupée, aucun ton ne parle de sang ; le fait reste dit.
- Le récapitulatif (V4-322), les paroles entendues et les répliques gardent un seul ton : un mémo se lit tel quel, et une personne parle à son niveau de langue (V4-318), pas à celui du récit.
- Mesuré sur 150 heures d'une même auberge : relu au mot près en dix heures, 3,8 % en sobre, 5,5 % en âpre, 7 % en soutenu (cible 5 %). Les lots à grossir sont ceux de l'arrivée et des allées et venues.
- Jamais relu dans une vraie partie.
