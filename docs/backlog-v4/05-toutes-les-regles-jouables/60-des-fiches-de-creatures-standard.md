# ☑ V4-60 — Des fiches de créatures standard · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, chaque monstre, PNJ et créature convoquée suit la même fiche. Ses traits et ses actions s'écrivent avec les briques communes. Le corpus compte 316 monstres au SRD, plus 11 créatures personnelles, dont 8 esprits de convocation dont le profil suit le niveau du sort.

**Symétrie PNJ et PJ** (`docs/CAP.md` §2 ter) : un PNJ suit la même fiche de créature ou de personnage que le joueur, avec ses dés de caractéristiques pour ses actions. Les fiches standard de ce ticket et de V4-57 servent aux deux.

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.**
- `stat_block` est typé, mais `speed` y est du texte libre.
- `traits`, `actions` et `legendary_actions` sont surtout de la prose. Seules l'attaque et les dégâts sont chiffrés. C'est un troisième vocabulaire d'effet, à côté de `effects` et de `activation`.
- Une convocation (Esprit féerique…) n'a pas de forme pour « PV = 30 + 10 par niveau au-dessus de 3 ».
- 17 % des monstres sont jouables.
- Il n'y a pas de formulaire de création. La fiche PNJ allégée (`specs/` PNJ) est une autre forme, à rapprocher.

**À faire.**

**Méthode commune**, celle de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md). L'auteur l'a demandée le 9 décembre, pour harmoniser les fiches du wiki et pouvoir créer ses propres règles :
- lire d'abord `specs/editeur-de-fiche.md` : §2, §3, §4 et la ligne de la famille au §5 ;
- découper toutes les fiches de la famille, du SRD comme du contenu personnel, avec les briques communes de V4-54, et compléter le catalogue `docs/briques-de-regles.md` ; le découpage personnel reste dans `data/personnel/decoupage-briques.md` ;
- fixer la fiche minimale : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5, avec le nombre de fiches qu'elle couvre entièrement. Un ADR seulement pour un bloc ou une primitive nouvelle ;
- remettre tout le corpus dans cette forme : l'import SRD, le script de V4-53, tout ce qui lit l'ancienne forme (création de personnage, fiche, moteur), et les variantes, surcharges et sauvegardes (`specs/editeur-de-fiche.md` §3) ;
- afficher toutes les fiches de la famille de la même façon, avec les six mises en page existantes ;
- l'outil de création attend V4-63. D'ici là, l'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme ; on ne lui ajoute rien. Faire des esquisses d'abord pour tout écran nouveau (l'affichage de la fiche).

En plus pour cette famille :
- les actions de monstre avec les mêmes briques que les sorts et les aptitudes : attaque, sauvegarde, zone, recharge 5-6, utilisations par jour ;
- les valeurs d'un profil en formule du niveau du sort, pour les convocations ;
- dire comment la fiche PNJ allégée rejoint cette forme. Recommandation de la relecture : une seule forme de créature, dont la fiche allégée est une vue ; le solo fait agir les PNJ avec les mêmes activations que les monstres (ADR 0073).

**Critères d'acceptation**
- [x] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [x] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [x] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [x] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [x] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [x] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [x] Aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.
- [x] Un sort de convocation fait apparaître en combat l'esprit au profil du niveau de l'emplacement.

**Dépend de.** V4-56 (briques des actions et des traits) et V4-55.

**Ce qui a été fait** (10 décembre 2026, ADR 0160).
- **Esquisses** : l'auteur a hésité entre A (puces, cartes d'action) et B (bloc de statistiques classique), puis choisi E, la structure de A aux couleurs du parchemin (`FicheCreature`, `lib/ui/ficheCreature.ts`).
- **Forme** : `stat_block` v2 aux vitesses typées en mètres (`vitessesCreature.ts`, relecture `statBlockV1ToV2`) ; chaque action a un `id` et un `play` (coût, usage recharge ou par jour, allonge, portée, cibles, charge d'effets commune, multiattaque en `id` ; `creatureBlocks.ts`) ; actions bonus et réactions dans `actions` par leur coût ; `traits[].usage`, `legendary_actions.uses`.
- **Fiche minimale** : `REQUIRED_BLOCKS.monster = ["stat_block", "actions"]`, inchangée ; elle couvre entièrement les 316 monstres du SRD 2024 et les 3 créatures convoquées.
- **Moteur** : `npcAttackFromAction`, `npcSaveActionFromAction`, `multiattaqueDesActions`, `rechargeAbilitiesFrom` et `creatureResourcesFrom` lisent `play` d'abord, puis le texte anglais, puis le texte français (officiel et personnel). Une fiche PNJ affichée en français sait donc attaquer. La fiche PNJ allégée est une vue (`statblockFromMonsterBlocks`).
- **Traductions** : elles ne changent plus que les mots (`traductionCreature.ts`), ce qui corrige les dégâts décalés des fiches françaises (Dragon rouge adulte).
- **Corpus** : l'import SRD écrit `id` et `play` ; 654 des 783 actions du SRD 2024 se jouent, 213 monstres ont toutes leurs actions jouées. `scripts/convertir-creatures-v4-60.ts` (à blanc par défaut, `--write`) réécrit les 11 créatures personnelles (30 blocs) ; aucune surcharge de monstre n'existe. Les esprits de convocation restent jouables par leur profil en formules (V4-117, V4-121), leur bonus d'attaque étant une formule.
- **Couverture** : monstres jouables 53 → 78 sur 316 attendus après l'import, une fois les actions bonus et réactions de V4-135 ajoutées (103 sans elles, mais ce compte ignorait des actions que la donnée n'avait pas) ; `docs/couverture-srd.md` se régénère après la fusion.
- **Exception à « aucun champ pour une seule fiche »** : aucune.
- **Ancien formulaire** : il n'existe pas de formulaire de création de créature.
- **Ce que l'éditeur de V4-63 devra saisir** : les vitesses typées et `hover` ; pour chaque action, `id`, le coût, l'usage, l'allonge ou la portée, les effets (attaque, dégâts avec sauvegarde, état à la touche) et la multiattaque ; `usage` d'un trait ; `uses` et `legendary_cost` des légendaires.
- **Limites** : le budget et la résistance légendaires attendent V4-115. Les actions bonus, réactions et légendaires absentes de la donnée et l'incantation en briques ont été faites dans la même PR ([V4-135](135-les-actions-manquantes-des-monstres-srd.md)) ; jouer le reste des actions bonus et réactions : V4-139.
