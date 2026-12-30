# ☑ V4-322 — Le rappel d'ouverture et le résumé de séance, composés par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §10 · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** V3.2-259, 262 et 263 (résumé de scène, carnet du personnage, rappel « la dernière fois ») attendent une IA et des séances jouées. Le journal porte pourtant tout ce qu'il faut. Une fois le ticket fait, rouvrir une partie affiche un rappel de quelques phrases, et chaque journée de jeu se referme sur un résumé, sans modèle.

**À faire.**
- Choisir les faits qui comptent par leur poids (plan, V4-306) : morts, combats, rencontres nouvelles, quêtes prises ou finies, lieux atteints, argent gagné ou perdu.
- Les dire au passé composé et à l'imparfait (accord, V4-305), dans l'ordre, liés par le temps (« le lendemain », « trois jours plus tard »).
- Le rappel d'ouverture : où l'on est, avec qui, ce qui pressait. Le résumé de journée : dans le carnet du personnage.
- Rien n'est stocké qui se recompose du journal ; si un résumé doit être gardé pour ne pas relire tout le journal, dire ce que cela pèse et s'arrêter pour demander.
- Dire dans les trois tickets V3.2 ce que ce ticket reprend et ce qui leur reste.

**Sous-tâches Haiku** : mettre à jour les renvois dans V3.2-259, 262 et 263.

**Critères d'acceptation**
- [x] Une partie de banc de cent tours rouverte affiche un rappel de trois à six phrases, sans modèle (test).
- [x] Le rappel ne cite que ce que le personnage a vécu ou appris (test).
- [x] Le coût en lectures de la base à l'ouverture est écrit dans le ticket (`docs/QUOTAS.md`).

**Dépend de.** V4-303 (faits typés au journal), V4-305, V4-306, V4-311.

**Ce qui a été fait (30 décembre 2026).**
- `src/core/plume/recapitulatif.ts` (pur) : le journal devient des journées, chacune avec ses lieux et ses moments pesés (capture, quête finie, combat, acte selon sa gravité, mal, quête prise, rencontre, étape, argent). Un combat déjà dit par un acte (« a abattu Bran ») ne se redit pas ; une quête finie ne rappelle plus ses étapes ; un tour annulé n'a pas eu lieu.
- **Le rappel** (« La dernière fois », sous le fil) : trois moments au plus parmi les dix derniers jours, puis où l'on était, avec qui, et ce qui pressait (un combat, sinon la dernière quête suivie). Il paraît après une heure sans jouer et s'efface au premier geste.
- **Le carnet** (« Les journées », au-dessus des notes du volet) : une page par journée finie, la plus récente d'abord, liées par le temps ; « Plus ancien » lit la suite. Une journée redonne toujours le même texte.
- **Rien n'est stocké** : journal, hauts faits (`pc_deeds`) et rencontres (`entity_discoveries`) se relisent. 50 lots, 556 textes (`recapitulatifFr.ts`, Fable), au passé composé avec « avoir » seulement : aucun accord avec un genre inconnu.

**Critères.** Cent tours rouverts donnent de trois à six phrases (`recapitulatif.test.ts`, noyau et service). N'entrent que les tours joués, les actes vrais du personnage et les personnes à la fois découvertes et vues dans une scène ; une rumeur fausse, un lieu sans nom connu ou une personne dont on a seulement entendu parler ne se disent pas (tests).

**Coût en lectures** (`docs/QUOTAS.md`). À chaque ouverture : une ligne sans contenu (la date du dernier événement). Après une heure d'absence : quatre lectures de plus, au plus 150 événements réduits à dix champs (estimé de 20 à 60 Ko, non mesuré sur la vraie base). Le carnet : à l'ouverture du volet et à chaque « Plus ancien », une dizaine de lectures, 300 événements allégés par page (estimé de 40 à 120 Ko). Aucun sondage.

**Reste.** L'argent compté est l'écart de bourse de la journée, sans dire d'où il vient. Le journal entier, lui, se lit mal au-delà de mille événements : V4-374.
