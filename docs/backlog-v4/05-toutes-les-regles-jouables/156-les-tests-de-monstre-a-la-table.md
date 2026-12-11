# ☐ V4-156 — Lancer par le moteur les tests d'un monstre à la table, et y offrir les réactions des PJ · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sorti de V4-154. En solo, le test d'un PNJ (se dégager d'une lutte) ouvre la fenêtre du personnage (V4-150). À la table, le moteur ne lance encore aucun test de monstre : le MJ le fait à la main, et les Mots cinglants d'un barde ne s'y offrent pas.

**À faire.**
- Un geste du MJ pour faire tenter à un monstre un test lancé par le serveur (s'échapper d'une lutte, se libérer d'un Entravé, une opposition), avec ses états et ses règles.
- Sur un test réussi, la fenêtre des PJ qui peuvent réagir (Mots cinglants à 18 m), chacun à sa joueuse ou son joueur, sans lire la fiche d'un autre (comme `reactionsDesAllies`, V4-153).
- Esquisses avant de coder si l'écran change, choix de l'auteur.

**Critères d'acceptation**
- [ ] À la table, un monstre empoigné par un PJ tente de s'échapper ; s'il réussit, le barde à 18 m peut jouer les Mots cinglants, et la prise tient si le test retombe sous le DD.
- [ ] Tests d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-154, V4-68.
