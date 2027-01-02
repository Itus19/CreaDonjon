# ☑ V5-65 — Dans la rue, la ville répond aussi · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Trouvé en jouant V5-38 (1er janvier 2027) : une partie commence dans les rues de sa ville, et là presque rien de ce que la ville offre ne répond. Le personnage demande un scribe dans une ville de 19 000 âmes, et le moteur dit qu'« il faudrait une ville ». Une fois le ticket fait, ce qui se demande dans une taverne se demande aussi dans la rue, sauf ce qui tient à un lieu précis.

**Pourquoi.** La vie d'un lieu (`scene.life`) demande un type de lieu (taverne, temple, marché). La page d'une ville n'en a pas : `lireLaVieDuLieu` rend `null`, et `villeDeLaScene` aussi. Près de quatre-vingt-dix endroits du code la lisent. Vaut avec ou sans classes.

**À faire.**
- Recenser ce qui se tait dans la rue (logement, travail, crédit, biens, savoir, pouvoir, coutumes, langues), et dire pour chacun s'il doit y répondre.
- Choisir entre deux voies, et l'écrire en ADR : la scène porte la ville dans la rue aussi, sans présence calculée ; ou chaque service la lit par `dansSaVille` (`src/server/services/sceneLife.ts`), comme l'entraînement.
- Rien ne change pour qui est dans un lieu, ni en route.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une partie qui commence dans la rue peut y demander un scribe, un logis, un travail et un prêt (test par service).
- [x] Dans une taverne, mêmes réponses qu'avant ; au banc de partie, aucun nouvel écart entre deux passages de même graine.
- [x] Le coût d'un tour dans la rue est mesuré et écrit dans `docs/QUOTAS.md`.

**Dépend de.** V5-38.

**Ce qui a été fait** (1er janvier 2027, [ADR 0231](../../adr/0231-la-rue-est-un-lieu-de-la-ville.md), sans migration)
- **Une seule cause** : tous ces services lisent la ville dans la scène, qui ne la portait pas dans la rue. La rue devient un type de lieu (`street`) ; aucun service n'a changé.
- **Répondent maintenant dans la rue** : le travail, le prêt, le logis, les gens qu'on emploie, le scribe et les leçons, les coutumes et la foi, les rumeurs, les délais des nouvelles, la justice, la réputation qui précède. On y voit les événements qui s'y passent, et le temps passé en ville s'y compte.
- **Restent attachés à un lieu** : l'étal et le comptoir (marché, atelier), la veillée et les récits (auberge, taverne), la conversation surprise aux tables voisines.
- **Joué en base locale** dans une ville aux réglages vivants : un marchand dit son taux, les métiers se présentent, une chambre se loue, la tenue des gens et l'ordre de mobilisation se remarquent. Puis huit jours et 121 tours, deux fois la même graine : mêmes faits montrés.
- **Coût mesuré** : une à cinq requêtes de plus par tour dans la rue, et 400 ko lus au lieu de 170, comme dans une taverne.
- Une ville sans plan dessiné avait pour décor une pièce fermée ; c'est maintenant une place.
- **Ensuite** : une partie déjà dans la rue y retrouve sa ville à son premier tour, sans changer de lieu ; et une ville sans plan dessiné garde son panneau d'annonces.

**Limites**
- Personne n'est tiré dans la rue : on n'y croise que qui la scène y met.
- ~~Un quartier qui a sa propre page, sans type, reste muet.~~ Comblé le 2 janvier 2027 : une page dont le type ou le nom commence par quartier, faubourg, rue, quai ou place répond comme la rue de sa ville.
