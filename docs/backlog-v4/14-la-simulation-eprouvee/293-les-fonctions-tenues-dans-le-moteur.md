# ☐ V4-293 — Les fonctions tenues : un seul registre pour le personnage et les PNJ · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Un test fait tenir la même fonction par le personnage puis par un PNJ, avec la même graine : mêmes comptes.
- [ ] Une saison de vingt fonctions tenues coûte moins d'une milliseconde (mesuré).
- [ ] Aucune valeur dérivée n'est stockée (règle 16).

**Conception** (V4-292, Fable, 30 décembre). `specs/societes.md` §12.2, §12.13 (les neuf fonctions, `compteDeSaison`, les quatre faits nouveaux). ADR 0213.

**Dépend de.** V4-292 (conception), V4-281, V4-288.
