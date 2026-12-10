# ☐ V4-132 — Lancer ou poser un objet d'équipement : flasque d'acide, feu grégeois, eau bénite, chausse-trappes · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-59 (10 décembre, ADR 0157, point 6) a laissé. Sept pièces d'équipement d'aventure du SRD agissent quand on les jette ou qu'on les pose : Acide (flasque), Feu grégeois, Eau bénite, Poison (fiole), Chausse-trappes, Piège à mâchoires, Billes. Leurs dégâts et leur sauvegarde sont encore dans `item_properties.damage` et `save`, que le moteur ne joue pas : le dernier reste du quatrième vocabulaire d'effet.

**À faire.**
- **Lire d'abord** : `docs/adr/0157-l-objet-qui-lance-un-sort.md`, `docs/briques-de-regles.md` (C2, B), `src/core/rules/objetQuiLance.ts`.
- **Données** : chaque pièce devient une activation (coût `consume_item` de l'objet lui-même, effet `attack` à distance ou `damage` avec sauvegarde, ou une zone posée qui dure pour les chausse-trappes et les billes) ; `item_properties.damage` et `save` sortent du schéma une fois les sept fiches réécrites, avec une relecture tolérante des anciennes fiches.
- **Moteur** : « je lance une flasque d'acide sur le gobelin » se joue en solo et à la table par le même chemin que les activations ; l'objet est consommé.
- **Écran** : rien de neuf si la rangée d'objet de la table (V4-59, groupe « Objets ») suffit ; sinon, esquisses d'abord.

**Critères d'acceptation**
- [ ] Une flasque d'acide lancée touche ou rate, fait 2d6 dégâts d'acide, et quitte le sac, en solo et à la table.
- [ ] Des chausse-trappes posées imposent leur sauvegarde à qui traverse la zone.
- [ ] `item_properties` n'a plus de champ `damage` ni `save` ; les anciennes fiches se relisent.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-59. Les zones posées dépendent de V4-108.
