# ☑ V5-47 — Les PNJ dans les règles sans classes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, chaque PNJ d'une partie au profil `sans_classes` a ses compétences, ses dons et ses recettes, tirés une fois d'après sa vie.

**À faire.**
- Âge × métier × origine donnent les heures, à la création de la page (les détails émergent d'agrégats, ADR 0104) ; dons et tares d'après la psyché et la lignée.
- Les PNJ pratiquent, vieillissent, enseignent et lancent par les mêmes règles ; la fiche allégée et la fiche complète deviennent une seule.
- Ce que le PNJ connaît de recettes vient de sa ville (V5-38).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une forgeronne de 50 ans a une Forge plus haute qu'un apprenti de 16 ans, à graine fixe (test).
- [x] Un PNJ ne reçoit jamais de niveau qui ne vienne pas d'heures (test).

**Dépend de.** V5-25, V5-28.

**Ce qui a été fait** (31 décembre 2026, sans migration, ADR 0226, spécification §5.4)
- `src/core/rules/pnjSansClasse.ts` : un PNJ naît par les mêmes règles qu'un personnage, puis vit des années ordinaires ; une seule fonction tire sa fiche de ses heures.
- La fiche allégée porte cette vie (`statblock.life`). Une fiche d'avant la reçoit quand on revoit la personne ; les chiffres corrigés par le MJ restent.
- Les PNJ travaillent, vieillissent et peuvent mourir de vieillesse pendant l'absence d'une relève ; ils enseignent à la hauteur de leurs heures.
- `trades` sur une fiche de compétence dit les métiers qui en vivent ; il est posé sur 17 compétences dans le fichier des listes de l'auteur.

**Choix maison, à régler en jeu** : la répartition d'une année et les plafonds de la spécification §5.4.

**Limites**
- La psyché n'entre pas dans le choix des dons : elle est tirée après la fiche, et aucun don ne cite de trait.
- ~~Une page de PNJ naît sans parents connus : rien à transmettre.~~ Comblé le 2 janvier 2027 : une fiche de PNJ lit les dons de ses parents de naissance. Le lien doit exister avant la fiche ; posé après, il ne change rien.
- Les recettes attendent V5-38 ; lancer des sorts composés attend V5-32.
- C'est l'année d'un PNJ qui compte, pas chacun de ses jets.
- « Annuler ce tour » ne reprend pas une année déjà vécue par un PNJ.
- Pas encore joué dans une vraie partie.
