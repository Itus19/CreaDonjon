# ☑ V3.2-31 — La présence calculée dans le solo · `M` · sans modèle IA — **fait le 26 novembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Le service de scène calcule les présents d'un lieu à l'heure courante (V3.2-30 + `position()`) au lieu de la liste posée à la main ; chacun dans sa pièce (V3.2-28 : le personnel au comptoir, les logés dans leur chambre la nuit).
- À chaque tour qui fait passer du temps : différence avant / après ; arrivées et départs envoyés à l'IA comme **faits établis** (§9).
- Le panneau de scène garde la main : ajouter quelqu'un à la main reste possible (une entrée d'agenda « ici jusqu'à… »).
- Lieux faits main sans bloc ville : population et richesse déduites de l'infobox (décision 2).

**Critères d'acceptation**
- [ ] Rejoué : dormir dix heures à l'auberge, le hall du matin n'a pas les mêmes gens que celui du soir. (Vérifié par les tests du noyau ; à rejouer dans l'app.)
- [x] Une ligne de tour dit « le sergent sort », et la narration le raconte sans l'inventer : les allées et venues partent dans les « faits établis de ce tour ».
- [x] Coût mesuré : aucune requête de plus par tour. Trois lectures en parallèle au changement de lieu ; une écriture de plus seulement quand une narration a reçu des allées et venues sans faire passer de temps ; une lecture de plus, rare, quand une entité du wiki partie n'est plus parmi les présents.

**Réalisé** : `src/core/worldgen/placePresence.ts` (type du lieu lu dans l'infobox ou le nom, ville déduite des infobox du lieu et de ses parents, pièce et libellé d'une personne calculée), `src/core/rules/sceneLife.ts` (la vie du lieu rangée dans la scène, recalculée par `advanceSceneTime`, nouvelles de ce que le personnage voit changer dans sa pièce), `src/server/services/sceneLife.ts` (lecture au changement de lieu). Les personnes calculées entrent comme esquisses `calc-<graine>` au libellé sans nom (« aubergiste, d'âge mûr »), les PNJ `works_at` comme présents ; le moteur ne fait sortir que ceux qu'il a fait entrer. Une scène posée avant ce ticket se peuple au prochain enregistrement du panneau de scène ou au prochain déplacement.

**Écarts** : l'ajout à la main reste celui du panneau (l'entrée d'agenda « ici jusqu'à… » vient avec V3.2-32) ; les jours de semaine ne sont pas encore passés à `position()` (tous les jours sont ouvrés) ; le nom au premier contact est V3.2-45.
