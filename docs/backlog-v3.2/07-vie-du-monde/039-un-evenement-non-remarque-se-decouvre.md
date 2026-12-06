# ☑ V3.2-39 — Un événement non remarqué se découvre plus tard · `S` · sans modèle IA — **fait le 5 décembre**

Thème : [07-vie-du-monde](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Modèle conseillé : Opus.**

- Un événement qui vise le personnage passe par un jet du moteur (décision 12), par exemple l'Escamotage du voleur contre la Perception passive (§7.5).
- Pas remarqué : l'effet s'applique, rien n'est dit ; une découverte différée annonce le manque à la prochaine utilisation de l'objet ou quelques heures après.
- Le voleur existe et a une routine : on peut le retrouver.

**Critères d'acceptation**
- [x] Un vol raté en Perception ne laisse aucune trace dans le fil avant la découverte. (`sceneLife.test.ts`)
- [x] La découverte arrive comme fait établi, et une seule fois. (`sceneLife.test.ts`)

**Réalisé** : `src/core/worldgen/pickpocket.ts` tire, pour chaque heure passée dans la foule (marché, taverne, auberge, de 7 h à 23 h), une tentative à graine fixe (lieu, heure) dont la chance suit le facteur de régime du vol à la tire du catalogue. Le voleur est l'une des personnes calculées que le personnage a près de lui : il a une graine, donc une routine, et revient dans ce lieu à ses heures. Le moteur lance son Escamotage (d20 + 2 à 6) contre la Perception passive de la fiche (égalité : remarqué). Remarqué : rien n'est pris, une phrase dans les faits du tour. Pas remarqué : 20 à 50 % de chaque pièce courante quittent la bourse (une révision du bloc `inventory`, par `changeCurrency`), rien n'est dit, et la scène garde une découverte différée (`deferredDiscoveries`, qui survit au changement de lieu). Elle se dit comme fait établi, sans nommer le voleur, au premier échange du personnage ou 2 à 5 heures après, puis disparaît. Branché dans la boucle du tour juste après l'horloge (`src/server/services/pickpocket.ts`) : aucune requête tant qu'aucun vol n'est tenté ; pas de vol pendant un sommeil, mais le manque se découvre au réveil. « Annuler ce tour » remet l'inventaire et la scène.

**Écarts** : seules les pièces se volent, pas les objets du sac ; la fiche montre la bourse allégée dès le vol (le fil, lui, ne dit rien) ; aucun outil d'enquête dédié : retrouver le voleur passe par la narration et les jets habituels.
