# ☐ V4-408 — Fabriquer en choisissant la matière, et commander à un atelier · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'Atelier (V4-89, V4-212) fabrique des fiches. Une fois le ticket fait, on choisit la base, la matière et les traits, le jet final donne la facture, et l'on peut faire faire l'objet par un atelier du monde.

**À faire.**
- `rules/fabrication.ts` : le plan d'ouvrage gagne matière et traits ; le dernier jour lance `factureDuJet` ; un ouvrage raté perd la moitié de la matière.
- La commande : un atelier fait l'objet au niveau de ses artisans (provenance de V4-403), avec un délai et un prix ; étend la commande de V4-102.
- L'onglet Atelier gagne le choix de la matière (écran : Sonnet, d'après le brief d'Opus).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le même personnage sort une meilleure facture en moyenne quand son métier monte (test).
- [ ] Une matière au-dessus de son niveau de métier est refusée avec la raison en mots (test).
- [ ] Une commande livre l'objet au jour dit, à la facture que l'atelier sait faire (test).

**Dépend de.** V4-401 ; V4-403 pour la commande.

**Ce qui a été fait** (à remplir à la clôture).
