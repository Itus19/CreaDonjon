# Backlog V3.2 — 12. Les quêtes et les sorts en solo

Retour de l'auteur (28 novembre), après l'écran de fin : les quêtes et les sorts n'existent pas encore en solo, et les chiffres de fin de partie les attendent.

## Ce qui existe (vérifié le 28 novembre)

- **Quêtes** : le bloc `quest` (`src/core/schemas/blocks/quest.ts`) a ses états (`not_started`, `in_progress`, `succeeded`, `failed`, `abandoned`), et la colonne Quêtes du solo liste les quêtes actives du wiki (`buildQuestColumn`). Mais rien, dans un tour, ne crée une quête, ne l'accepte ni ne la fait avancer : seul le MJ le fait à la main.
- **Sorts** : la fiche jouable lance un sort par ses boutons (`characterActions.ts` : jet d'attaque de sort, emplacements, `canCastSpell`, concentration). Le tour solo, lui, ne connaît pas les sorts : « je lance Projectile magique » n'est reconnu ni par `intent.ts` ni par le catalogue du tour.

## Ordre recommandé

V3.2-96 (lancer un sort hors combat) puis V3.2-97 (en combat) : c'est du moteur, sans IA. Puis V3.2-94 et 95 (les quêtes). V3.2-98 (les chiffres de fin) en dernier, il lit ce que les autres écrivent.

---

### ☑ V3.2-94 — Une quête proposée, acceptée, suivie · `M` · **avec modèle IA** · Modèle conseillé : Opus

- Un PNJ qui confie une tâche dans le récit : l'IA la **propose** comme quête (sortie structurée, `ai_proposals`, règle 9) ; le moteur la valide contre le wiki (le donneur existe, il est présent) et crée la page de quête dans le monde de la partie, état `not_started`.
- La personne qui joue l'accepte ou la refuse (« j'accepte », ou un bouton sur la carte de la quête dans le fil) ; acceptée, elle passe `in_progress` et entre dans la colonne Quêtes.
- Une quête déjà écrite dans le wiki par l'auteur se propose de la même façon quand son donneur la confie.

**Critères d'acceptation**
- [x] Une quête proposée dont le donneur n'est pas présent est refusée par le moteur.
- [x] Accepter, refuser et « Annuler ce tour » sont testés.

**Fait (ADR 0128).** Récompense, choix de l'auteur du 28 novembre : l'XP est toujours donnée, chiffrée par le moteur selon l'enjeu que l'IA choisit (`modeste`, `serieux`, `grand`) ; la récompense matérielle n'est jamais automatique (V3.2-116).

### ☑ V3.2-95 — La quête avance avec l'histoire · `M` · **avec modèle IA** · Modèle conseillé : Opus

- Les étapes d'une quête (objectifs du bloc `quest`) se cochent quand le récit les accomplit : l'IA propose « étape accomplie », le moteur vérifie ce qu'il peut vérifier (l'objet est dans l'inventaire, le PNJ est mort, le lieu est atteint) et refuse le reste.
- Réussite, échec (le donneur est mort, le délai est passé) et abandon passent par le moteur, avec la récompense prévue au bloc (or, objet, XP) remise par le moteur, jamais chiffrée par l'IA (règle 8).
- Le journal garde chaque changement d'état : la chronique de fin (V3.2-78) les lit.

**Critères d'acceptation**
- [x] Tests : une étape « rapporter l'anneau » ne se coche pas sans l'anneau dans l'inventaire.
- [x] La récompense arrive une seule fois, même si le tour est rejoué.

**Fait (ADR 0128, § V3.2-95).** L'IA nomme l'étape par un jeton court (`quest_step`, `E1`) borné aux étapes ouvertes ; la vérification vit sur l'étape (`check` : objet, PNJ mort, lieu), un objet exigé par une quête inventée se vérifie au sac. Échec constaté par le moteur à chaque tour (donneur mort, `deadline` passée) ; abandon par la phrase (« j'abandonne la quête »). `bilanDesQuetes` compte réussies, échouées et abandonnées pour l'écran de fin (V3.2-98).

### ☑ V3.2-96 — Lancer un sort en solo · `M` · sans modèle IA · Modèle conseillé : Opus

- « Je lance Lumière sur mon bâton », « je soigne Mira avec Soins » : `intent.ts` reconnaît les sorts que le personnage peut lancer (`castableSpells`), par leur nom français, comme les armes aujourd'hui.
- Le moteur dépense l'emplacement (ou rien pour un sort mineur), demande le niveau d'emplacement s'il y a un choix, fait les jets (attaque de sort, sauvegarde de la cible avec le DD de la fiche, soins) avec le code de la fiche jouable (`characterActions.ts`), et tient la concentration.
- La narration reçoit le sort, sa cible et l'issue, comme pour une attaque. Un sort que la fiche ne permet pas (plus d'emplacement, pas connu) se refuse avec sa raison, sans tour perdu.
- Les sorts dont l'effet n'est pas encore jouable par le moteur (V3.1-132, l'avertissement des règles non jouables) se lancent quand même : emplacement dépensé, effet laissé au récit, et l'écran le dit.

**Critères d'acceptation**
- [x] Tests du noyau : nom de sort reconnu dans une phrase, sort inconnu ignoré, sort sans emplacement refusé.
- [x] Un repos long (V3.2-26) rend les emplacements.

**Sous-tâches Haiku** : libellés.

*Fait le 28 novembre.* Noyau : `spellCast.ts` (`spellGenre`, `slotLevelsAvailable`, `checkSpellCast`), lecture d'un sort dans `intent.ts` (`readSpell` : verbe d'incantation, forme explicite « avec Soins » / « le sort Soins », ou nom pour toute phrase ; le sort passe avant le verbe ordinaire, un nom au milieu d'une phrase ne lance rien), lexique `SPELL_CAST_VERBS_FR`. Serveur : `soloSpells.ts` (`loadSpellBook`, `castSoloSpell` : tous les refus avant le moindre dé, puis `rollSpellAttack` / `castSpell` de la fiche jouable, sauvegarde du PNJ avec sa fiche allégée, soins sur soi sans cible, combat ouvert par un sort de dégâts sur un présent, effet laissé au récit dit dans le fil) ; l'état de jeu relevé avant l'emplacement, pour « Annuler ce tour ». Écran : pastilles « Sort » et niveau d'emplacement. Les sorts entrent aussi dans l'avertissement « règle non jouable ». *Choix* : le serveur lance les dés d'un sort (comme les boutons de la fiche) ; les dés physiques pour un sort restent un suivi possible.

### ☑ V3.2-97 — Les sorts en combat · `M` · sans modèle IA · Modèle conseillé : Opus

- En combat (ADR 0121), un sort prend l'action, l'action bonus ou la réaction que dit sa fiche ; les PNJ font leur jet de sauvegarde avec leur fiche allégée ; les dégâts et les états s'appliquent comme ceux d'une arme ; une zone touche les présents qu'elle désigne.
- La concentration tombe sur un jet de Constitution raté quand le personnage est touché.
- Les sorts lancés par les PNJ sont hors périmètre (ils viennent avec V3.2-73, le tour d'un PNJ).

**Critères d'acceptation**
- [x] Tests : Mains brûlantes sur deux gobelins, un réussit sa sauvegarde et prend la moitié des dégâts.
- [x] Perdre la concentration met fin à l'effet.

*Fait le 29 novembre.* Noyau : `castingCost` (le temps d'incantation de la fiche : action, action bonus, réaction, ou `long` pour une minute et plus), `spellAreaFromRaw` (la zone, relue dans les données brutes du SRD, faute de bloc typé), `concentrationSaveDc` et `concentrationCheck` (règles 2024 : DD 10 ou la moitié des dégâts, au plus 30 ; une sauvegarde, ni le 20 ni le 1 ne décident seuls) ; `interpretIntent` rend pour un sort tous les présents nommés (`targets`), et « les gobelins » désigne toute la bande. Serveur : la boucle du tour dépense ce que dit le sort ; un sort d'une minute est refusé en combat, sans rien dépenser ; une zone lance les dégâts une fois et fait sauvegarder chaque présent visé (sa fiche allégée), avec ses dégâts et ses états, sous sa clé de combat ; un état imposé par un sort de concentration est tenu par un effet durable chez la cible (`concentration`, source le personnage), que la rupture retire avec l'état ; touché par un PNJ, le personnage concentré fait un jet de Constitution par coup (le serveur lance le dé), et la perd au premier raté ou à 0 PV, par le point unique `breakConcentration`. Écran : « action bonus », « réaction », « hors combat », et « +N dans la zone ». *Limites* : la durée chiffrée d'un sort (1 minute = 10 rounds) n'est pas encore décomptée, l'état ne tombe qu'avec la concentration ; « Annuler ce tour » ne retire pas l'effet posé sur une ligne de combat.

### ☑ V3.2-98 — Les chiffres de fin de partie : sorts, quêtes, repas, nuits · `S` · sans modèle IA · Modèle conseillé : Sonnet

- L'écran de fin (V3.2-78) et l'accueil comptent aussi : sorts lancés (et le préféré), quêtes réussies et échouées, repas pris, nuits passées (repos longs, V3.2-26).
- Tout se lit dans le journal par `chroniqueDuJournal` (`src/core/rules/chronique.ts`), sans ce qu'une annulation a défait. Un repas compte quand le journal l'a écrit : le geste « je mange » et les repas de la faim et de la soif (V3.2-106), qui s'écrivent même quand la survie est coupée.

**Critères d'acceptation**
- [x] Tests de chaque nouveau chiffre, annulation comprise (dans `vieEnChiffres`, voir ci-dessous).

*Fait le 29 novembre.* Les chiffres vivent dans `vieEnChiffres` (`src/core/rules/vieEnChiffres.ts`), le module des comptes de l'écran de fin, plutôt que dans `chroniqueDuJournal`, qui garde les lieux, les personnes et les moments : même journal, même règle d'annulation. Sorts : chaque tour qui porte `spell` (V3.2-96), et le plus lancé. Nuits : les repos longs du personnage (`world_update`, note « Repos long »), du bouton comme du récit. Repas : les `meal` que la faim et la soif écrivent (V3.2-106), même survie coupée ; boire seul n'est pas un repas. Quêtes : `bilanDesQuetes` (V3.2-95). Écran : cinq lignes au plus par colonne ; tours et retours passent sous « Bourse et trouvailles ». *Pas fait* : l'accueil (« Tes dés et tes titres ») lit la table des jets de toutes les parties, pas les journaux ; y ajouter ces chiffres demanderait de relire chaque journal, ce qui coûte en requêtes (docs/QUOTAS.md) : à décider avec l'auteur.

**Dépend de.** V3.2-94 à 97, et V3.2-106 pour les repas.

### ☑ V3.2-116 — La récompense d'une quête se négocie · `M` · **avec modèle IA** · Modèle conseillé : Opus

Retour de l'auteur (28 novembre) : seule l'XP d'une quête est automatique. L'or et les objets se négocient avec le donneur, s'affichent sur une annonce, ou viennent de sa reconnaissance.

- À l'offre, le moteur tire **une fois** ce que le donneur peut payer, selon l'enjeu et sa richesse (la ville en agrégat, sa fiche allégée). C'est un secret du MJ : la carte de l'offre ne le montre pas, la narration le reçoit dans `secrets-du-mj`.
- **Une annonce** (guilde, mairie, panneau du village) montre la somme : la quête naît avec sa récompense en `grant`, visible.
- **Négocier** : « je veux 50 po », « c'est trop peu » lancent un jet de Persuasion ou d'Intimidation (le moteur choisit et lance, ADR 0113). La réussite dévoile une part du budget, plus grande pour une réussite large ; la somme convenue s'inscrit sur la quête (`grant`) et sur la carte. Un échec garde l'offre de départ, ou rien si le donneur se vexe (son attitude).
- **Sans accord**, à la réussite, un donneur très reconnaissant (bande d'amitié haute) donne un cadeau tiré du même budget ; les autres remercient.
- L'IA ne chiffre jamais une somme (règle 8) : elle raconte l'offre et la négociation, le moteur fixe les nombres.

**Critères d'acceptation**
- [x] Tests du noyau : budget tiré à graine fixe, part dévoilée selon la marge du jet, cadeau selon l'attitude.
- [x] Une négociation annulée (« Annuler ce tour ») rend l'offre d'avant.

**Fait (ADR 0128, § V3.2-116).** Budget tiré à l'offre (graine : la partie et le titre), gardé sur la carte du journal (`budget_po`), jamais montré ; la narration le reçoit dans `secrets-du-mj`. Annonce : champ `notice_quest` de la narration, quête sans donneur, somme affichée. Négociation : lexique fermé (`negociationDansLaPhrase`), DD 12, 15 ou 18 selon l'enjeu, une par quête ; moitié, trois quarts ou tout le budget à 0, 5 ou 10 de marge ; un échec de 5 ou plus vexe un donneur qui n'est pas amical. Cadeau : un quart à la moitié du budget, pour un donneur à la bande d'amitié forte ou extrême.

**Dépend de.** V3.2-94 et 95.


### ☑ V3.2-117 — Les sorts de soin du SRD se jouent · `S` · sans modèle IA · Modèle conseillé : Sonnet

Trouvé en faisant V3.2-96 (29 novembre) : `scripts/ingest-srd.ts` lit `damage_at_slot_level` et `damage_at_character_level`, mais pas `heal_at_slot_level`. Les sorts de soin du SRD (Soins, Mot de guérison, Soins de groupe…) n'ont donc pas de bloc `effects` : en solo, ils se lancent comme « effet laissé au récit », sans PV rendus.

- L'import lit `heal_at_slot_level` et écrit la formule du soin au niveau de base dans `effects` (sans type de dégâts : `spellGenre` y reconnaît un soin), avec la montée par niveau d'emplacement comme pour les dégâts. Le modificateur de caractéristique d'incantation (`+ MOD` dans la donnée source) passe par le parser fermé, comme les autres formules.
- Réimporter le SRD en ligne selon la méthode habituelle de l'import (voir `docs/QUOTAS.md` pour ce que ça coûte).

**Critères d'acceptation**
- [x] Test de l'import : Soins donne une formule de soin au niveau 1, plus forte à un emplacement de niveau 3.
- [ ] En solo, « je lance Soins sur Mira » rend des PV, et soigne quelqu'un à 0 PV. *Après la réimportation du SRD en ligne.*

*Fait le 29 novembre.* `srdHealing` (`srdMapping.ts`) lit `heal_at_slot_level` ; le « MOD » de la source devient la variable `{spell_mod}`, que `castSpell` remplit avec le modificateur de la caractéristique d'incantation (`resolveDamageRoll` reçoit ses variables). Points de vie temporaires (Simulacre de vie) et maximum augmenté (Aide) ne sont pas des soins : ils restent au récit. Le soin vaut aussi pour la fiche jouable de la table, qui lance par `castSpell`. Reste : réimporter le SRD en ligne.

**Sous-tâches Haiku** : vérifications.

### ☑ V3.2-118 — La durée d'un sort se décompte en combat · `S` · sans modèle IA · Modèle conseillé : Opus

Trouvé en faisant V3.2-97 : un état imposé par un sort de concentration (Immobilisation de personne) ne tombe aujourd'hui qu'avec la concentration. La durée de la fiche (« Concentration, up to 1 minute ») n'est pas décomptée.

- Lire la durée du sort (`spell_casting.duration`) en rounds (1 minute = 10 rounds, 10 minutes = 100) et la poser sur l'effet durable (`remainingRounds`) que `castSoloSpell` crée. La bascule de tour la décompte déjà (`expireFeatureEffects`).
- Le jet de sauvegarde répété en fin de tour, quand la fiche le prévoit (Immobilisation de personne : Sagesse à la fin de chaque tour de la cible), passe par `repeatSave`, qui existe déjà (V3.1-195).

**Critères d'acceptation**
- [x] Tests du noyau : la durée lue en rounds ; un effet d'une minute part après 10 rounds.
- [x] Un PNJ immobilisé qui réussit sa sauvegarde de fin de tour est libéré.

*Fait le 29 novembre.* `spellDurationRounds` (1 minute = 10 rounds) pose la durée sur l'effet tenu par la concentration ; le round solo, que personne ne bascule à la main, fait maintenant ce que fait la bascule de la table (`finDuRoundSolo`) : les sauvegardes refaites des PNJ à la fin de leur tour, puis le décompte au début du tour du personnage. La sauvegarde refaite se déclare dans `data/srd/spell-targets.json` (`repeat_save: "turn_end"`, Immobilisation de personne et de monstre), posée sur l'effet à l'import ; elle prend effet à la prochaine réimportation du SRD. En plus : un PNJ paralysé, étourdi, inconscient, pétrifié ou neutralisé ne joue plus son tour (`empecheDAgir`) — il attaquait encore.

### ☑ V3.2-119 — « Annuler ce tour » retire l'état posé sur un adversaire · `S` · sans modèle IA · Modèle conseillé : Opus

Trouvé en faisant V3.2-97 : l'annulation retire les effets durables posés sur le personnage depuis le début du tour (`deleteFeatureEffectsCreatedSince`, filtré par `entity_id`), mais pas ceux posés sur une ligne de combat (`combat_participant_id`). Annuler un sort de concentration qui a immobilisé un gobelin laisse l'effet en base.

- Étendre le retrait aux effets posés pendant le tour sur les lignes du combat de la partie, avec la même borne de temps. Seul le personnage solo administre son monde : l'écriture reste directe.

**Critères d'acceptation**
- [x] Test d'intégration : lancer Immobilisation de personne en combat, annuler le tour, plus aucun effet ni état sur la ligne du gobelin.

*Fait le 29 novembre.* Plus large que prévu : l'annulation ne rendait aucune ligne de combat, pas même ses PV. `lastUndoableTurn` relève désormais les lignes que le tour a changées (le `before` des événements `combat`, le premier de chacune) ; l'annulation les rend (PV, PV temporaires, états, concentration, ressources) avant l'état du personnage, et retire les effets posés sur des lignes depuis le début du tour. Un combat ouvert par le tour part entier, comme avant. Pas rendu : le numéro de round, et un effet qu'une fin de round a fait expirer pendant le tour.
