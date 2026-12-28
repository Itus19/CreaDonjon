# ☐ V4-245 — « Générer une carte » dans l'écran de nouvelle partie · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, on lance une partie dans un monde neuf sans quitter l'écran.

**À faire.**
- Un quatrième choix dans « Point de départ » (`app/nouvelle-partie/NouvellePartie.tsx`), « Un monde neuf », recommandé : il génère la carte d'après la graine de la partie (V4-244), puis suit le chemin d'une carte importée (âge du monde, histoire, lancement).
- L'aperçu de la carte (le dessin existant, d'après la géométrie), son résumé, et un bouton pour en tirer une autre.
- Une attente qui se voit, un échec qui propose l'import de fichier. L'import reste.
- Esquisses d'abord.

**Sous-tâches Haiku** : les libellés dans `messages/`.

**Critères d'acceptation**
- [ ] De l'écran « Nouvelle partie » à la première scène, sans fichier.
- [ ] Tirer une autre carte ne laisse rien en base.

**Dépend de.** V4-244.

**Ce qui a été fait** (à remplir à la clôture).
