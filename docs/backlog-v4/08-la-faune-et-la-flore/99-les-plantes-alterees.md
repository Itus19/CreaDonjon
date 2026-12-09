# ☐ V4-99 — Les plantes altérées par la magie · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Dans un monde, la même espèce altérée a toujours la même propriété ; dans un monde d'une autre graine, la répartition diffère (test).
- [ ] Sur mille cueillettes sous forte empreinte, au plus une sur dix est altérée ; aucune sous empreinte nulle (test).
- [ ] Une teinte `fire` tire plus souvent une propriété de feu que les autres teintes (test).
- [ ] Après une trouvaille, la suivante au même endroit attend des années de jeu (test).
- [ ] Une plante altérée non reconnue ne montre ni son nom ni sa propriété, y compris dans le JSON envoyé au navigateur (test).

**Dépend de.** V4-76, V4-77, V4-98 ; V4-61 pour les règles des propriétés.

**Ce qui a été fait** (à remplir à la clôture).
