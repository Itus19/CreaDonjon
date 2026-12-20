# ☐ V4-218 — La dépendance : l'effet, l'envie, le manque et le sevrage, pour le personnage et les PNJ · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une substance prise n'a aujourd'hui aucun effet durable. Une fois le ticket fait, la prendre fait de l'effet, en reprendre installe une dépendance, et s'en passer coûte quelque chose : pour le personnage comme pour un PNJ, avec la même règle (`docs/CAP.md` §2 ter).

**À faire.**
- **Réutiliser les afflictions** (`src/core/rules/afflictions.ts`, V4-94) : une dépendance est un effet qui dure, avec ses compteurs (prises récentes, jours sans), son prochain jet et sa guérison. Aucune brique nouvelle si les briques d'effets existantes suffisent (`docs/briques-de-regles.md`, V4-54) ; sinon, une brique étroite, dite dans le ticket.
- **Les quatre temps** : l'effet de la prise (bonus ou malus des briques existantes, états, Épuisement) ; la tolérance (il en faut plus) ; l'envie et le manque (jet de sauvegarde après un délai sans prise, désavantage, Épuisement qui monte) ; le sevrage (une suite de jets réussis, ou un soin : Restauration partielle, Médecine sur des jours de repos).
- **Les chiffres sont du contenu maison** : le SRD 5.2.1 n'a pas de règle de dépendance. DD, délais et effets vivent en données dans le ruleset personnel, **choisis par l'auteur** avant le code (règle 8) ; le moteur ne fixe aucun chiffre en dur.
- **Les PNJ** : un PNJ dépendant le porte dans sa psyché comme un besoin (V4-221) : c'est un levier (il vend un secret pour une dose, il vole), un secret qu'on peut découvrir, une faiblesse qu'un autre exploite (intrigues).
- **À l'écran** : la dépendance du personnage se lit sur sa fiche comme une affliction ; une dépendance cachée d'un PNJ suit la visibilité (règle 5).

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [ ] Trois prises rapprochées d'une substance forte installent une dépendance ; une seule non (test, chiffres des données).
- [ ] Sans prise après le délai, le manque impose ses effets ; le sevrage réussi les retire (test).
- [ ] Un PNJ et le personnage dépendants de la même substance suivent la même règle (test).

**Dépend de.** V4-217, V4-94 (fait). Avec V4-221.

**Ce qui a été fait** (à remplir à la clôture).
