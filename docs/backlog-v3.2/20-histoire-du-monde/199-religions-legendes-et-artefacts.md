# ☑ V3.2-199 — Couche 4 : religions qui se répandent, légendes, artefacts · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Plus tard, après 186 à 196. Les religions de la carte ne bougent pas dans l'histoire, et aucun fait marquant ne devient légende.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Les religions d'Azgaar se répandent avec les peuples et les conquêtes, se divisent (schismes).
- Les faits les plus importants deviennent des légendes ; certains objets, des artefacts (entités nées à la découverte).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §5.8. À ne commencer qu'après V3.2-192 : la couche doit, elle aussi, finir sur le présent de la carte.

- **Import** : les religions de la carte (`pack.religions` : nom, genre, peuple d'origine, centre) et celle de chaque ville, facultatives.
- **État** : par ville, des parts de religions (comme les parts de peuples, V3.2-189) ; par État, une religion d'État (celle de sa capitale).
- **La diffusion** : les migrants emportent leur religion (même formule que les peuples) ; une ville conquise glisse de 1 % par an vers la religion de son nouveau maître, 3 % si celui-ci est instable et réprime ; une religion « organisée » de la carte gagne aussi le long des routes (0,5 % par an vers les villes reliées où elle est minoritaire).
- **Le schisme** : une religion présente dans deux États en guerre depuis plus de cinq ans, ou tenue par un État qui s'effondre, peut se diviser ; la branche nouvelle prend les villes d'un des camps. Nom tiré du lieu (« rite de … »). Les religions de la carte au présent sont tenues comme les États (V3.2-192) : une religion de la carte peut naître d'un schisme, une religion hors carte s'éteint ou se fond avant le présent.
- **Les légendes** : une fonction pure, après la simulation (pas une couche du pas) : les faits de plus de deux siècles et d'importance 8 ou plus deviennent des légendes. Une légende garde l'identifiant du fait réel et une **déformation structurée** (chiffres grossis, vainqueur magnifié, cause attribuée à un dieu), jamais de prose : c'est le récit qui la raconte, et le MJ voit le fait derrière.
- **Les artefacts** : nés d'un fait (l'épée d'une bataille décisive, la relique d'une sainte d'épidémie, la couronne d'un royaume disparu), avec leur dernier lieu connu (une ruine, un trésor d'État). Ce sont des entités qui naissent à la découverte, comme les ruines (V3.2-194) ; leurs chiffres de jeu viennent des règles, jamais de l'IA (cap du solo).

*Tests.* Ceux du ticket, plus : les parts de religions d'une ville somment à 1 ; au présent, la religion première de chaque ville est celle de la carte ; une légende sans fait réel n'existe pas.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [x] Une religion s'étend avec une conquête et peut connaître un schisme (test) : `sim/religions.test.ts`.
- [x] Une légende cite des faits réels du journal (test) : `legendes.test.ts`.

**Dépend de.** V3.2-191.

**Ce qui a été fait.**
- *Première partie (religions, 7 décembre)* : import des religions d'Azgaar (`world.religions`, `religionId` des villes et des emplacements libres, d'après la cellule) ; couche `religions` (`sim/religions.ts`) entre les guerres et la convergence : parts par ville, religion d'État (celle de la capitale), migrants qui emportent leur religion (`melangerReligions`, `accueillirReligion`, `coloniserReligion`, appelées là où les peuples se mêlent), glissement vers la religion du maître (1 %, 3 % sous une stabilité de 0,3), prosélytisme des religions organisées (0,5 %), schismes (guerre de plus de cinq ans entre deux États de même foi : 1 % par an ; effondrement : 30 %), « Rite de » + capitale ; convergence : la religion de la carte repasse devant, les branches se fondent dans leur mère au dernier pas. Événements `state_religion` et `schism` dans la frise. Instantané : `religions`.
- Mesures sur Anteau : au présent, aucune ville de la carte n'a une autre religion première que la sienne ; 0 à 1 schisme ; à mi-parcours, deux religions organisées tiennent la plupart des villes (le prosélytisme fait boule de neige, à revoir par Fable si l'auteur veut plus de diversité dans le passé).
- Écarts : glissement et prosélytisme tous les cinq ans, cinq années d'un coup (comme l'assimilation des peuples), pour tenir la couche sous 110 ms à 2 000 ans ; les entrées de frise des religions prennent le genre « Autre » (`custom`) : un genre propre demanderait une esquisse ; une religion de la carte ne naît pas d'un schisme (elles existent toutes dès le départ).
- *Deuxième partie (légendes, 7 décembre)* : `src/core/worldgen/history/legendes.ts` (`legendesOf`, graine `history:legendes` par fait), après la simulation ; `Chronicle.legends` ; tuples `zResumeLegende` dans le résumé (`legends`, relus par `legendeDuResume`). Une légende garde l'identifiant du fait et une déformation structurée : chiffres grossis (×1,5 à ×6, plus le fait est vieux), vainqueur magnifié ou inversé (guerres), religion qui en est la cause (une fois sur deux, celle de la ville ou de l'État du fait au présent), figure au centre (V3.2-200), années décalées (au plus un dixième de l'âge). Anteau : 5 légendes à 300 ans, 15 à 1 000 ans, 33 à 2 000 ans ; ≈ 3 ko dans le résumé.
- Écart : seules les épidémies (qui comptent leurs morts) passent le seuil d'importance 8 sur Anteau ; aucun genre ne prend plus de 40 % des 60 places, et les faits d'importance 6 et plus des autres genres complètent (à 2 000 ans, 24 épidémies et 9 soulèvements). Le récit ne raconte pas encore les légendes : c'est le travail de la narration, qui lira le résumé.
- *Troisième partie (artefacts, 8 décembre)* : `src/core/worldgen/history/artefacts.ts` (`artefactsOf`, `artefactsANaitre`, `infoboxDArtefact`, `histoireDArtefact`) : l'épée du général d'une victoire nette, la relique du héros d'un fléau (leur dernier lieu : la ville de la figure), la couronne d'un royaume disparu (sa dernière capitale, souvent une ruine), douze au plus de chaque genre ; tuples `zResumeArtefact` dans le résumé (`artefacts`). `creerLesPagesDesVilles` les fait naître avec leur lieu (quatre au plus par arrivée) : page d'objet masquée, infobox et « Histoire » au MJ, `located_in` vers leur lieu, `owns` depuis leur figure ; `generated_world.artefactPages`. Anteau : 36 artefacts, ≈ 3 ko. Test d'intégration `figuresWikiRls` étendu.
- Écart : un artefact n'a encore aucun bloc mécanique ; ses chiffres viendront d'une fiche d'objet des règles (SRD ou maison), à choisir par l'auteur, jamais de l'IA.
