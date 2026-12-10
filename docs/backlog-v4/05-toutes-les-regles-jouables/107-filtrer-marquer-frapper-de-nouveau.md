# ☑ V4-107 — Filtrer les cibles, marquer une cible, frapper de nouveau · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Quatrième du classement de V4-54, environ 140 règles. Trois manques voisins, tous autour de « qui est visé, et combien de fois » : le filtre de cible n'existe que pour les sorts (type de créature), pas dans une activation, et ne sait dire ni « blessée », ni « de taille G ou moins », ni « sauf les créatures que vous choisissez » ; rien ne dit « la cible de votre Marque du chasseur » ; un effet qui dure ne peut pas se rejouer à chaque tour (Arme spirituelle, déplacer la marque) faute d'usages illimités. Une fois le ticket fait, ces règles s'écrivent sans champ propre.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **B3, le filtre de cible** : dans `targets` d'une activation et dans l'effet, un filtre fermé : type de créature, taille maximale, « blessée » (PV sous le maximum), « a une tête », état porté, et l'exclusion de créatures choisies d'une zone (Façonneur de sorts). Une seule fonction, que le ciblage des sorts (`targetRestriction.ts`) rejoint.
- **B5, la marque** : une condition « porte l'effet X posé par moi » dans `zCondition`, lue par les règles de la source (dégâts en plus sur la cible marquée, avantage contre elle, D10 de V4-105 pour le duel).
- **D7, frapper de nouveau** : un jeton sans limite d'usages tant que l'effet dure, payé à chaque fois par une action bonus ou l'action Magie (Arme spirituelle, Sphère de feu, Rayon de lune), et le transfert d'un effet à une autre cible (déplacer la Marque du chasseur ou le Maléfice quand la cible tombe).
- Exemples à faire passer en test : Marque du chasseur, Arme spirituelle, Proie du chasseur, Immobilisation de personne (humanoïde), Façonneur de sorts.

**Sous-tâches Haiku** : lister les fiches du SRD dont `coverage` porte `target_filter`.

**Critères d'acceptation**
- [x] La Marque du chasseur se pose, ajoute ses dégâts à la cible marquée seulement, et se déplace quand la cible tombe.
- [x] Arme spirituelle se rejoue à chaque tour en action bonus tant qu'elle dure.
- [x] Immobilisation de personne refuse une cible qui n'est pas humanoïde, par le même filtre qu'une activation.
- [x] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. Prépare V4-55 (sorts) et V4-57 (sous-classes).

**Ce qui a été fait** (10 décembre 2026, ADR 0159).
- **B3** : `zTargetFilter` (`effectVocabulary.ts`) : type visé ou exclu, taille maximale, « blessée », « a une tête », un état porté. Une seule fonction, `filtreDeCible` (`targetRestriction.ts`), que `isValidTarget` (sorts) rejoint ; `planActivation` la lit sur le profil des cibles (`profiles`) : une cible choisie refusée arrête tout avant le moindre dé (`target_filtered`), une zone ne touche que qui passe le filtre. `exclureChoisies` épargne des créatures choisies d'une zone : les deux Façonneurs de sorts (PJ et PNJ) passent par elle. La situation `target_wounded` (Tueur de colosses) rejoint `SITUATIONS`. Le profil d'une cible à la table (`targetProfileFor`) porte sa taille, ses PV et ses états.
- **B5** : `target_bears_effect` dans `ModifierCondition`, lu au jet avec les marques que le serveur établit (`marquesDe`, `marquesEtTransferts.ts`, seulement si une règle de l'assaillant en lit une : `lisLesMarques`) ; `bears_effect` (`who`, `key`, `from`) dans `zCondition`, lu dans `TriggerActorState.marks`, prérequis d'activation compris.
- **D7** : `token.unlimited` (jeton qui ne se décompte pas tant que l'effet dure ; forme stockée `tokenUnlimited`) ; effet `transfer_effect` (`when_bearer: any | down`) joué par `transfererEffet` : la même instance, son temps restant et sa concentration, passe au nouveau porteur ; `featureActivation` le vérifie avant toute écriture (`effect_not_movable`) puis déplace la ligne (directe pour le MJ, signée pour un joueur).
- **Données** (`playable-2024.json`) : Marque du chasseur (pose, 1d6 contre la proie seulement, « déplacer la marque » accordée par un jeton sans limite, seulement si la cible est tombée) et Arme spirituelle (attaque au lancer, puis « frapper » à chaque tour en action Bonus, dés figés au niveau de l'emplacement). Le nombre `spell_ability_mod` rejoint les nombres d'un personnage.
- Tests : `src/core/rules/ciblerMarquerRejouer.test.ts` (17, sur des règles du SRD).
- **Après fusion** : réingérer les sorts (`npx tsx scripts/ingest-srd.ts --only=Spells`) pour poser les activations des deux sorts.
- **Limites** : le solo ne lance pas encore un sort par son activation (V4-120) : il ne pose donc pas la Marque ; les dégâts de la marque sont lus pour une attaque d'arme à la table (pas pour un sort lancé par la fiche, ni pour l'attaque d'un PNJ) ; le d6 prend le type des dégâts de l'attaque (pas « force ») ; l'avantage aux tests pour trouver la proie et la durée selon l'emplacement restent des lacunes déclarées ; l'Arme spirituelle n'a pas de jeton sur le plan (portée mesurée depuis le lanceur) ; « a une tête » reste inconnu (aucune fiche ne le dit) ; `exclude_chosen` n'est pas une option de l'écran d'activation (les deux Façonneurs choisissent par la phrase ou par le camp)  ; le catalogue est à jour, `docs/couverture-srd.md` se régénère après la réingestion (critère encore ouvert).
