# ☑ V5-50 — Une partie solo entière avec les règles sans classes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'essai de bout en bout. Une fois le ticket fait, on crée un personnage sans classe, on joue, on progresse, on compose un sort, et rien ne retombe sur une classe.

**À faire.**
- Suivre le tour solo de bout en bout au profil `sans_classes` : choix de la compétence et du DD, crédit des heures, techniques, magie, repos.
- Recenser tout endroit du code qui suppose une classe, un niveau ou une caractéristique, et le corriger ou en faire un ticket.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une partie de cent tours au banc de partie entière ne lit jamais de classe ni de caractéristique.
- [x] La liste de ce qui reste est écrite dans le ticket.

**Dépend de.** V5-22, V5-31, V5-34, V5-37.

**Ce qui a été fait**
- **Le banc joue ces règles** : `npm run apercu:partie -- --regles fichier.json --classe origine-armes`. Le jeu de règles s'importe par la vraie route, puis se donne au monde. Un personnage qui canalise cherche un sort à l'atelier chaque matin jusqu'à en trouver un, et le lance au combat. Le banc compte les faits qui parlent de classe, de niveau, de caractéristique ou d'emplacement.
- **Joué en base locale** : 10 jours et 142 tours avec une enfance sous les armes, puis 10 jours avec une école de magie. Aucune erreur ; il restait un fait fautif, le repos long, corrigé.
- **La magie restait éteinte** quand on donnait ces règles à un monde déjà né : la source de la magie ne se choisit qu'à la création. Elle s'ouvre maintenant d'elle-même (`changerDeRegles`).
- **Le niveau auquel on se compare** (`niveauDePersonnage`) remplace la somme des classes, qui valait toujours 1 : rencontres, donjons, quêtes, intrigues, compagnons, et les usages d'un trait d'espèce ou d'un objet, qui valaient 0.
- **Les outils et les métiers** lisent la compétence qui les apprend (`tools`) ; on compte comme formé au niveau 3.
- **Les sorts en réaction** et ceux qu'une aptitude lance se paient en points, à la fiche, à la table et en solo.
- **Tests d'intégration** lancés contre une base locale : 20 fichiers (règles, fiche, parties, combat, réactions), tous passés.

**Ce qui lit encore une classe, sans effet dans ces règles**
- Aptitudes de druide, de magicien et de sorcellerie qui dépensent un emplacement (`druideSolo`, `sourceDeMagie`, `glypheASort`, `any_slot`) : aucune compétence ne les débloque.
- La monture ou le familier rappelé au prix d'un emplacement (`soloCompagnon`) : sans emplacement, l'app dit qu'il ne peut pas revenir.
- Le clergé (`devoirs`, `bruits`, `etudes`) se reconnaît encore à la classe : c'est la foi, V5-34.

**Limites**
- Qui sort d'une école de magie connaît un élément mais aucune intention : chacun de ses premiers sorts se force. C'est un réglage des listes, à l'auteur de dire s'il le veut.
- Le banc ne se bat qu'une fois par semaine, au contact ; la table à plusieurs n'y est pas jouée.
