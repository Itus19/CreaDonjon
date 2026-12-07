# ☐ V3.2-196 — Le même moteur après le présent : pendant l'absence et à chaque année de jeu · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Option 2, choisie par l'auteur le 7 décembre. Après le présent, `guerresApres.ts` refait une petite simulation à part, et en cours de partie le monde ne vit plus à l'échelle des années.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Le pas annuel, sans convergence, depuis l'état gardé dans `generated_world`.
- Absence (ADR 0135) : remplace `guerresApres.ts` et la partie « villes » de `soloAnnees.ts` ; `apres.ts` reste.
- En partie : quand l'horloge de la scène franchit une année, un an passe pour le monde ; écriture en une fois (frise, monde généré, villes connues).
- Public quand le personnage peut l'avoir appris, MJ sinon.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §8.

- **L'instantané.** `zSimSnapshot` (Zod, champ `__v`) sérialise `WorldSimState` tel quel (§12.2), dans `generated_world`. Le mesurer sur Anteau et le noter dans `docs/QUOTAS.md` (cible : moins de 200 Ko ; les tableaux de nombres arrondis à trois chiffres utiles). Une partie créée avant ce ticket n'a pas d'instantané : on le reconstruit en rejouant l'histoire depuis la graine (principe 3), une fois, dans le navigateur.
- **Une seule fonction** : `avancerDUnAn(instantané, monde, année)` rend le nouvel instantané et les événements de l'année. C'est le même pas que l'histoire, convergence coupée. L'absence de dix ans l'appelle dix fois.
- **Quelle année ?** Quand l'horloge de la scène passe de l'année `Y` à `Y + 1`, on simule **l'année `Y`**, celle qui vient de finir. Pendant l'année en cours, le monde lointain n'a donc pas encore bougé ; seule la ville où est le personnage est à jour (V3.2-201).
- **Une seule fois** : l'instantané porte `derniereAnnee`. L'action serveur relit cette valeur dans la transaction et ne fait rien si l'année est déjà passée ; deux onglets ou un double envoi ne font pas passer deux ans.
- **Où il tourne** : un an tient en moins de 5 ms, donc dans la route du tour (ADR 0109 l'interdit seulement pour les longues simulations) ; une absence de plus de vingt ans se calcule dans le navigateur (V3.2-197), puis s'écrit en une fois.
- **L'écriture** : une transaction (instantané, entrées de frise, résumé des villes touchées, segments « Histoire » des pages **déjà nées** seulement). Dire le nombre de requêtes dans `docs/QUOTAS.md`.
- **Qui le sait.** Chaque événement d'après le présent reçoit sa visibilité par une fonction pure : public si le personnage peut l'avoir appris (il touche l'État où il se trouve, une ville qu'il connaît à moins de trois liens, ou il vaut 8 et plus en importance : une guerre, un avènement, une chute), réservé au MJ sinon. Un événement public passe au récit comme une nouvelle qui arrive, pas comme un fait su à l'instant.
- **Ce qui est remplacé** : `guerresApres.ts` et la partie « villes » de `soloAnnees.ts` sont supprimés, pas doublés ; `apres.ts` (règnes) reste et lit les États de l'instantané. Les tests de ces fichiers sont repris un à un sur le nouveau pas (on ne remplace pas un test par un plus faible).
- **Le wiki l'emporte** : si le MJ a modifié à la main une ville ou un État (population, maître), le pas part de la valeur du wiki, pas de celle de l'instantané.

*Tests.* Ceux du ticket, plus : `avancerDUnAn` appliqué à l'instantané du présent donne la même année que si l'histoire avait continué un an de plus sans convergence ; sérialiser puis relire l'instantané ne change pas le résultat de l'année suivante ; la visibilité d'une guerre lointaine et mineure est `gm`.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une absence de dix ans produit des catastrophes, des migrations et des guerres avec effets (test).
- [ ] Franchir une année de jeu fait passer un an au monde, une seule fois (test).
- [ ] Le pas d'un an tient en quelques millisecondes (mesure).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).
