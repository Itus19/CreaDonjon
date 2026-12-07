# ☐ V3.2-240 — L'écran des sauvegardes : enregistrer, reprendre · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Une fois le ticket fait, la personne qui joue enregistre sa partie dans un fichier et la reprend depuis un fichier, sans passer par un script.

**À faire.**
- **Des esquisses d'abord**, et le choix de l'auteur avant de coder (consigne du 7 décembre pour tout ticket d'interface).
- Dans la liste des parties solo : « Enregistrer dans un fichier » et « Reprendre depuis un fichier ». Chercher les éléments au catalogue (`docs/CHARTE-UI.md` §9) avant d'en créer.
- Quand le fichier et la partie ont divergé : dire les deux numéros de tour et les deux dates, et proposer de garder l'une, l'autre, ou les deux (la seconde devient une partie à part). Jamais de fusion.
- Libellés dans `messages/fr.json` et `messages/en.json`, écriture inclusive ; règles de câblage C1 à C7.

**Sous-tâches Haiku** : planche du catalogue, libellés.

**Critères d'acceptation**
- [ ] Enregistrer puis reprendre une partie se fait à l'écran, sans rechargement manuel.
- [ ] Un fichier refusé affiche la raison en une phrase.
- [ ] Le cas de divergence propose les trois issues.

**Dépend de.** V3.2-238, V3.2-239.

**Ce qui a été fait** (à remplir à la clôture).
