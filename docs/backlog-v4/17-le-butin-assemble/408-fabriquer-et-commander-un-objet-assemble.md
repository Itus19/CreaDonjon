# ☑ V4-408 — Fabriquer en choisissant la matière, et commander à un atelier · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'Atelier (V4-89, V4-212) fabrique des fiches. Une fois le ticket fait, on choisit la base, la matière et les traits, le jet final donne la facture, et l'on peut faire faire l'objet par un atelier du monde.

**À faire.**
- `rules/fabrication.ts` : le plan d'ouvrage gagne matière et traits ; le dernier jour lance `factureDuJet` ; un ouvrage raté perd la moitié de la matière.
- La commande : un atelier fait l'objet au niveau de ses artisans (provenance de V4-403), avec un délai et un prix ; étend la commande de V4-102.
- L'onglet Atelier gagne le choix de la matière (écran : Sonnet, d'après le brief d'Opus).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le même personnage sort une meilleure facture en moyenne quand son métier monte (test).
- [x] Une matière au-dessus de son niveau de métier est refusée avec la raison en mots (test).
- [x] Une commande livre l'objet au jour dit, à la facture que l'atelier sait faire (test).

**Dépend de.** V4-401 ; V4-403 pour la commande.

**Ce qui a été fait** (31 décembre 2026).
- Le tout ne joue que dans un monde dont le réglage `butin` vaut « assemblés » ; ailleurs, l'Atelier reste celui du SRD, sans jet.
- `src/core/butin/ouvrage.ts` : `planAssemble` refait le plan du SRD pour une matière (temps et coût multipliés) ; `factureDeLOuvrage` ; `objetFini` (la facture dit combien des traits voulus l'objet porte) ; `raterLOuvrage` (à refaire du début, la moitié de la matière à racheter) ; la phrase (« une épée longue en acier, acérée »).
- Le niveau de métier est, sous D&D 2024, la caractéristique de l'outil et la maîtrise ; les règles sans classes n'auront que `niveauDeMetier` à changer.
- Les matières : celles du marché s'achètent ; les métaux rares, seulement là où l'on sait le beau métal ; la dépouille d'une bête et la matière altérée viennent du sac (V4-99, V4-100), nommées dans la phrase ; le fer d'étoile ne s'achète pas.
- `src/core/butin/commande.ts` et `services/commandesDAtelier.ts` : la commande, en solo. Chaque métier d'une ville a son atelier, toujours du même niveau ; il promet sa facture (10 au dé), se paie d'avance, et livre dans sa ville au jour dit. Gardée dans le sac (`crafting.orders`), sans migration.
- L'onglet Atelier : la matière et les traits sur la ligne, le risque de rater, « Commander à un atelier ». Aucune esquisse : la forme est celle du menu « Poser sur… » déjà choisi.

**Limites.** À la table, le MJ fait faire un objet comme avant : la commande a besoin de la ville où se tient le solo. « Orné » attend V4-410.
