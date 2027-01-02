# ☑ V5-27 — La fiche de personnage sans classe, à l'écran · `M` · sans modèle IA · Modèle conseillé : Fable, puis Sonnet

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fiche faite de compétences par famille, de leurs heures et des techniques débloquées, pour le solo et pour la table.

**À faire.**
- **Esquisses d'abord**. Par compétence : le niveau, les heures jusqu'au suivant, d'où viennent les dernières heures ; le niveau total (la somme, pour l'affichage seulement).
- Réutiliser le tableau soigné et les formes de la grammaire des mécaniques (ADR 0179).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Esquisse A retenue par le fil (consigne d'autonomie du 27 décembre 2026) ; l'auteur peut en changer.
- [x] Une compétence jamais pratiquée n'encombre pas la fiche.

**Dépend de.** V5-21, V5-22.

**Ce qui a été fait**
- `components/blocks/CompetencesPratiquees.tsx` remplace les caractéristiques et les dix-huit compétences, en solo comme sur la fiche large : par famille, le niveau, la barre vers le suivant, et au toucher les heures, leur origine, les techniques et le prochain palier. Les compétences jamais pratiquées sont repliées. L'en-tête montre la somme des niveaux à la place du niveau et de l'expérience ; classes, maîtrise et dés de vie s'effacent.
- **La fiche affichée est celle du serveur** quand les règles sont sans classes (`ficheDuJeu`) : le navigateur ne connaît pas les heures, il montrait une CA et des points de vie faux.
- **D'où viennent les heures** : `practice.last` garde les vingt-quatre dernières entrées (usage, enseignement, livre, seul, MJ), sans migration.
- **Un jet par compétence** (« Test : Nage ») : `POST /actions/competence-check`, son niveau ou la moitié d'une voisine, avec les états, l'avantage, le DD, la relance héroïque ; il apprend à la compétence essayée.

**Limites**
- Le MJ accorde des heures depuis l'outil Table (V5-42).
- ~~Un don qui change un test du SRD ne change pas le jet d'une compétence lancée par son nom.~~ Comblé le 2 janvier 2027 : ce qui change tous les tests que couvre la compétence (dons, équipement, dés de bonus, avantage) compte aussi.
- La somme des niveaux ne compte pas les langues.
- Vu avec des données d'essai, à 300 et 340 px ; jamais dans une vraie partie.
