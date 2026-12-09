# ☐ V4-78 — Les bêtes de la route suivent le biome et la réserve ; traquer le gros gibier · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Sur cent tirages en `tropical_rainforest`, aucune bête de la taïga (test).
- [ ] À gibier rare et prédateurs nombreux, les rencontres de bêtes sont plus fréquentes qu'à gibier abondant (test, à graine fixe).
- [ ] Une traque réussie ouvre un combat avec surprise contre la fiche du SRD et rend une carcasse (test).
- [ ] Les tests de V3.2-227 passent toujours, ou sont adaptés sans être affaiblis.

**Dépend de.** V4-75, V4-73.

**Ce qui a été fait** (à remplir à la clôture).
