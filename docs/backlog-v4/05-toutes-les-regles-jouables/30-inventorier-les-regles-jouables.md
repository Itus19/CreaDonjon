# ☐ V4-30 — Inventorier les règles jouables et planifier le chantier, classe par classe · `M` · sans modèle IA · Modèle conseillé : Opus (inventaire et tickets, sans code livré)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur croyait toutes les règles de base jouables ; le relevé dit 7 % des aptitudes et 22 % des sorts (`docs/couverture-srd.md`). Il veut un outil complet pour jouer à D&D 2024 : toutes les classes et sous-classes, les siennes comprises, à 100 %, avec chaque phase d'un tour prise en compte (8 décembre). Une fois le ticket fait, on sait ce qui manque, dans quel ordre le faire, et les tickets sont écrits.

**À faire.**
- Régénérer `docs/couverture-srd.md` et le ventiler **par classe et par niveau** : pour chacune des douze classes, ce qui est jouable, partiel ou non évalué, sous-classe du SRD comprise.
- **Les phases d'un tour** : vérifier dans le moteur, en solo et à la table, l'action, l'action bonus, la réaction (attaque d'opportunité, riposte, sorts de réaction ; V3.2-221 a posé la pause du tour d'un PNJ), le déplacement, l'interaction gratuite, la concentration. Dire ce qui est géré, ce qui ne l'est pas.
- **Les actions communes à tout le monde**, qu'aucun ticket de famille ne couvre (relecture du 9 décembre) : Attaquer, Foncer, Esquiver, Se désengager, Aider, Se cacher, Chercher, Étudier, Influencer, Magie, Utiliser un objet, Se tenir prêt ; la lutte et la bousculade ; le combat à deux armes ; l'abri ; les repos. Même relevé : gérée, partielle ou absente, avec le fichier qui la porte.
- **Les briques qui manquent ne se relèvent pas ici** (relecture du 9 décembre) : c'est l'objet de V4-54, qui tient le seul catalogue de briques. Ce ticket lui remet la liste des règles non jouables, classe par classe, et V4-54 écrit les tickets de moteur.
- **Les sous-classes de l'auteur** : leur saisie et leur import sont l'objet de V4-53 (document fourni le 9 décembre, dossier du projet `regles-personnelles/`). Rien de ce contenu n'entre dans Git.
- **La conversion assistée** (V3.2-270) : dire si elle aide à ce volume avec un grand modèle ou un service distant, à l'occasion.
- Proposer un ordre (une classe complète de bout en bout d'abord, puis les autres ; les sorts par niveau ; monstres, états et objets magiques ensuite) et le soumettre à l'auteur, qui choisit la première classe.
- Écrire les tickets des phases de tour et des actions communes qui manquent, dans ce thème, avec les numéros libres suivants. Les tickets de briques sont écrits par V4-54, ceux des fiches par famille existent (V4-55 à V4-60).

**Sous-tâches Haiku** : régénérer le relevé ; compter par classe et par niveau.

**Critères d'acceptation**
- [x] Un tableau par classe et par niveau, dans ce ticket ou un document lié.
- [x] L'état de chaque phase d'un tour, avec le fichier qui la porte.
- [x] L'état de chaque action commune, avec le fichier qui la porte.
- [x] La liste des règles non jouables par classe, remise à V4-54.
- [ ] Un ordre de classes proposé, la première choisie par l'auteur, et les tickets des phases et des actions manquantes écrits.

**Dépend de.** Rien. Peut avancer en même temps que l'installateur et que V4-53. Partage du travail avec V4-54 : ici le relevé par classe, les phases d'un tour et les actions communes ; là-bas les briques.

**Ce qui a été fait** (9 décembre).
- Document : `docs/audit/2026-12-09-inventaire-regles-jouables.md` (par classe, phases d'un tour, actions communes, conversion assistée, ordre proposé).
- Relevé régénéré (`docs/couverture-srd.md`, 17 % de l'ensemble) avec une section nouvelle « Par classe et par niveau » (`parClasse`, `classesOfEntry` dans `src/core/rules/coverageReport.ts`, testés) : c'est la liste des règles non jouables que reçoit V4-54. L'amélioration de caractéristique est comptée jouée en code (`coverage.ts`).
- Trouvé : en solo, une phrase est un tour entier (pas d'Attaque supplémentaire, pas d'action bonus dans le même tour) ; aucune attaque d'opportunité ni réaction de PNJ ; 257 fiches d'aptitude 2014 restées dans le ruleset 5.2.1.
- Tickets écrits : V4-64 à V4-69. Première classe : en attente du choix de l'auteur (recommandation : le guerrier).
