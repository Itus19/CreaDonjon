# ☑ V3.2-193 — Le tamis et la frise : ce qu'on raconte, siècle par siècle · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À 2 000 ans, le plafond de 500 événements écarte toutes les fins de règne et deux tiers des fondations : la frise d'un monde ancien est plus pauvre que celle d'un monde jeune.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Importance de chaque événement (morts, villes touchées, rang des États, durée).
- Tamis avec couverture par siècle ; nouveaux genres d'entrée de frise (catastrophe, épidémie, famine, migration, économie, révolte, sécession, chute, ville prise, ville ruinée, traité, climat), libellés dans `messages/`.
- Plafond mesuré (cible 1 500 pour 2 000 ans) et noté dans `docs/QUOTAS.md`.
- Résumé compact dans `generated_world` (spec §7.2) : maîtres successifs, pics de population, ruines, royaumes disparus, climat du présent.
- Le tamis des rancunes (`siftGrudges`) relit aussi les villes perdues et les royaumes déchus.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §7.1, §7.2.

*L'importance*, de 0 à 10, calculée à l'écriture de l'événement à partir de chiffres, jamais d'un genre seul : `2 × log10(1 + morts) / 2 + villes touchées (1 point pour 5, plafonné à 2) + rang (2 si une capitale ou un État de la carte est en cause, 1 pour une cité) + durée (1 point pour 5 ans, plafonné à 2) + rupture (2 pour ce qui change la carte : ville prise, sécession, chute, ruine, naissance d'un État)`, borné à 10. Une guerre imposée par la carte vaut 10.

*Le tamis* est une fonction pure du journal (`sift(journal, monde, plafond)`), en quatre passes, chacune dans l'ordre (importance décroissante, puis identifiant) :
1. **Les incontournables** : naissance et mort de chaque État, guerres de la carte, fondation des capitales, événements du règlement final (V3.2-192).
2. **La couverture par siècle** : chaque siècle reçoit `plafond / (2 × nombre de siècles)` places, remplies par ses événements les plus importants ; un siècle sans rien d'important garde quand même son meilleur événement.
3. **La couverture par sujet** : chaque État, présent ou disparu, a au moins trois entrées ; chaque cité de la carte, au moins une au-delà de sa fondation ; chaque ruine, sa désertion.
4. **Le reste du plafond** par importance, sans qu'une famille (§12.10) dépasse 30 % du total.

Les causes suivent : si un événement est gardé et que sa cause directe (`because`) ne l'est pas, la cause est résumée dans le texte court de l'entrée (« après trois ans de sécheresse ») plutôt qu'ajoutée. Cette règle remplace celle de §12.10.

*La frise.* Identifiant de l'entrée : `history:` suivi de l'identifiant stable de l'événement (§12.5) ; réécrire la même chronique ne crée donc aucun doublon. Titres courts construits par le noyau à partir de gabarits ; les libellés des genres et des causes dans `messages/` (sous-tâche Haiku). Tout est réservé au MJ (`visibility: gm`).

*Le plafond* se mesure : produire la frise d'Anteau à 300, 1 000 et 2 000 ans, noter le nombre d'entrées et le poids en octets dans `docs/QUOTAS.md` (cible : 1 500 entrées, 400 Ko au plus, car chaque partie copie son monde, ADR 0126). Si le poids dépasse, on baisse le plafond ; on n'ajoute pas de table.

*Le résumé compact* (`generated_world`, MJ seulement), en tableaux pour tenir en peu d'octets, validé par Zod :
- par ville : fondation, maîtres successifs (`[année, État]`), population la plus haute et son année, abandon et refondation, les huit fléaux de sa mémoire, parts de peuples au présent ;
- par État, présent ou disparu : nom, naissance, mort, cause, capitales successives, plus grande étendue (année et nombre de villes ; la liste des villes seulement pour les royaumes disparus) ;
- les ruines : nom, emplacement, fondation, abandon, cause, dernier maître ;
- le climat du présent.
Cible : moins de 150 Ko pour Anteau à 2 000 ans, mesuré et noté. L'instantané de l'état pour reprendre le pas (V3.2-196) est un autre morceau, mesuré par V3.2-196.

*Les rancunes.* `siftGrudges` lit les rancunes des États au présent (V3.2-191), les royaumes disparus dont une maison survit, et les villes perdues depuis moins de cent ans.

*Pièges.* Le tamis ne tire aucun dé : à journal égal, frise égale. Il ne lit pas l'état, seulement le journal et le résumé. `maxEvents` de `simulateHistory` disparaît au profit du plafond du tamis.

*Tests.* Ceux du ticket, plus : aucune famille au-dessus de 30 % ; chaque État disparu a ses trois entrées ; un journal vide de guerres donne quand même une frise ; les incontournables survivent à un plafond de 100.

**Sous-tâches Haiku** : Libellés des nouveaux genres dans `messages/`.

**Critères d'acceptation**
- [x] Chaque siècle d'un monde de 2 000 ans a au moins une entrée de frise (test).
- [x] La taille de la frise et du résumé, pour Anteau à 2 000 ans, est mesurée et sous le plafond noté.
- [x] Même chronique réécrite : aucune entrée en double (identifiants stables, test).

**Dépend de.** V3.2-192.

**Ce qui a été fait** (à remplir à la clôture).

*PR 1 sur 3 (7 décembre)* : l'importance par chiffres (`importanceOf(event, contexte)`, lue à l'écriture) ; le tamis pur `sift` (`sim/tamis.ts`) en quatre passes ; les notes de cause (`Chronicle.notes`, en tête du texte de l'entrée) ; `maxEvents` remplacé par `plafond`. Écarts : les places d'un siècle se partagent d'abord entre ses familles (sinon 2 fins de règne sur 1 094 à 2 000 ans) ; la limite de 30 % par famille vaut pour les passes 2 à 4 ; plafond 1 300 au lieu de 1 500, car 1 500 pesait 435 Ko (mesures dans `docs/QUOTAS.md`). 

*PR 2 sur 3 (7 décembre)* : onze genres de frise nouveaux (`epidemic`, `famine`, `migration`, `economy`, `revolt`, `secession`, `fall`, `town_taken`, `ruin`, `treaty`, `climate`), libellés en français et en anglais. Gab a choisi l'esquisse C : chaque genre prend la teinte la plus proche parmi les cinq et un signe de texte (`signeGenre`), dessiné dans le point de l'axe et de la carte. 

*PR 3 sur 3 (7 décembre)* : le résumé compact (`zHistorySummary`, `sim/resume.ts`) dans `generated_world.history`. Il pèse ≈ 148 Ko pour Anteau à 2 000 ans ; fléaux à plat par rang de genre, peuples dès 5 %, rancunes regroupées par paire et par ville. `siftGrudges(entries, résumé)` relit aussi les rancunes d'États au présent, les royaumes disparus dont une maison survit (dans leur dernière capitale) et les villes perdues depuis moins de cent ans. Le service des intrigues lit le bloc `generated_world` en plus.
