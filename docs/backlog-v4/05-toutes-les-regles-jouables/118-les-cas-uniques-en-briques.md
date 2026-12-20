# ☐ V4-118 — Les cas uniques en briques étroites · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md) §7

**Objectif.** Le catalogue de V4-54 a trouvé 13 règles de l'échantillon dont un morceau n'entre dans aucune brique commune (9 du SRD, 4 du contenu personnel). Selon l'ADR 0059, aucune ne reste un simple texte : chacune reçoit une **brique étroite** (groupe H), de la donnée Zod réglable. Deux buts, demandés par l'auteur le 9 décembre : que le moteur joue ces règles, et que l'auteur puisse écrire une règle maison qui reprend la même mécanique avec d'autres valeurs. Au troisième cas concret, une brique étroite se fond dans une brique commune sans casser les fiches.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` §7 (les briques H et ce qui se règle), `docs/adr/0059-*.md`, `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique étroite reste dans le vocabulaire commun (`zEffect`, `zModifier`, l'effet qui dure, `zPatch`) : un champ ou un type de plus, nommé par ce qu'il fait, jamais par la fiche qui l'emploie.
- **Les briques du SRD** :
  - **H1** issue de sauvegarde retouchée : une opération sur le jet (famille des opérations de `playable.ts`) qui change les deux issues d'une sauvegarde (réussite → aucun dégât, échec → moitié). Esquive totale du roublard et du moine.
  - **H2** cible de modificateur `damage.spell.<clé>` dans `modifierTargets.ts`, lue par le calcul des dégâts d'un sort. Décharge déchirante.
  - **H3** effet `swap_initiative` (créature consentante, au début du combat). Vigilant.
  - **H4** répartition d'une quantité choisie entre plusieurs cibles (réserve, nombre de cibles, plafond par cible), sur l'effet de soins ou de dégâts. Survivance.
  - **H5** champ `on_pass` dans `zPatch`, pour retoucher ce que fait une sauvegarde réussie. Sort mineur appuyé.
  - **H6** objet fabriqué à variantes : une liste fermée de variantes (`variants`), une durée, un nombre maximal. Lignage gnome.
  - **H7** cible de modificateur `size`, lue par la lutte, la place occupée et les armes lourdes. Forme de géant.
  - **H8** sauvegarde répétée qui aggrave : sur un échec, l'effet qui dure passe à un état suivant au lieu de rester ; sur une réussite, il cesse. Basilic.
  - **H9** état à niveaux : un niveau courant sur l'état, un malus par niveau, un niveau fatal, une perte de niveaux au repos. Épuisement.
- **Les briques du contenu personnel**, sans nommer de règle personnelle dans Git (le nom et le texte sont en base et dans `regles-personnelles/decoupage-briques.md`) :
  - **H10** ignorer l'abri d'une cible : un drapeau lu par le calcul de l'abri.
  - **H11** effet `learn_spell_temporary` : la créature connaît un sort pris à une autre pour une durée donnée, que la cible perd pendant ce temps.
  - **H12** ne pas pouvoir lâcher un objet : une restriction posée par l'effet qui dure, levée par un effet de fin (C20 de V4-112) ; à rapprocher des malédictions de V4-95.
  - **H13** jeu de cartes : une table tirée (G4 de V4-114) dont chaque entrée porte ses propres effets, avec ou sans remise.
- **L'éditeur** n'est pas dans ce ticket : V4-63 donnera un champ par brique. Ici, les briques s'écrivent dans les blocs, et une fiche maison peut déjà les employer par la saisie existante (skill `saisir-regles`).
- Une brique peut se livrer seule : la PR coche sa ligne au §7 et met à jour la ligne `coverage` de la fiche du SRD concernée.

**Sous-tâches Haiku** : vérifier que les tests ne citent que des fiches du SRD ; recenser dans le corpus les autres règles qui emploieraient chaque brique H (si une en trouve trois, la signaler pour qu'elle passe commune).

**Critères d'acceptation**
- [x] Les 13 briques H existent comme données Zod, chacune avec ses tests dans `src/core`, et les 9 règles du SRD du §7 sont jouées par le moteur.
- [x] Une fiche maison de test reprend au moins H4 et H9 avec d'autres valeurs (une autre réserve, un autre malus) et le moteur la joue.
- [x] Aucun type d'effet de plus que H3 et H11 : total au plus 27 (`specs/editeur-de-fiche.md` §2.4). (V4-118 n'en ajoute aucun.)
- [x] Aucun nom ni texte de règle personnelle dans un fichier suivi par Git.
- [x] `docs/briques-de-regles.md` §7 : chaque brique livrée est marquée « existe » ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 (types communs). H9 après V4-105 (états) ; H12 après V4-112 (mettre fin à un effet) ; H13 après V4-114 (table tirée). Les autres peuvent se faire dès V4-61, une à une, en parallèle des tickets V4-104 à V4-117.

**Ce qui a été fait, premier lot (19 décembre 2026).** Le principe : une règle jouée par sa clé dans le code devient une donnée de sa fiche, qu'une règle maison reprend avec d'autres valeurs. Tests : `src/core/rules/briquesEtroites.test.ts` (fiches maison de test, aucune règle personnelle nommée).
- **Déjà là avant ce ticket** : H4 (`heal.pool`, `up_to_half`, V4-171), H8 (`repeat_save.escalate`, V4-184), H13 pour le tirage (`roll_table`, un effet par entrée, V4-114), H14 (V4-55).
- **H1** : cibles `evasion` (la Dextérité, comme avant) et `evasion.<car>` ; la fiche dérivée porte `evasionAbilities`, que lisent la sauvegarde demandée à la table, les sauvegardes d'actions et de sorts de PNJ en solo et la fenêtre de réaction (`Esquive`, `caracteristiquesDEsquive`, roublard.ts).
- **H2** : cible `damage.spell.key.<clé>` (le jet de dégâts de sort connaît sa clé), et le joker de choix `{choice:*.<suffixe>}` (`resolveChoiceTargets`, une cible par réponse). Décharge déchirante est désormais une donnée (modifiers-2024.json) ; `bonusDeDechargeDechirante` est retiré.
- **H3** : drapeau `initiative.swap` (Vigilant), lu à l'ouverture du combat au lieu de la clé du don. Aucun type d'effet de plus.
- **H5** : drapeaux `spell_miss.half_damage.cantrip` (Sort mineur appuyé, en données) et `spell_miss.half_damage` (tous les sorts, pour une règle maison) ; `sortAppuye` remplace la clé de l'aptitude.
- **H7** : la Forme de géant du goliath, une activation de données (action Bonus, une fois par repos long, à partir du niveau 5) qui pose 10 minutes de taille G, +10 pieds et l'Avantage aux tests de Force.
- **H9** : `levels` sur l'effet qui dure d'une fiche d'état (maximum, malus aux d20, pieds de Vitesse, niveau fatal, perte au repos long). L'Épuisement du SRD s'écrit ainsi et quitte `ETATS_EN_ATTENTE` ; la fiche du personnage et le repos long lisent l'échelle de son ruleset (une variante la change).
- **Après la fusion** : réimporter le SRD 2024 (`modifiers` et `playable` : Vigilant, Décharge déchirante, Sort mineur appuyé, Forme de géant), puis régénérer `docs/couverture-srd.md`. Tant que l'import n'est pas refait, l'échange de Vigilant, Décharge déchirante et Sort mineur appuyé ne jouent plus en ligne (leur clé n'est plus lue), et la Forme de géant n'y est pas encore.

**Second lot (19 décembre 2026, même PR, « Compléter d'abord »).**
- **H10** : drapeaux `cover.ignore` (toute attaque), `cover.ignore.ranged_weapon`, `cover.ignore.spell_attack` ; la fiche porte `ignoredCover`, `abriApresLesRegles` (abri.ts) retire l'abri partiel ou important, jamais l'abri total. Lu par l'attaque d'arme en solo (`turnIntent`), le sort d'attaque en solo (`soloSpells`, une sauvegarde garde son abri) et le jet ciblé de la table (`targetedRoll`, `caAvecAbri`).
- **H12** : restriction `keep_item` d'un effet qui dure : l'objet qu'il nomme (la ligne de sa malédiction, ou sa source `item:<id>`) ne quitte ni le sac ni la main (`refusDeSeSeparer`, `lignesQuiSeSeparent`). Refusée par `writeInventory` (erreur `kept_item`, 409), au geste d'équipement, et l'écriture du bloc la remet. La Hache du berserker la reçoit de `garde_l_objet` ; Délivrance des malédictions (C20) lève l'effet. Coût : une lecture des effets de la fiche, seulement quand une ligne sort du sac ou s'ôte.
- **H13** : `roll_table` avec `without_replacement` (et `returns` sur une entrée qui revient) : le dé ne désigne qu'une entrée qui reste (`tirerSansRemise`, tableTiree.ts) ; ce qui est tiré se garde dans les usages du personnage (`table:<nom>`, un bit par entrée, hors des recharges de repos). Une table compte jusqu'à 30 entrées.
- **H6** : `max_active` d'un effet qui dure : le porteur garde au plus N exemplaires de la règle, toutes variantes ; un de plus fait tomber le plus ancien (`aRetirerSousLePlafond`, featureActivation). L'appareil mécanique du gnome des roches est en données (playable-2024.json, 10 variantes, une par effet de prestidigitation, 8 heures, trois à la fois). Le trait et la sous-espèce partagent l'index : l'import ne pose plus de bloc jouable sur une espèce ou une sous-espèce.

**Troisième passe (même PR, second « Compléter d'abord »).**
- **H6, un vrai objet** : `crafted_item {ac, hp}` d'un effet qui dure. À la pose, une ligne du sac du porteur naît (`crafted {rule, effect, ac, hp}`, nommée comme l'effet) et l'effet la garde (`fabrique`) ; elle disparaît quand il prend fin, par n'importe quel chemin de fin (`expireFeatureEffects` : 8 heures, démonté, Délivrance…) ou sous le plafond (`max_active`). L'appareil du gnome des roches est CA 5, 1 PV.
- **H13 hors d'une activation** : les déclencheurs d'une fiche (`fireTriggersForCharacter` : début de tour, tests, jets ciblés) lisent les tirages dans les usages et y écrivent les nouveaux (une écriture, seulement quand une table sans remise a tiré). Le lot d'un repos ne les garde pas (le repos réécrit ses usages).

**Quatrième passe (même PR, troisième « Compléter d'abord »).**
- **L'appareil donné suit son sac** : quand l'effet prend fin (ou tombe sous le plafond), la ligne se cherche dans le sac qui la tient, celui de son auteur ou d'une autre créature (`listEntitiesHoldingItem`, une requête par appareil qui tombe ; la RLS ne rend que les sacs que l'appelant lit).
- **Pièges** : leurs tables sans remise gardent leurs tirages dans l'instance du bloc des pièges (`tirages`), plusieurs victimes d'un même déclenchement comprises, quand l'appelant a le bloc (solo, écran du MJ).
- **PNJ** : un sort de PNJ (`resoudreSortDePnj`) lit et rend les tirages ; le tour des PNJ en solo (action et action légendaire) et le monstre à la table les écrivent dans les usages de la ligne du lanceur (`resources_used`).

- **Le pas d'une joueuse en combat** (quatrième « Compléter d'abord ») : `frapperAvecLePiege` reçoit `garderLesTirages`, et `piegesAuPas` garde les tirages par une seconde écriture signée du même piège (`engine_spring_trap` remplace l'instance entière, l'état d'après compris ; aucune migration).

- **L'Épuisement qui tue** (cinquième « Compléter d'abord ») : toute écriture de l'état de jeu qui fait monter le niveau (`applyRuntimeStateChange` : voyage, milieu, survie, correction à la main…) lit l'échelle du ruleset (campagne, sinon monde) ; au niveau fatal, la créature meurt (`mortParEpuisement` : 0 PV, trois échecs aux jets contre la mort), ce que la fin de partie solo lit déjà. L'écart de couverture de l'Épuisement tombe.

- **Les dégâts répartis** (sixième « Compléter d'abord ») : `deal_damage` prend `pool` (le montant est une réserve lancée une fois) et `max_per_target` (le plafond par cible). `runEffectList` répartit la réserve avant la cible (`repartirDesDegats`) : les parts que le lanceur a choisies (`parts`), sinon dans l'ordre jusqu'au plafond, sinon à parts égales ; la Résistance de chaque cible joue ensuite sur sa part. H4 couvre désormais soins et dégâts.

- **Les parts choisies** (esquisses choisies par l'auteur le 19 décembre : table A, solo B). À la table, une activation dont la réserve de dégâts touche deux cibles ou plus, en combat, joue tout au jet sauf ces dégâts : la rangée reçoit la réserve lancée et un jeton signé (`reserveALaTable.ts`, même clé que les jetons de déplacement), montre des pas « − / + » sous la rangée (`RepartirLaReserve`, `lib/ui/reserveDeDegats.ts`), et « Infliger » (`POST /api/entities/[id]/actions/reserve`) applique les parts vérifiées par le noyau (`partsPermises`), avec la Résistance de chaque cible ; le jeton ne sert qu'une fois (`reserve:jeton` dans l'état de jeu du lanceur). En solo, la phrase dit la consigne sans nombre (`repartitionDeLaPhrase` : « tout sur le chef », « le plus sur le chef », « à parts égales »), lue pour les sorts à sauvegarde et les sorts de dégâts à réserve sur plusieurs cibles.

- **Les parts partout** (septième « Compléter d'abord ») : une réserve peut aussi vivre dans les branches d'une sauvegarde (la part d'une réussite suit le rapport des deux branches : la moitié pour un sort « pour moitié »). À la table, un sort de zone à sauvegarde sans activation (`sortDeZoneALaTable`) retient la réserve quand il ne touche que des créatures : les sauvegardes se jouent au jet, l'issue de chacune part dans le jeton, et l'outil de dés montre les pas « − / + » sous le geste ; « Infliger » plie la part d'une réussite selon la fiche. En solo, `activateFeature` lit la consigne de la phrase (`phrase`), passée par les aptitudes jouées par une phrase à plusieurs cibles (clerc, paladin, objets jetés).

- **Un PJ dans la zone** (huitième « Compléter d'abord ») : la réserve se retient aussi quand un PJ est pris dans la zone. Sa demande de sauvegarde est préparée au jet (désavantage, état tenu, recul) et signée dans le jeton ; « Infliger » l'ouvre avec la part choisie pour un échec, et la moitié (ou rien) pour une réussite, selon la fiche (`ouvrirDemandesDeZone`, sorti du jet ciblé). Un PJ qui rate d'office (ses états) prend sa part directement.

**Limites qui restent.** L'effet de l'appareil, activé par une action Bonus, reste au récit ; un joueur dont l'appareil est dans le sac d'une autre personne ne peut pas l'en retirer (la RLS), le fait est consigné ; H12 ne lit pas les malédictions des monstres sans fiche (`tenu:`) au sac, ils n'en ont pas. Une échelle d'Épuisement ne dépasse pas 6 niveaux (le stockage `exhaustion` est borné à 6). L'Esquive totale ne se lit pas sur la part d'une créature infligée après coup, ni le Sort mineur appuyé sur une réserve.
