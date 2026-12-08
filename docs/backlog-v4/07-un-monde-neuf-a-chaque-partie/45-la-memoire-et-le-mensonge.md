# ☐ V4-45 — La mémoire et le mensonge : chaque peuple a sa version · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le journal dit ce qui s'est passé, et les légendes le déforment (`legendes.ts`). Une fois le ticket fait, deux peuples gardent deux versions d'un même événement, et un pouvoir peut effacer un nom.

**À faire.**
- Pour les faits importants entre deux peuples (guerre, conquête, schisme), chaque camp garde sa version : qui a commencé, qui a gagné, combien de morts. La vérité reste au journal, lisible par le MJ.
- Un régime peut effacer ou réécrire (une lignée reniée, un culte interdit) ; la trace survit ailleurs (un peuple voisin, une ruine de V4-43).
- **Les légendes servent la partie** (demande de l'auteur, 8 décembre) : celles que le moteur calcule déjà ne sont lues par rien. Chacune reçoit ses porteurs (un peuple, un métier, un culte, un lieu) et ses formes (un récit de veillée, une chanson de taverne, un livre, une inscription dans une ruine). Le moteur choisit laquelle un présent raconte, dans la version de son peuple (V4-22 le fait dire) ; une légende peut mener à un lieu (V4-43) ou à un artefact (V4-51), et sa page wiki naît en « selon … ».
- De près : ce qu'un présent raconte dépend de son peuple ; le personnage découvre les écarts, et le wiki les garde comme « selon … » avant de trancher par une preuve.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un même fait a deux versions différentes chez deux peuples ennemis (test).
- [ ] Un nom effacé reste trouvable par au moins une autre source (test).
- [ ] Le wiki du personnage ne montre que les versions entendues (test).
- [ ] Dans une ville, le moteur a au moins une légende à faire raconter, portée par un présent qui a une raison de la connaître (test).

**Dépend de.** V4-22 pour le dire en jeu.

**Ce qui a été fait** (à remplir à la clôture).
