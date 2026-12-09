# ☐ V4-53 — Les règles du Manuel 2024 dans la variante de la table : fiches du wiki et création de personnage · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut jouer à sa table avec ses joueuses en D&D 2024 complet, et non avec le seul SRD (demande du 9 décembre, fil « Compléter les règles personnelles 2024 » : « c'est ce qu'il y a de plus urgent »). Aujourd'hui, la variante de la table ne contient aucune sous-classe hors SRD (relevé de V3.2-271, 7 décembre). Une fois le ticket fait :
- tout le contenu du Manuel des joueurs 2024 absent du SRD est dans la variante de la table ;
- chaque règle a sa fiche dans le wiki ;
- chaque ajout se choisit à la création de personnage, comme une règle du SRD.

**Découpé à la relecture du 9 décembre**, pour que la table joue plus tôt : ce ticket livre le script d'import, tout ce qui est déjà structuré (dons, sorts, créatures, objets magiques) et les 13 sous-classes des joueuses. Le reste du document (24 sous-classes, 12 historiques, l'aasimar) passe à [V4-62](62-le-reste-du-manuel.md), avec le même script.

Ce ticket ne rend pas ces règles jouables par le moteur : c'est le travail de V4-54 puis du chantier classe par classe. À la table, la MJ arbitre ce que le moteur ne sait pas encore faire.

**Le contenu, déjà rassemblé** (dossier du projet `regles-personnelles/`, jamais dans Git) :
- `dons-mdj-2024.json` : les 58 dons hors SRD, avec leur mécanique reformulée. Ce sont les dons d'origine, généraux, de style de combat et les faveurs épiques.
- `sorts-mdj-2024.json` : les 52 sorts hors SRD.
- `creatures-mdj-2024.json` : les 8 esprits des sorts de convocation, le flumph et deux modrons.
- `objets-magiques-mdm-2024.json` : 109 objets magiques du Guide du Maître 2024 absents du SRD 5.2.1, d'après la liste d'AideDD (ajout de l'auteur du 9 décembre), avec leur type, leur rareté, leur lien et leur mécanique reformulée. Quatre artefacts y sont dans leur version de 2014 (leur champ `source` le dit). Vague, dont aucun texte n'est encore fourni, attend sous `A-completer`.
- `manuel-du-joueur-2024-notes.pdf` : le document de l'auteur. Il contient les 48 sous-classes du Manuel (dont 37 hors SRD, parmi lesquelles l'Arnaqueur arcanique), les 16 historiques (dont 12 hors SRD) et l'aasimar. Il n'est pas encore structuré. La section des sous-classes du Clerc y figure deux fois (p. 11-15 = p. 37-42) : n'en garder qu'une.

Ces fichiers suivent la forme de `data/srd/srd-2024.json` (champs `index`, `name`, `description`, etc.), en français, avec `source` et `ref`.

**À faire.**
- **Lire d'abord** : skill `saisir-regles`, `specs/ruleset-personnel.md` (§2, §3.4), `specs/regles-couche.md` (surcharge et chaîne de rulesets), et les sections de `docs/SCHEMA.md` sur `rulesets` et `ruleset_entries`.
- **Structurer les 13 sous-classes des joueuses** dans `data/personnel/`, au même format que les fichiers SRD (liste dans V3.2-271 : Roublard, Barde, Druide, Guerrier, Paladin) : aptitudes par niveau, tables de sorts toujours préparés, tables propres (manœuvres, dés psioniques, etc.). Les 24 autres, les historiques et l'aasimar : V4-62.
  La mécanique va dans les champs structurés, comme pour les sous-classes SRD de `data/srd/subclasses-2024.json`. Le texte descriptif reprend le document de l'auteur, qui est sa propre transcription d'un livre qu'il possède. Pas de référence de page à la place : la table lit ces fiches pendant la partie. **À confirmer par l'auteur** (relecture du 9 décembre) : `specs/ruleset-personnel.md` §1 et le skill `saisir-regles` disent l'inverse (« la prose se référence par page »). Si le texte entier va en base, la spec et le skill sont amendés dans ce ticket ; les garde-fous du §3 ne changent pas.
- **Un script d'import générique**, sans aucun contenu, par exemple `scripts/importer-regles-personnelles.ts`. Lui seul est commité.
  - Il lit les fichiers de `data/personnel/` et écrit dans le ruleset `personal_reference` de l'auteur, enfant du ruleset officiel 2024 (règle 18 : on ne touche jamais au ruleset officiel).
  - Il est idempotent : relancé, il met à jour au lieu de dupliquer.
  - Il fait une simulation par défaut, et n'écrit qu'avec `--write`, comme les scripts `write-*`.
  - Il dit ce qu'il consomme (`docs/QUOTAS.md`).
  - S'il lui faut la clé du service, il suit le modèle de `scripts/ingest-srd.ts` (hors de l'app, jamais dans `src/`).
  - **D'où il se lance** : la table joue sur la base en ligne. Le script se lance là où sont à la fois les fichiers et les accès : le poste de l'auteur (`data/personnel/`), ou un fil du projet qui lit le dossier `regles-personnelles/` par un chemin donné en argument. Il ne suppose aucun des deux.
  - **Les homonymes** : quatre sorts du Manuel portent un autre nom dans le SRD français (piqûre ou épine mentale, fou rire de Tasha, lien télépathique de Rary, tentacules noirs d'Evard). Le script compare les clés et les noms anglais avec le ruleset officiel et **refuse de créer un doublon** : il liste les cas, et l'auteur choisit le nom affiché.
  - **Ce qu'il ne touche pas** : `ingest-srd` purge les entrées inconnues du ruleset officiel. Vérifier par un test qu'il ne purge rien dans le ruleset personnel.
  - **Les fiches incomplètes** : une entrée sans texte (`description` vide, objet « Vague » sous `A-completer`) est importée avec son nom et signalée, pas ignorée en silence.
- **La variante de la table.** Vérifier quel monde porte la table et quel ruleset il utilise. Le relevé de V3.2-271 dit Faerûn, avec le ruleset « DnD 2024 » ; les rulesets « Livres personnels (DnD 2024) » et « Valdoria — variante maison » existent aussi. Faire en sorte que la chaîne de ce monde inclue le contenu importé, et demander à l'auteur avant de changer le ruleset actif d'un monde.
- **La création de personnage** propose les ajouts au bon moment :
  - les sous-classes au niveau prévu par chaque classe ;
  - les historiques, avec leur don d'origine (Initié à la magie avec la bonne liste) ;
  - l'aasimar parmi les espèces ;
  - les dons généraux et les styles de combat aux niveaux qui en donnent ;
  - les faveurs épiques au niveau 19 ;
  - les sorts dans les listes de leurs classes.
  Vérifier que la résolution de la chaîne (`src/server/services/rules.ts`, `resolved-ruleset`) remonte bien les entrées du ruleset personnel, et corriger sinon.
- **Les fiches du wiki.** Chaque entrée importée s'ouvre en fiche, avec le badge « référence personnelle » déjà prévu, et se trouve dans la liste des règles. Une fiche que le moteur ne sait pas jouer garde l'avertissement habituel.
- **Le partage** : les garde-fous de `specs/ruleset-personnel.md` §3 restent en place. Les joueuses de la table y ont accès, mais aucun lien public et aucun export n'est possible. Le vérifier par un test d'intégration, s'il n'existe pas déjà.
- **Ce qui date de 2014** : quatre artefacts et les modrons viennent de textes de 2014 (leur champ `source` le dit). La fiche l'affiche.

**Sous-tâches Haiku** : compter les entrées importées par type et les comparer aux fichiers ; vérifier que `git status` ne montre aucun fichier de `data/personnel/`.

**Critères d'acceptation**
- [ ] Les 13 sous-classes des joueuses, 58 dons, 52 sorts, 11 créatures et 109 objets magiques sont dans le ruleset personnel de la table. Le script le confirme par type, et liste les fiches incomplètes.
- [ ] À la création d'un personnage dans le monde de la table, on peut choisir par exemple le Collège de la Danse au niveau 3, le don Bagarreur de tavernes et le style de combat Duel ; un sort du Manuel apparaît dans la liste de sa classe.
- [ ] Aucun doublon avec un sort du SRD : les quatre homonymes sont tranchés.
- [ ] Le script fonctionne depuis le poste de l'auteur comme depuis un dossier donné en argument.
- [ ] Chaque entrée a sa fiche dans le wiki, avec le badge de référence personnelle.
- [ ] Aucun contenu de règles hors SRD n'entre dans Git : un test ou une vérification au moment du commit le garantit, et `git log` ne montre aucun fichier de `data/personnel/`.
- [ ] Le script relancé deux fois ne crée aucun doublon.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. Passe avant le reste du thème : c'est ce qui permet à la table de jouer. Suivi par V4-62.

**Ce qui a été fait** (à remplir à la clôture).
