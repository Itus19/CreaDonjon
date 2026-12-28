# ☑ V4-76 — Cueillir, chasser et pêcher puisent dans la réserve, et ce qu'on trouve a un nom · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** « Je cherche de quoi manger » rend aujourd'hui des kilos de « nourriture » anonyme, en voyage seulement (`src/core/voyage/cueillette.ts`, V3.2-233). Une fois le ticket fait, la personne qui joue cueille des baies, cherche des champignons ou des herbes, pose des collets, pêche ou ramasse du bois ; ce qu'elle trouve dépend du lieu et de la saison, porte un nom, et le lieu s'épuise si elle insiste.

**À faire.**
- Le lexique lit la famille visée dans la phrase (`cueilletteEcrite` s'étend) ; « je cherche de quoi manger » prend la meilleure famille comestible du lieu. Le geste marche aussi hors voyage, dès que la scène est dehors, hors d'une ville.
- Le DD reste celui du terrain du SRD, modulé par le niveau de la réserve (spec §4.4) ; le rendement aussi. L'eau garde sa règle actuelle.
- Réserve à « rien » : pas de jet caché différent, la réponse est la même qu'un échec, « tu n'as rien trouvé » (spec §2.6).
- L'espèce trouvée : tirage à graine fixe (partie, contrée, jour, famille) parmi les entrées du biome, du relief et de la période, pondéré par la rareté. Les dés du jet viennent du serveur (règle 8).
- Le butin entre dans l'inventaire sous son nom s'il est reconnu, sinon sous ses signes (V4-77 fait la reconnaissance ; d'ici là, tout ce qui est `common` est reconnu).
- **Le nom du monde** (spec §3.7) : `nomDuMonde(graine du monde, espèce, langue du lieu)`, pur, à graine fixe, jamais stocké ; les vrais noms tant que V4-37 n'existe pas ; un réglage de partie « vrais noms / noms du monde », modifiable en cours de partie ; la page du wiki porte la ligne « Dans notre monde : … ».
- Chaque réussite ajoute de la pression à la contrée (V4-75).
- La page du wiki de la partie naît à la première découverte d'une espèce (le moteur l'écrit, jamais l'IA) ; la page du lieu liste ce qu'on y a trouvé.
- Les faits du tour disent ce qui a été trouvé, en mots (« une poignée de myrtilles, deux cèpes »).

- Une réserve non vide peut n'avoir aucune espèce au catalogue pour sa période (les champignons de la forêt tropicale humide n'en ont aucune) : compléter la liste, ou répondre « tu n'as rien trouvé ».

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] « Je cueille des baies » en taïga l'été rend des baies de la taïga ; l'hiver, rien (test).
- [x] Au même endroit le même jour, deux recherches de la même famille trouvent les mêmes espèces ; la seconde rapporte moins (test).
- [x] Deux mondes de graines différentes donnent deux noms à la même espèce ; le même monde, toujours le même ; la page garde le rappel de la plante réelle (test).
- [x] Une réserve vide et un jet raté donnent la même phrase (test).
- [x] Les tests de V3.2-233 passent toujours, ou sont adaptés sans être affaiblis.
- [x] À l'écran : une page de plante apparaît dans le wiki de la partie après la première cueillette.

**Dépend de.** V4-75. V4-37 pour les noms du monde (sans lui : vrais noms).

**Ce qui a été fait.**

27 décembre 2026. Aucune migration.

- **Le noyau**, tests d'abord : `src/core/nature/lexique.ts` lit ce que la phrase cherche ; `recolte.ts` donne le DD (celui du terrain, deux de moins ou de plus par cran de réserve), les espèces du jour (graine de la partie, contrée, jour, famille), les portions et la phrase du tour ; `nomDuMonde.ts` nomme une espèce dans une langue donnée.
- **Le tour solo** (`src/server/services/recolte.ts`) : la récolte marche en route et hors voyage, dès qu'on est dehors et hors d'une ville. En pleine ville, un geste net répond qu'il faut sortir et ne prend pas de temps ; en mer, rien. Un jet raté et un lieu vide donnent la même phrase. L'eau garde sa règle.
- **Le sac** : chaque trouvaille entre sous son nom, avec un champ `wild`. Une espèce inconnue n'entre que sous ses signes, sa clé rangée dans `inventory_item_secrets` ; elle ne passe pas par l'identification d'un objet, sans quoi un repos court la révélerait. On mange sur place ce qui manque à la journée, et le soir, à défaut de ration, les portions connues.
- **Le wiki** (esquisse A) : la première cueillette d'une espèce reconnue fait naître sa page, avec un bloc « Espèce » ; la page du lieu gagne un bloc « Trouvailles » (`components/blocks/NatureViews.tsx`). Ces blocs ne sortent pas sur un lien de partage, et une ligne dont la page est cachée à la personne qui lit disparaît entière.
- **Le catalogue** gagne trois champignons tropicaux et l'omble chevalier : une réserve non vide a toujours une espèce, au moins à une période de l'année (test).

Attendent d'autres tickets : les noms du monde et leur réglage à l'écran (V4-37 : la fonction et le réglage `solo_nature_names` existent, il reste à donner une langue) ; reconnaître une plante, et la page d'une espèce d'abord inconnue (V4-77). Annuler un tour rend le sac et la réserve, pas ce que les pages ont appris (comme les cours connus, ADR 0186).
