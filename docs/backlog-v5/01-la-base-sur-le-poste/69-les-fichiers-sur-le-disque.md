# ☐ V5-69 — Les images et les cartes se rangent sur le disque · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** En ligne, les images vivent dans le stockage de Supabase. Une fois le ticket fait, une partie jouée sur la base du poste range les siennes dans un dossier de la machine, derrière l'interface de stockage existante (règle 24).

**À faire.**
- Un second adaptateur derrière l'interface de stockage, choisi par la base où vit la partie.
- Les mêmes droits que les politiques de `storage.objects` : un fichier d'un monde ne se lit pas depuis un autre.
- Les noms de fichiers contrôlés : aucun chemin ne sort du dossier.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une image téléversée hors ligne s'affiche, se remplace et s'efface.
- [ ] Un chemin qui sort du dossier est refusé (test).

**Dépend de.** V5-67.

**Ce qui a été fait** (à remplir à la clôture).
