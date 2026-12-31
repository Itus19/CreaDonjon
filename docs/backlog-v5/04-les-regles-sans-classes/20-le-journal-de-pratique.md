# ☑ V5-20 — Le journal de pratique : des heures gardées, des niveaux recalculés · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le socle de tout le thème. Une fois le ticket fait, une entité garde des heures par compétence et le noyau en déduit son niveau.

**À faire.**
- Noyau pur, tests d'abord : heures vers niveau (§2.2), sources et multiplicateurs sans cumul (§3.1), 8 heures par jour, le quart crédité à la compétence de fond (§2.4).
- Le stockage des heures par entité et par compétence : **changement de schéma**, à annoncer à l'auteur avec son SQL avant de l'écrire (règle « quand t'arrêter »), et à porter dans `docs/SCHEMA.md`.
- Deux entrées : le moteur (un jet, une activité) et le MJ (heures accordées). Aucun niveau gardé (règle 16).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] 480 heures donnent le niveau 7, 100 000 le niveau 20 (test).
- [x] Un maître et un livre ensemble comptent ×2, pas ×3 (test).
- [x] La neuvième heure d'une journée ne crédite rien (test).
- [x] Avec un ruleset à classes, rien ne change (test).

**Dépend de.** V4-416 (le profil).

**Ce qui a été fait** (31 décembre 2026).
- **Aucune migration** (ADR 0223) : les heures vivent dans l'état de jeu, `entity_runtime_state.state.practice`, à côté de l'expérience. « Annuler ce tour », la sauvegarde en fichier et les droits les couvrent déjà, et aucune lecture ne s'ajoute.
- Noyau `src/core/rules/pratique.ts` : heures vers niveau, sources sans cumul, plafond du jour, quart au fond. Le seuil est arrondi à deux chiffres significatifs, pour que 480 heures donnent le niveau 7 et 100 000 le niveau 20 (la formule brute donne 482,6 et 99 737) ; le niveau 3 est à 71 heures.
- Le bloc `skill` (type d'entrée `skill`) : la famille, le fond, les tests et les armes couverts, le plafond d'un livre, les techniques. `competencesDuRuleset` les lit et les garde cinq minutes ; `null` pour tout ruleset à classes.
- Entrée du moteur : chaque jet du solo et chaque jet ciblé de la table crédite sa compétence. **Un jet vaut une heure** d'usage réel, deux s'il se joue à 2 points près *(à régler à l'usage)*. Le jour est celui de la scène ou du calendrier de la partie.
- Entrée du MJ : `POST /api/entities/[id]/actions/practice`, des heures ou un niveau, hors du plafond du jour. Son écran est V5-27.
- Limite : les tests d'intégration contre la base n'ont pas été lancés (pas de base dans la session).
