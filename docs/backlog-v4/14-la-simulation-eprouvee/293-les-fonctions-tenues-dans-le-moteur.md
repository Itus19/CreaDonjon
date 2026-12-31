# ☑ V4-293 — Les fonctions tenues : un seul registre pour le personnage et les PNJ · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La symétrie voulue par l'auteur (30 décembre) tient à une chose : qu'une fonction (propriétaire, patron, employeur, chef de compagnie, maître d'un corps, élu, seigneur) soit **une seule donnée et un seul calcul**, que la personne qui la tient soit le personnage ou un PNJ. Une fois le ticket fait, le noyau sait qui tient quoi, et fait tourner chaque fonction à la saison.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Rien dans le noyau ne dit qu'une personne tient un bien ou une charge. Les huit faits fermés du personnage (V4-220) sont le canal par lequel ses gestes pèsent ; le rattrapage par saison d'une ville existe ; les souverains et les chefs de l'histoire (`sim/chefs.ts`, `sim/trones.ts`) sont des noms, pas des fonctions qu'on peut reprendre.

**Travail.**
- `src/core/fonctions/` (noyau pur, tests d'abord) : la liste fermée des fonctions rendue par V4-292, chacune avec ses leviers, ses recettes, ses coûts et ses risques.
- Un pas par saison, à graine fixe, identique pour le personnage et un PNJ ; rattrapé à l'arrivée quand le personnage était loin.
- Les faits fermés nouveaux (acquérir, céder, perdre une fonction ; une décision de gestion) ajoutés à V4-220 ; rien ne passe par l'IA.
- Où cela se range : dans des blocs existants si la conception le permet. **Un changement de schéma non prévu arrête le ticket et se demande.**
- Le MJ humain peut donner ou retirer une fonction à la main.

**Critères d'acceptation.**
- [x] Un test fait tenir la même fonction par le personnage puis par un PNJ, avec la même graine : mêmes comptes.
- [x] Une saison de vingt fonctions tenues coûte moins d'une milliseconde (mesuré).
- [x] Aucune valeur dérivée n'est stockée (règle 16).

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.2, §12.13 (les neuf fonctions, `compteDeSaison`, les quatre faits nouveaux). ADR 0213.

**Dépend de.** V4-292 (conception), V4-281, V4-288.

**Ce qui a été fait** (31 décembre).
- `src/core/fonctions/` : `fonction.ts` (les neuf fonctions, ce qu'on y tient, leurs leviers à crans, la forme gardée), `ville.ts` (la ville telle qu'une fonction la lit, et ce que sa loi exige), `comptes.ts` (`compteDeSaison`), `registre.ts` (ce qu'un PNJ tient, qui se déduit ; ce que le personnage tient, et le rattrapage des saisons ; les faits).
- En jeu, ce que le personnage tient vit dans la scène (`fonctions`, champ facultatif) : **aucun changement de schéma**, et « Annuler ce tour » le défait. Les saisons se comptent à minuit, quand il est dans la ville de la fonction ; ailleurs, elles attendent son retour.
- Quatre faits de plus dans `sim/faits.ts`, avec leurs seuils ; ils s'écrivent au journal et à la frise, et ne changent rien d'autre à l'histoire.
- Le MJ humain donne une fonction, en retire une ou compte les saisons (`/api/campaigns/[campaignId]/fonctions`), sans que la loi du lieu l'arrête.
- Mesuré : une saison de vingt fonctions prend 0,07 à 0,12 ms.

**Choix maison.** La saison entamée ne compte pas ; dix ans d'absence comptés au plus ; ce que la bourse ne couvre pas reste dû et se paie d'abord ensuite ; les cotisations d'un corps vont à son coffre ; le trésor d'un État n'est jamais à qui règne ; les crans des leviers, les risques et leurs parts (`LEVIERS`, `RISQUES`) ; l'impôt prend un dixième de ce que rapporte une fonction, sur la seule assiette du régime fiscal ; un présent aux siens vaut dix jours de vie pauvre.

**Limites, portées par les tickets suivants.** Le MJ n'a pas encore d'écran pour donner ou retirer (V4-299). Le personnage n'acquiert encore rien de lui-même (V4-294 à V4-296, V4-298), et ses maisons d'avant (V4-351) entrent au registre avec V4-294. Le talent est moyen pour tout le monde (V4-296), et sans personne seul le déclin d'un bien est joué (V4-297). Les saisons passées au loin se comptent avec la ville telle qu'on la retrouve.
