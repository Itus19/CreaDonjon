# ☑ V3.2-156 — Un fichier par ticket, et l'index dit l'état et le modèle · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [16-outillage-claude](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Demande de l'auteur (6 décembre) : avoir dans le backlog la liste des tickets avec leur état et le modèle utilisé, puis un fichier par ticket avec l'explication complète, les objectifs et ce qui a été fait. Les tickets vivaient à plusieurs dans 16 fichiers de thème (jusqu'à 43 Ko) : lire un ticket faisait lire tous ses voisins.

**À faire.**
- Chaque fichier de thème devient un dossier : `00-contexte.md` (l'introduction, les décisions, les intertitres de lots, la table des tickets du thème) et un fichier `NNN-titre.md` par ticket, au texte inchangé.
- L'index `BACKLOG_V3.2.md` : une table par état (ouverts, terminés) avec l'état, le modèle Claude conseillé, l'IA du jeu, le titre et le lien vers le fichier du ticket.
- Un gabarit de ticket qui finit par « Ce qui a été fait ».
- `npm run ticket` et les renvois des specs et des ADR suivent le nouveau rangement.

**Critères d'acceptation**
- [x] Les 152 tickets ont chacun leur fichier, et l'index les liste tous avec leur état.
- [x] Aucun lien Markdown cassé dans `docs/` et `specs/`.
- [x] `npm run ticket -- V3.2-140` affiche toujours le ticket seul.

**Ce qui a été fait.** 6 décembre, PR #138. Découpage par script (le texte de chaque ticket est recopié tel quel ; seul son titre passe au niveau 1 et gagne un lien vers le contexte et l'index). Le modèle Claude vient du titre du ticket ; pour 33 tickets anciens qui ne l'écrivaient pas, il est déduit de leur texte pour 25 (marqué d'un astérisque) et laissé « — » pour 8. Les tickets déjà terminés gardent leurs notes de clôture telles qu'elles étaient ; les nouveaux suivent le gabarit `00-gabarit-ticket.md`.
