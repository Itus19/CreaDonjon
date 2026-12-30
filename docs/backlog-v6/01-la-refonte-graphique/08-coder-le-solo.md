# ☐ V6-8 — Coder l'écran du solo d'après ses esquisses · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-refonte-graphique](00-contexte.md) · Index : [BACKLOG_V6.md](../../BACKLOG_V6.md)

**Objectif.** Une fois le ticket fait, l'écran du solo suit les esquisses de V6-7, sans changer ce que le moteur calcule ni ce que le serveur envoie.

**À faire.**
- Recomposer `components/solo/` ; découper `IntentBar.tsx` (1 105 lignes) et `FicheJouableSolo.tsx` (945).
- Afficher le fil d'abord, la fiche ensuite (squelette immédiat).
- Mettre à jour la planche 7 du catalogue.

**Critères d'acceptation**
- [ ] Un tour joué sur le Banc d'essai aux trois tailles, captures avant et après.
- [ ] Le contenu affiché avant 2 s sur l'app construite (4,3 s aujourd'hui).
- [ ] Aucune donnée cachée de plus envoyée au client (règle 5).

**Dépend de.** V6-6, V6-7.
