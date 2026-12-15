# ☑ V4-132 — Lancer ou poser un objet d'équipement : flasque d'acide, feu grégeois, eau bénite, chausse-trappes · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-59 (10 décembre, ADR 0157, point 6) a laissé. Sept pièces d'équipement d'aventure du SRD agissent quand on les jette ou qu'on les pose : Acide (flasque), Feu grégeois, Eau bénite, Poison (fiole), Chausse-trappes, Piège à mâchoires, Billes. Leurs dégâts et leur sauvegarde sont encore dans `item_properties.damage` et `save`, que le moteur ne joue pas : le dernier reste du quatrième vocabulaire d'effet.

**À faire.**
- **Lire d'abord** : `docs/adr/0157-l-objet-qui-lance-un-sort.md`, `docs/briques-de-regles.md` (C2, B), `src/core/rules/objetQuiLance.ts`.
- **Données** : chaque pièce devient une activation (coût `consume_item` de l'objet lui-même, effet `attack` à distance ou `damage` avec sauvegarde, ou une zone posée qui dure pour les chausse-trappes et les billes) ; `item_properties.damage` et `save` sortent du schéma une fois les sept fiches réécrites, avec une relecture tolérante des anciennes fiches.
- **Moteur** : « je lance une flasque d'acide sur le gobelin » se joue en solo et à la table par le même chemin que les activations ; l'objet est consommé.
- **Écran** : rien de neuf si la rangée d'objet de la table (V4-59, groupe « Objets ») suffit ; sinon, esquisses d'abord.

**Critères d'acceptation**
- [x] Une flasque d'acide lancée touche ou rate, fait 2d6 dégâts d'acide, et quitte le sac, en solo et à la table.
- [x] Des chausse-trappes posées imposent leur sauvegarde à qui traverse la zone.
- [x] `item_properties` n'a plus de champ `damage` ni `save` ; les anciennes fiches se relisent.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-59. Les zones posées dépendent de V4-108.

**Ce qui a été fait** (13 et 14 décembre 2026, ADR 0174).
- **Données** : les sept fiches portent une activation dans `data/srd/objets-2024.json`, que l'import lit désormais aussi pour les objets ordinaires. Au SRD 2024, la fiole d'acide n'est pas une attaque : la cible fait un JS de Dextérité (DD 8 + Dextérité + maîtrise), et le critère « touche ou rate » se lit donc « réussit ou rate sa sauvegarde ». Le feu grégeois pose « En feu » (1d4 de feu au début de chaque tour), l'eau bénite ne vise qu'un Fiélon ou un Mort-vivant, le poison pose sur soi +1d4 de poison aux dégâts d'arme jusqu'aux premiers dégâts infligés. Les chausse-trappes, les billes et le piège se convoquent en jeton et portent une zone qui dure (V4-108).
- **Moteur** : `activateFeature` joue l'activation d'un objet tenu dans le sac qui se consomme (`estObjetJete`) ; les marques `immobilise` (Vitesse 0 jusqu'au début de son prochain tour) et `pris-au-piege` (jusqu'à s'en libérer) ; `item_properties.damage` et `save` retirés du schéma, ancienne fiche relue sans eux.
- **Solo** : `objetJeteSolo` joue la phrase (« je lance une fiole d'acide sur le gobelin », « je répands mes chausse-trappes », « j'enduis ma dague de poison ») ; l'objet posé l'est aux pieds du personnage ; le tour des PNJ joue désormais les zones qu'un PNJ traverse sur le plan (`zonesAuPasDesPnj`).
- **Table** (esquisse A, choix de l'auteur du 14 décembre) : dans le groupe « Objets » de l'écran de combat, une rangée par objet avec « Lancer ▸ » (pastilles des cibles), « Enduire ▸ » ou « Poser ▸ » (`RangeesObjetsJetes`).
- **Complété avant fusion** (14 décembre, « Compléter d'abord ») : le poison ne s'ajoute qu'aux dégâts perforants ou tranchants de l'arme (`damage.weapon.piercing` et `.slashing`) ; « En feu » accorde « Éteindre les flammes » (action, À terre, l'effet tombe par son jeton), joué en solo par la phrase (« je me roule par terre ») ; en solo, un PNJ en feu subit ses dégâts au début de son tour puis prend son action pour s'éteindre ; chaque test raté pour se libérer du piège inflige 1 dégât perforant (`escape.fail_damage`), à la table comme en solo, où un PNJ pris tente de se libérer quand sa cible n'est pas à sa portée et où le personnage le dit par la phrase (« je me libère du piège »).
- **Complété avant fusion, second tour** (14 décembre) : le piège à mâchoires ne se referme qu'une fois : un coup de zone `springs` raté range `zone.sprung` dans l'effet, et le piège ne prend plus personne ; la créature prise peut toujours s'en libérer. À la table, « Éteindre les flammes (action) » s'offre parmi les actions du tour d'une créature en feu, chez le MJ comme chez la joueuse (esquisse A, `SeLibererDeZone`, route `POST combats/:id/extinguish`) : l'action est payée, « En feu » tombe et la créature est À terre.
- **Complété avant fusion, troisième tour** (15 décembre) : le poison se lie à l'arme enduite (`when.this_item`, l'effet porte `item`) : à la table, « Enduire ▸ » ouvre les armes tenues perforantes ou tranchantes ; en solo, l'enduit est celui de V4-94 (`afflictionsSolo`, dose qui part au coup qui blesse), jamais celui de cette activation. Un piège refermé se retend (une action, à portée de main, quand il ne retient plus personne) : en solo par la phrase (« je retends le piège »), à la table parmi les actions du tour (`SeLibererDeZone`, route `POST combats/:id/reset-trap`).
- **Complété avant fusion, quatrième tour** (15 décembre) : un seul modèle du poison, celui de V4-94. La fiche Poison perd son activation ; à la table, « Enduire ▸ » liste les doses du sac qui s'appliquent sur une arme (`poisonsALaTable`) et pose l'enduit de V4-94 (route `POST /api/entities/:id/actions/coat`, `poisonALaTable.ts`) : trois projectiles pour une arme à munitions ; le coup d'arme qui blesse à la table (dégâts perforants ou tranchants) expose la cible et use la dose (`poisonAuCoupDeLaTable` dans `targetedRoll.ts`). Un poison autre que le basique, frappé par une joueuse, est laissé au MJ (Gestes du MJ), le journal le dit.
- **Limites** : ramasser les chausse-trappes ou les billes se joue à la main ; en solo, le coup d'une zone traversée par un PNJ se joue après son tour ; les fiches du SRD 5.1 ne gardent leurs dégâts que dans leur texte.
- **Après la fusion** : relire les objets du SRD (`npx tsx scripts/ingest-srd.ts --only=Equipment`).

