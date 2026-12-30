# ☑ V4-303 — Le fait typé : le moteur dit ce qui s'est passé en données, la phrase vient après · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §2 · ADR 0198.

**Objectif.** Environ 680 faits sont aujourd'hui des phrases françaises écrites en dur dans les services (`faits.push`). On ne peut ni les varier, ni les fondre, ni les accorder. Une fois le ticket fait, un fait est une donnée (qui, fait quoi, à qui, avec quoi, quelle issue, quels chiffres), et sa phrase actuelle n'est plus que sa tournure par défaut.

**À faire.**
- Dans `src/core`, tests d'abord : le type `FaitNarrable` (sorte fermée, acteurs par identifiant d'entité, issue, chiffres à part), et `phraseParDefaut(fait)` qui redonne la phrase d'aujourd'hui au caractère près.
- Convertir par familles, une PR par famille, dans cet ordre : les jets et les gestes hors combat, les gestes des présents (`soloNpcTurns.ts`), les états et les ressources, puis le reste. Le combat a son ticket (V4-313), le voyage et le commerce aussi (V4-315).
- Le journal garde le fait typé (dans le `payload` de l'événement, sans table nouvelle) et le texte montré. S'arrêter et demander si une contrainte de la base refuse.
- Les chiffres restent toujours lisibles : la plume peut romancer la phrase, jamais cacher un total, un DD affiché ou des points de vie.

- **Taille** (audit, §5.6) : 324 des 676 faits sont dans `soloNpcTurns.ts` (8 405 lignes). Passer par un assistant unique `fait(…)` qui rend le fait et sa phrase, site par site, sous tests dorés ; la part mécanique peut aller à `dev-sonnet`.
- **Poids au journal** (audit, §5.2) : la phrase par défaut se recalcule du fait et n'est pas stockée ; le fait se range en clés courtes. Mesurer les octets par tour avant et après, et tenir le plafond de deux fois le poids actuel (`docs/QUOTAS.md`).
- **Le masculin par défaut** (audit, §4.4) : chaque fait converti perd son « il », son « ses » écrits en dur ; la phrase par défaut devient épicène ou accordée.

**Sous-tâches Haiku** : compter les `faits.push` restants après chaque PR ; lancer `npm run test:unit`.

**Critères d'acceptation**
- [x] Après conversion d'une famille, le fil se lit exactement comme avant (test sur un tour doré).
- [x] Aucun fait converti ne perd un chiffre (test).
- [x] Le compteur des faits encore écrits en dur baisse à chaque PR et figure dans « Ce qui a été fait ».

**Dépend de.** V4-302.

## Ce qui a été fait

**Première famille : les jets et les gestes hors combat (30 décembre 2026).**

- `src/core/plume/fait.ts` : le type `FaitNarrable`, la liste fermée des sortes (13), `phraseParDefaut`, l'assistant `fait(types, …)` qui range le fait et rend sa phrase, les crans `issue`, `marge` et `part_pv` pour les conditions des tournures, et la forme gardée au journal (`rangerLesFaits`, `relireLesFaits`). Les phrases sont dans `src/i18n/plume/faitsFr.ts`.
- Convertis : l'action libre et ses issues sans dé, tout jet du personnage (compétence, caractéristique, sauvegarde, Initiative), les tentatives des PNJ (`npcChecks.ts`), les pièges (désamorcer, se dégager).
- Au journal : le fait est sous `types` dans le `payload`, sans table ni migration. L'événement d'un jet passe de 458 à 667 octets (× 1,46) ; un test tient le plafond de deux fois.
- Phrases changées à dessein : « au choix du joueur » devient « au choix de la personne qui joue », « ce qu'il ou elle en retient » devient « ce que cela lui apprend ». Un PNJ qui tente de pister sous Passage sans trace est nommé comme le personnage le connaît, et non plus par son vrai nom (ADR 0144).
- **Compteur des `faits.push` et `facts.push`** écrits en dur, hors tests, dans `src`, `app` et `lib` : 886 avant, 881 après (la part convertie ne passait que rarement par un `push`). Laissés à d'autres : l'oracle (il ne sert qu'avec un modèle), le commerce (V4-315), les attaques et les sorts (V4-313).

**Un défaut trouvé en chemin, corrigé : ce que le monde faisait d'un tour ne se lisait nulle part sans récit.** La route, la faim, le poison, un vol, le repos, les gages, une réponse d'intrigue partaient dans la réponse du tour (`changes`), mais dans aucun événement ; l'écran, qui se construit du journal, ne les montrait pas, et « raconter autrement » les ignorait. Ils sont maintenant gardés avec les suites du tour (`duMonde`, `noterLesSuites`) ; sans récit ils se lisent sous le tour, sans redire ce qu'un autre événement du tour montre déjà.

**Le corps, les états, le monde et les présents (30 décembre 2026).**

- 174 sortes de faits en tout. Les phrases sont rangées par famille dans `src/i18n/plume/faits/` (`jetsFr`, `corpsFr`, `etatsFr`, `mondeFr`), et un test tient une phrase dorée par sorte : une sorte sans la sienne fait échouer les tests.
- Convertis : la faim, la soif, les chutes, le souffle, le milieu (froid, chaleur, altitude, verglas), les plantes, la cueillette et la traque ; les poisons, contagions, dépendances et peurs ; les jets contre la mort, la capture, l'héritage et la relève ; les quêtes, la justice, la confrontation, la dissipation ; ce que font les présents (`presentsDuTour.ts`) et leur façon de parler.
- **Le recueil** (`src/server/services/recueilDesFaits.ts`) accompagne l'exécution d'un tour : `dire({...})` rend la phrase et range le fait, sans doubler la signature de dizaines de services. Chaque événement ne garde que les faits dont il montre la phrase.
- Trois défauts corrigés au passage : un poison basique bu à son insu disait son nom (règle 5) ; un remède se lisait par sa clé, « (heal) » ; « 1 réussites ».
- **Compteur** des `push` qui ne passent pas par le fait typé : 881 avant, 835 après. Le reste appartient à d'autres tickets : `soloNpcTurns.ts` (223 phrases) est entièrement du combat, donc V4-313, comme les attaques, les sorts et les réactions, à la table aussi ; le voyage, le commerce, la fabrication et les gages vont à V4-315. Restent en phrases, à dessein, les refus, les aides et les erreurs, qui ne sont pas des faits du monde.
- **Le masculin par défaut** : la phrase d'aujourd'hui est gardée au caractère près. Celles qui portent encore un masculin (« secoué », « ébranlé », « pris d'un fou rire », « saisi d'effroi », « plus fort ») et les élisions manquantes (« de le mal », « de Aube ») passent à V4-305, qui a l'accordeur.
