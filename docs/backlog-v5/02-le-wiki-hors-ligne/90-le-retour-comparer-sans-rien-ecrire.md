# ☐ V5-90 — Le retour, d'abord : comparer avec la table sans rien écrire · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Au retour d'Internet, le MJ doit voir ce qui a changé de chaque côté avant que quoi que ce soit ne bouge : ce qui va monter, ce qui va descendre, ce qui demande son choix. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- Les pas 1 à 3 du §6 : `relever` (machine), `comparer` (table), garder le plan dans `mondes-emportes/<monde>.retour.json` (machine). Chaque pas valide son entrée par Zod (règle 4) et ne lit qu'une base (W8).
- Le pas 2 lit d'abord la liste légère (identifiant, version, date ; empreinte pour les lignes sans version), puis seulement les lignes changées (§3.5).
- Pour chaque conflit : la version en ligne, son auteur et sa date, lus dans l'historique de la fiche (§6.2, « qui a écrit en ligne »).
- Registre perdu : toute différence devient un conflit (§6). Monde qui n'est plus à la personne : refus au pas 2.
- Un résumé provisoire en texte suffit ici ; l'écran vient avec V5-92.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Après les pas 1 à 3, ni la table ni la machine n'ont changé (test : empreintes avant et après).
- [ ] Un bloc modifié par un compte de test joueur en ligne et par le MJ sur la machine sort en conflit, avec le nom de la joueuse et la date.
- [ ] Sans registre, aucune montée n'est proposée.
- [ ] Le poids lu en ligne par une comparaison est noté dans le ticket.

**Dépend de.** V5-86, V5-87, V5-88.

**Ce qui a été fait** (à remplir à la clôture).
