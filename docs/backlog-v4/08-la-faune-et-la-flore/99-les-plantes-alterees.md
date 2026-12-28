# ☑ V4-99 — Les plantes altérées par la magie · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur veut une variante magique possible pour chaque plante du catalogue, plutôt que quelques plantes magiques posées à la main (9 décembre 2026). Une fois le ticket fait, cueillir dans une terre marquée peut rendre un pied altéré, dont la propriété est la même dans tout ce monde, et différente dans un autre.

**À faire.**
- D'après `specs/faune-et-flore.md` §3.8 : à la cueillette (V4-76), une chance d'après l'empreinte (V4-98) que le pied soit altéré ; au plus une trouvaille sur dix sous une forte empreinte.
- `proprieteAlteree(graine du monde, espèce, teinte)`, pur, à graine fixe : le plus souvent l'usage de base en mieux ; rarement une propriété de la table fermée de `docs/nature/flore.md` (« Les propriétés altérées »), pondérée par la teinte ; sous `death` ou `shadow`, parfois une plante gâtée.
- **Les règles** : chaque amélioration et chaque propriété tirée pointe une règle du vocabulaire d'effets commun (V4-61) ; aucun chiffre dans `data/nature/`. **Esquisses à l'auteur** pour la fiche de ces effets, un exemple simple et un complexe, avant de coder (consigne du 9 décembre).
- Un pied altéré a sa propre pression : il met des années à revenir (V4-75).
- Reconnaître : Arcanes (Intelligence) ; sans réussite, la plante passe pour l'espèce ordinaire avec un signe en plus. La vraie nature ne part pas au navigateur tant qu'elle n'est pas sue (règle 5).
- Le wiki de la partie garde la propriété une fois apprise ; le nom du monde de la variante suit la spec §3.7.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Dans un monde, la même espèce altérée a toujours la même propriété ; dans un monde d'une autre graine, la répartition diffère (test).
- [x] Sur mille cueillettes sous forte empreinte, au plus une sur dix est altérée ; aucune sous empreinte nulle (test).
- [x] Une teinte `fire` tire plus souvent une propriété de feu que les autres teintes (test).
- [x] Après une trouvaille, la suivante au même endroit attend des années de jeu (test).
- [x] Une plante altérée non reconnue ne montre ni son nom ni sa propriété, y compris dans le JSON envoyé au navigateur (test).

**Dépend de.** V4-76, V4-77, V4-98 ; V4-61 pour les règles des propriétés.

**Ce qui a été fait** (27 décembre 2026, sans migration).
- **Le tirage** : `src/core/nature/alterations.ts`. `proprieteAlteree(monde, espèce)` ne prend pas la teinte, contrairement au ticket : sinon la même espèce changerait de propriété d'une terre à l'autre, et le premier critère tomberait. La teinte pèse sur ce qui pousse dans la contrée (`affinite`), donc une terre de feu donne bien plus de propriétés de feu.
- **Les règles** : `reglesDesPlantes.ts`, dans le vocabulaire commun (V4-61) ou par un poison du SRD ; `data/nature/alterations.json` ne garde que noms, teintes et signes. Le tableau est dans la spec, §3.8.
- **En jeu, en solo** : trouver, reconnaître, manger, appliquer, étudier, montrer, préparer un ouvrage, vendre (`piedsAlteres.ts`). La scène garde la contrée et le jour d'un pied pris, sans dire lequel.
- **Esquisse A** retenue par le fil : une ligne au sac, un encart sur la page de l'espèce.
- **Réparé au passage** : la fin du §3.8, les §3.9 et §4 et le début du §5 de la spec, effacés par erreur avec V4-77.

**Ce qui n'est pas joué.** Le fourrage altéré se vend seulement : aucune règle ne suit la fatigue d'une monture. La Givrelle ne garde pas la viande fraîche. La Sangreline aide son porteur ; la poser sur quelqu'un d'autre attend un geste de premiers secours en solo.
