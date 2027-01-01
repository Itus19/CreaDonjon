# ☐ V5-64 — Dans la rue, la ville répond aussi · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Trouvé en jouant V5-38 (1er janvier 2027) : une partie commence dans les rues de sa ville, et là presque rien de ce que la ville offre ne répond. Le personnage demande un scribe dans une ville de 19 000 âmes, et le moteur dit qu'« il faudrait une ville ». Une fois le ticket fait, ce qui se demande dans une taverne se demande aussi dans la rue, sauf ce qui tient à un lieu précis.

**Pourquoi.** La vie d'un lieu (`scene.life`) demande un type de lieu (taverne, temple, marché). La page d'une ville n'en a pas : `lireLaVieDuLieu` rend `null`, et `villeDeLaScene` aussi. Près de quatre-vingt-dix endroits du code la lisent. Vaut avec ou sans classes.

**À faire.**
- Recenser ce qui se tait dans la rue (logement, travail, crédit, biens, savoir, pouvoir, coutumes, langues), et dire pour chacun s'il doit y répondre.
- Choisir entre deux voies, et l'écrire en ADR : la scène porte la ville dans la rue aussi, sans présence calculée ; ou chaque service la lit par `dansSaVille` (`src/server/services/sceneLife.ts`), comme l'entraînement.
- Rien ne change pour qui est dans un lieu, ni en route.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une partie qui commence dans la rue peut y demander un scribe, un logis, un travail et un prêt (test par service).
- [ ] Dans une taverne, mêmes réponses qu'avant ; au banc de partie, aucun nouvel écart entre deux passages de même graine.
- [ ] Le coût d'un tour dans la rue est mesuré et écrit dans `docs/QUOTAS.md`.

**Dépend de.** V5-38.
