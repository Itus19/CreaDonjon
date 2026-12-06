# ☑ V3.2-10 — Acheter, vendre, donner depuis « Que fais-tu ? » · `M` · sans modèle IA — **fait (Opus)**

Thème : [04-commerce](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Une intention `trade`** à côté des jets (`IntentChoice`, `turnIntent.ts`) : verbes d'achat, de vente et de don (`TRADE_VERBS_FR`), offres de la carte du lieu et objets de l'inventaire au catalogue.

**La carte « ce que le moteur a compris »** montre l'échange et son prix : « Acheter : « Une nuit à l'auberge », à Mabelle — 5 pa ». Boutons « Payer » (ou « Vendre », « Donner »), « Annuler », « ce n'est pas ça ».

**Un manque ne bloque pas.** La carte le signale (« tu as 3 pa sur 5 pa ») mais laisse envoyer. Le moteur n'écrit rien et produit un fait : « Edran tend 3 pa ; il manque 2 pa pour « Une nuit à l'auberge » (5 pa). Rien n'est payé. » Ce fait part à la narration, et c'est le PNJ qui réagit.

**Livré** : lecture pure `interpretTrade`, `tradeForOffer`, `tradeForSale`, `tradeForGift`, `splitCp` (`src/core/rules/tradeIntent.ts`, 17 tests) ; catalogue d'échange dans `buildIntentBarData` (une lecture ciblée de plus par affichage : le bloc `price_list` du lieu ; le prix de revente vient du bloc `cost`, déjà lu avec l'équipement) ; `executeTrade` relit le prix côté serveur, applique (`applyTrade`), puis journalise avec l'inventaire d'avant, donc le tour s'annule ; un échange ne coûte pas d'action. Un lieu sans carte propose « Tirer la carte du lieu » (`POST /api/solo/scene/carte`, `drawPriceListForScene`), qui l'écrit sur sa page, une fois. Planche `Solo` §echange.

**Écarts décidés en codant** : « Mettre sur l'ardoise » passe au V3.2-11, qui tient l'ardoise (un bouton sans mémoire ne servirait à rien). « Échanger » et « troquer » restent hors lexique : un troc objet contre objet demande les objets du PNJ, qu'aucun catalogue ne porte. Une phrase exige un verbe ET un objet du catalogue : « je prends la porte » reste une action libre.

**Critères d'acceptation**
- [x] « Je prends la chambre » propose un achat au prix de la table, et Payer débite la bourse (lecture testée ; règlement par `applyTrade`, testé au V3.2-8). À vérifier à la main au Fanal.
- [x] « Je vends ma dague » retire la dague et crédite la moitié de son prix (lecture et échange testés).
- [x] Un achat sans assez de pièces part quand même, n'écrit rien, et le fait du manque est journalisé.
- [x] Planche du catalogue mise à jour pour la carte (`docs/catalogue/Solo.dc.html` §echange).
