# ☑ V5-21 — La fiche sans classe : compétences, familles, fond, jets · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** `characterSheet()` sait calculer une entité sans classe ni caractéristiques. Une fois le ticket fait, tout jet d'une partie au profil `sans_classes` lit une compétence.

**À faire.**
- Le jet `d20 + niveau`, la compétence voisine à moitié (§2.3), les sauvegardes sur les quatre compétences de fond (§2.4).
- Attaque, CA, points de vie, DD et attaque de sort (§6). Le moteur du solo choisit la compétence et le DD comme aujourd'hui ; l'échelle va jusqu'à 40.
- Les compétences, leurs familles et leur fond se lisent dans le ruleset de la partie, jamais dans une table du code.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sans Nage mais avec une voisine à 8, on nage à +4 (test).
- [x] Une sauvegarde de Constitution demandée par un sort du SRD se joue sur Vigueur (test).
- [x] Une personne à compétence 15 en harnois a une CA de 25 (test).
- [x] Avec le SRD, la fiche est identique à l'octet (test).

**Dépend de.** V5-20.

**Ce qui a été fait** (31 décembre 2026).
- `characterSheet()` calcule une entité sans classe dès que le ruleset porte des compétences ; sans elles, la fiche reste identique à l'octet (test).
- Les six caractéristiques deviennent l'ombre des quatre compétences de fond, pour que tout ce qui lit une caractéristique (sauvegardes, objets, sorts du SRD) marche sans être réécrit. Le bonus de maîtrise vaut 0.
- PV, CA, port d'armure, attaque, dégâts : §6. Les dégâts d'une arme ajoutent **la moitié** de Puissance ou de Réflexes, ce que la spec ne disait pas.
- Le DD et l'attaque d'un sort composé ont leur fonction (`nombresDUnSort`) ; V5-31 les branchera.
- **L'écran n'est pas branché** : la fiche affichée refait ses calculs dans le navigateur avec des classes. C'est V5-27, avec le jet libre sur une compétence sans équivalent au SRD (métiers, savoirs propres).
