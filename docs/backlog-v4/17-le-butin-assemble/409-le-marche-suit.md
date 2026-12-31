# ☑ V4-409 — Les étals vendent ce que la ville sait faire, au prix de sa matière · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, le prix d'un objet assemblé suit sa matière, sa facture et sa rareté, et l'étal d'une ville montre le travail de ses artisans.

**À faire.**
- Le prix : valeur de la base × matière × facture, plus la valeur de la rareté calculée (`connaisseurs.ts`), le tout passé par l'abondance (V4-85).
- Les étals : tirés par V4-404 avec la provenance de la ville ; l'atelier d'une personne de haut niveau a de belles pièces.
- Le marché des connaisseurs (V4-102) lit la rareté calculée ; l'estimation inconnue ne quitte pas le serveur.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le fer coûte plus cher là où il manque (test).
- [x] Acheter à un étal pour revendre à un connaisseur ne rapporte jamais (test, comme V4-102).
- [x] L'étal d'un hameau n'a pas de facture de maître (test sur cent hameaux).

**Dépend de.** V4-404.

**Ce qui a été fait.** `src/core/butin/etals.ts` tire l'étal d'un marché ou d'un atelier (pièces du mois, métier lu sur l'enseigne, niveau de l'atelier partagé avec V4-408) et en fait le prix ; `etalDesObjets.ts` le sert à la barre et au récit, seulement au réglage « assemblés ». La scène garde les pièces déjà prises (`etals`, facultatif, aucune migration). Les connaisseurs lisent la rareté calculée ; ailleurs, un objet non reconnu se reprend au prix de son ouvrage, alors que son prix trahissait sa magie. À l'écran, une carte de butin par pièce (`EtalDesObjets.tsx`, esquisse B). Corrigé au passage : la misère qu'offre un marchand ordinaire pour une arme magique s'affichait mais ne se payait pas.
