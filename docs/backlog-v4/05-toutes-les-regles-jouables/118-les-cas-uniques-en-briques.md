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
- [ ] Les 13 briques H existent comme données Zod, chacune avec ses tests dans `src/core`, et les 9 règles du SRD du §7 sont jouées par le moteur.
- [ ] Une fiche maison de test reprend au moins H4 et H9 avec d'autres valeurs (une autre réserve, un autre malus) et le moteur la joue.
- [ ] Aucun type d'effet de plus que H3 et H11 : total au plus 27 (`specs/editeur-de-fiche.md` §2.4).
- [ ] Aucun nom ni texte de règle personnelle dans un fichier suivi par Git.
- [ ] `docs/briques-de-regles.md` §7 : chaque brique livrée est marquée « existe » ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61 (types communs). H9 après V4-105 (états) ; H12 après V4-112 (mettre fin à un effet) ; H13 après V4-114 (table tirée). Les autres peuvent se faire dès V4-61, une à une, en parallèle des tickets V4-104 à V4-117.

**Ce qui a été fait** (à remplir à la clôture).
