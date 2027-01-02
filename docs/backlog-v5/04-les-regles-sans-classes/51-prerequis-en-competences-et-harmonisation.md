# ☑ V5-51 — Les prérequis d'un objet passent aux compétences · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Dans les règles sans classes, « Force 15 » et « réservé aux magiciens » n'ont plus de sens. Une fois le ticket fait, les prérequis se lisent sur les compétences du personnage.

**À faire.**
- Le bonus de facture demande le groupe d'armes à 3, 6 ou 9 ; arme lourde : Puissance 6 ; armures : Port d'armure 2, 5, 8 ; activer une propriété à charges : Arcanes ou l'élément à la moitié du poids, sinon un jet.
- L'harmonisation dès 6 points, réglée au début de partie (réglage `harmonisation`, inscrit au registre de V4-417, ou à `REGLAGES_DU_MONDE` si le registre n'existe pas encore) : le nombre d'objets liés (`none` illimité, `fixed` de 1 à 6, `grows` : trois, quatre à Volonté 8, cinq à Volonté 14) et le temps pour se lier (`instant`, `short_rest`, `long_rest`). Défauts : `fixed` 3 et repos court sous D&D 2024, `grows` et repos court sous les règles sans classes. La partie du réglage qui ne dépend pas de la Volonté (`none`, `fixed`, le temps) vaut aussi sous D&D 2024 et peut se coder sans attendre les règles sans classes. Le défaut « vouée » lit la Ferveur.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sans le niveau demandé, le bonus de facture ne joue pas et la fiche dit pourquoi (test).
- [x] À `grows`, le quatrième objet harmonisé est refusé à Volonté 7, accepté à Volonté 8 (test).
- [x] À `none`, aucun lien n'est demandé ; à `fixed` 2, le troisième est refusé (test).
- [x] À `long_rest`, un repos court ne lie pas l'objet (test).
- [x] Baisser la limite en cours de partie demande quels liens garder, sans rien perdre d'autre (test).

**Dépend de.** V4-401 ; V5-21 (backlog V5, thème 4, les règles sans classes).

**Ce qui a été fait** (31 décembre 2026, sans migration).
- Noyau : `src/core/rules/prerequisPratiques.ts` et `harmonisation.ts`, tests d'abord ; règles détaillées dans `specs/butin-procedural.md` §6 et §13.
- Serveur : `setItemEquipped` lit la limite et le temps du lien dans le réglage ; `liensDesObjets.ts` noue les liens au repos (aucune lecture sans lien en attente) ; `objetsQuiLancent.ts` et `castSpell` lancent le jet d'activation.
- Écran : la pastille « Non lié / Au prochain repos / Lié » et le compte des liens (`LiensDuSac.tsx`), aussi dans le sac du solo où l'on ne pouvait pas se lier ; le réglage (`ReglageHarmonisation.tsx`) au départ d'une partie, dans le volet « Réglages » et dans « Règles actives ».
- Choix maison, à reprendre au besoin : une arme lourde à distance demande Réflexes 6 ; une facture fine allège l'armure d'un palier ; une activation ratée dépense l'usage ; « Selon la Volonté » est toujours proposé et vaut le nombre fixe dans des règles à classes.

**Limites.** Le défaut « vouée » attend la compétence Ferveur et une brique que le fonds n'a pas. ~~En solo, un sort d'objet raté revient comme un refus : l'action du tour n'est pas dépensée.~~ Comblé le 2 janvier 2027 : l'action est perdue avec l'usage. Sans limite, un objet maudit réveillé par le port peut encore s'ôter, sa malédiction reste. Pas encore joué dans une vraie partie.
