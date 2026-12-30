# ☐ V6-6 — La coquille : rail, volets, dé, radio, fond · `L` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Objectif.** Le rail est coupé sous le dé à 900 px de haut, le dé mord sur deux panneaux, le fond est flouté jusqu'à disparaître. Une fois le ticket fait, la coquille suit la carte des écrans et les fondations, pour les trois rôles.

**À faire.**
- Coder le rail unique (groupes repliables, bande d'icônes en jeu).
- Replacer le dé et la radio sans recouvrement.
- Rendre le fond visible selon la direction retenue ; garder la teinte dérivée de l'image.
- Garder les volets à onglets (ADR 0066) et l'ADR 0192.

**Critères d'acceptation**
- [ ] Rien n'est coupé ni recouvert de 800 × 560 à 1920 × 1080, rail ouvert et replié.
- [ ] Les trois rôles partagent le même composant de rail.
- [ ] `lib/cablage.test.ts` ne monte pas.

**Dépend de.** V6-4, V6-5.
