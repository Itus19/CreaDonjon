# ☑ V4-224 — Les réactions de PNJ entre eux, et la malédiction du lycanthrope à la table · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-184 (20 décembre 2026, PR 427). Le tour solo ne joue les réactions d'un PNJ (Parade, Détourner l'attaque, Dévier le projectile) que contre le personnage ; la malédiction du lycanthrope n'est jouée qu'en solo et sur le personnage.

**À faire.**
- **Lire d'abord** : `src/server/services/detournerLAttaque.ts`, `src/server/services/opportunite.ts`, `src/core/rules/maledictionDuLycanthrope.ts`, la section « Les trois limites tranchées » de [V4-184](184-les-actions-de-monstres-a-declencheur-suite-2.md).
- **Réactions d'un PNJ contre l'attaque d'un autre PNJ** en solo : Parade, Détourner l'attaque contre un allié du personnage, Dévier le projectile.
- **La malédiction à la table** : la Morsure qui maudit un PJ (la sauvegarde passe par la demande au PJ) pose l'effet `curse` ; un PJ maudit à 0 PV devient lycanthrope sous la coupe du MJ (sa ligne passe au MJ, 10 PV).
- **Un PNJ maudit** (compagnon humanoïde du personnage) : l'effet sur sa fiche, et sa bascule à 0 PV.
- Le soleil et l'eau courante qui empêchent la Fuite brumeuse du vampire ; Dissipation de la magie au-delà du niveau 3 (le test de caractéristique).

**Critères d'acceptation.**
- Chaque geste a son test (noyau d'abord) ; `npm run typecheck && npm run lint && npm run test` passent.

**Fait** (20 décembre 2026, sans migration) :
- **Solo, PNJ contre PNJ** (`soloNpcTurns.ts`, `frapper`) : touché par l'attaque d'un autre PNJ (un compagnon contre un ennemi, ou l'inverse), le PNJ joue sa Parade ou son Bouclier en réaction s'ils font rater le coup (`reactionsEntrePnj.ts`, `paradeContreUnPnj` ; un Bouclier déjà levé ce round tient sans réaction) ; le chef gobelin détourne l'attaque sur un allié debout, de taille permise, à portée (sans plan : dans sa zone), et le même jet est rejoué contre lui (`frapper(…, { des, sansDetour })`) ; le géant de pierre dévie le tir et, réduit à 0, renvoie la force du coup au tireur (sa sauvegarde, au d20 du serveur). Une réaction par passage et par round (`ontReagi` en plus de la date de sa ligne).
- **Un compagnon maudit** : la Morsure d'un lycanthrope maudit aussi un compagnon Humanoïde du personnage (l'effet `lycanthropie:<sorte>` sur son entité) ; maudit (ce passage ou avant) et tombé à 0 PV, il se relève lycanthrope comme à la table : sa ligne reste à 0 PV, quitte le plan, sa fiche est stabilisée (trois réussites), et une ligne du lycanthrope du ruleset (« <nom> (lycanthrope) », `ficheDuRuleset`) prend sa case et son rang, à 10 PV, dans l'autre camp ; elle joue contre le personnage puis l'ennemi le plus proche (créature sans maître, comme le spectre levé).
- **La malédiction à la table** (`targetedRoll.ts`, `demandeDeMalediction`) : la Morsure d'un lycanthrope sur un Humanoïde demande la sauvegarde de Constitution à la cible ; ratée, la réponse pose l'effet (champ `malediction` de la demande, `saveRequests.ts` : écriture directe du MJ, ou changement signé de la joueuse sur sa fiche) ; réussie, la marque d'immunité contre ce lycanthrope. Déjà maudite ou immunisée : rien n'est demandé.
- **Le PJ maudit tombé à 0 PV à la table** (`lycanthropieALaTable.ts`, depuis `applyResolvedEffects`) : sa fiche est stabilisée (trois succès, rien d'irréversible), son jeton quitte le plan, et une ligne du lycanthrope (la fiche du ruleset, de l'autre camp, « <nom> (lycanthrope) ») prend sa place et son rang, à 10 PV, sous la coupe du MJ. Une joueuse qui le fait tomber lit l'indication, le MJ l'applique. En solo, rien ici : le tour des PNJ l'a déjà joué.
- **Fuite brumeuse au soleil ou dans l'eau** : sans Métamorphose possible, le vampire tombé à 0 PV au soleil (la scène, ou une zone de lumière du jour) ou dans l'eau (la scène sous l'eau, sa marque sous l'eau, ou une case d'eau peinte sur le plan, `surDeLEau`) est détruit.
- **Dissipation de la magie d'un PNJ en action bonus** (Aide divine) : un sort de niveau 3 au plus (ou celui de l'emplacement) prend fin, au-delà un test de sa caractéristique d'incantation contre 10 + le niveau (`dissiper`, d20 du serveur), comme sa Dissipation en action (V4-175).

**Limites** : aucune qui demande l'auteur.
