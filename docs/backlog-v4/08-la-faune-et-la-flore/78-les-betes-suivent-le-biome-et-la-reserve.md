# ☑ V4-78 — Les bêtes de la route suivent le biome et la réserve ; traquer le gros gibier · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les rencontres de la route tirent dans huit listes par terrain, sans lien avec le gibier ni la saison (`src/core/voyage/rencontre.ts`). Chasser un cerf n'existe pas. Une fois le ticket fait, les bêtes rencontrées sont celles du biome, leur fréquence suit la réserve, et le personnage peut traquer un gros gibier.

**À faire.**
- La table `FAUNE` par terrain laisse la place à l'habitat par biome et relief de V4-73 ; les brigands ne changent pas.
- La fréquence des rencontres de bêtes suit le niveau de `predators` ; un gibier rare les rend plus hardies (spec §4.4). Le réglage `danger_routes` de la partie garde la main (ADR 0139).
- Des signes plutôt que des combats : une rencontre de bêtes peut n'être que des traces ou des hurlements la nuit, dits dans les faits du tour.
- **La traque** : « je traque un cerf », « je chasse le gros gibier ». Survie pour trouver la piste (DD d'après la réserve `big_game`), Discrétion pour approcher, puis l'attaque ouvre un combat contre la fiche du SRD, avec surprise si l'approche a réussi (ADR 0121). La bête fuit si elle le peut. Durée : quatre heures par tentative.
- La carcasse : kilos de viande et peau d'après V4-73, dans l'inventaire ; la viande fraîche se gâte en quelques jours (une règle simple, à écrire).
- Chaque bête tuée ajoute de la pression (V4-75).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur cent tirages en `tropical_rainforest`, aucune bête de la taïga (test).
- [x] À gibier rare et prédateurs nombreux, les rencontres de bêtes sont plus fréquentes qu'à gibier abondant (test, à graine fixe).
- [x] Une traque réussie ouvre un combat avec surprise contre la fiche du SRD et rend une carcasse (test).
- [x] Les tests de V3.2-227 passent toujours, ou sont adaptés sans être affaiblis.

**Dépend de.** V4-75, V4-73.

**Ce qui a été fait.**

27 décembre 2026. Aucune migration.

- **Les bêtes de la route** (`src/core/nature/pays.ts`, `betes.ts`) : la table par terrain a disparu. La contrée est celle de la ville la plus proche sur le tronçon, avec son biome, son relief et sa saison ; seules ses bêtes, dangereuses et à la mesure du personnage, peuvent surgir. Leurs points d'expérience, recopiés du SRD, sont dans `data/nature/faune.json`. Les brigands ne changent pas.
- **La fréquence** : le nombre de prédateurs de la réserve, multiplié par 1,5 quand le gibier est rare et par 0,75 quand il est abondant. Le réglage `danger_routes` s'applique d'abord.
- **Des signes** : des traces sur le chemin, un cri la nuit au campement, de la bête d'ici qui les laisse. Ils ne remplacent aucun combat et n'arrêtent pas la route.
- **La traque** (`src/core/nature/traque.ts`, `src/server/services/traque.ts`) : quatre heures, Survie pour la piste, Discrétion contre la Perception passive de la fiche, puis un combat contre la fiche du SRD (ou de son modèle), avec surprise si l'approche a réussi. Manquée, une proie détale ; un prédateur, ou un gibier qui charge (sanglier, élan…), fait face. En combat, une proie fuit à son tour. Une bête absente du pays et une piste manquée donnent la même réponse.
- **La carcasse** : elle reste sur place trois jours. « Je dépèce… » prend une heure, donne jusqu'à 50 kg de viande selon la place du sac, et la peau, qui se vend au comptoir.
- **La fraîcheur** : la viande et le poisson, ceux de V4-76 compris, se jettent au-delà de trois jours. Le sac le dit.
- **La pression** : toute bête de la contrée tuée au combat pèse sur la réserve, sur la route comme à la traque.

Choix pris en route : la peau vaut la moitié du prix des fourrures en gros, à son poids ; une bête trop forte pour le budget « élevé » du personnage ne se piste pas. Annuler un tour rend le sac et la scène, pas ce que les pages ont appris (comme en V4-76).
