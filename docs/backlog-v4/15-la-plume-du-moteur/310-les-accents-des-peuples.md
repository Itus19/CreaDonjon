# ☑ V4-310 — Les accents : chaque peuple a sa façon de prononcer, tirée à la naissance du monde · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §9 · ADR 0198.

**Objectif.** Après V4-309, une personne peut avoir un défaut de prononciation, mais tout le monde parle sans accent. Une fois le ticket fait, chaque peuple (ou contrée) a deux ou trois règles d'accent tirées de la graine du monde (les r roulés écrits « rr », les finales avalées, un « ch » pour « s »), quelques mots de son parler, et une personne loin de chez elle les garde.

**À faire.**
- Les règles d'accent sont une liste fermée de transformations d'écriture, du même moteur que V4-309 ; un peuple en reçoit deux ou trois par tirage à graine fixe, liées à sa langue de nommage (V4-40) pour que le nom et l'accent aillent ensemble.
- L'accent ne s'écrit que quand il est **étranger pour qui écoute** : dans son pays, personne n'a d'accent. Il se calcule d'après l'origine de la personne et le lieu du personnage, jamais stocké (règle 16).
- Quelques mots de parler par peuple (salut, juron, « oui », « l'étranger »), tirés de la langue de nommage, glissés dans les répliques de manière `familier`.
- Ce n'est **pas** une couche du pas annuel : rien n'entre dans `COUCHES` (gel de V4-261).
- Le réglage de V4-309 (« marquées », « légères », « non ») vaut aussi pour les accents.

**Sous-tâches Haiku** : générer trois mondes et lire dix répliques par peuple.

**Critères d'acceptation**
- [x] Deux peuples d'un même monde ont des accents distincts, et le même monde regénéré redonne les mêmes (test).
- [x] Une personne chez elle parle sans accent écrit ; la même, ailleurs, en a un (test).
- [x] Une réplique avec accent et zozotement reste lisible selon la limite de V4-309 (test).

**Dépend de.** V4-309 ; V4-40 (langues de nommage).

**Ce qui a été fait** (30 décembre 2026, aucune migration).
- **Le noyau** : `src/core/plume/accents.ts` (pur), treize règles et les mots en données dans `src/i18n/plume/accentsFr.ts`. L'accent passe avant la façon de prononcer et partage sa limite d'un mot sur trois.
- **Qui en a un** : `src/server/services/accents.ts`. Une fiche qui a sa place dans une autre ville, ou une personne calculée qui loge ou passe, quand son peuple n'est pas le plus nombreux ici. Une personne d'un peuple minoritaire qui habite la ville est chez elle : pas d'accent.
- **Le coût** : rien en route ni pour les gens calculés du lieu ; une lecture de relations pour une fiche ; quelques ko de plus quand il y a un accent (`getTonguesForWorld` ne lit que les langues, pas la carte).
- **Un monde sans histoire** tire la langue du peuple à la graine du monde, pour en avoir quand même un accent.
- **Rien dans `COUCHES`**, rien de stocké (V4-261, règle 16).
- **Reste** : une personne de passage gardée comme fiche, puis retrouvée ailleurs, n'a plus d'attache connue et perd son accent.
