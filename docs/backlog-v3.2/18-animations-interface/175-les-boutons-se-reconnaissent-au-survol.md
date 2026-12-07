# ☑ V3.2-175 — Les boutons se reconnaissent au survol · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [18-animations-interface](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Beaucoup de boutons changent à peine au survol (un fond `panel-raised` sur un panneau déjà `panel-raised` ne se voit pas), et le curseur reste une flèche depuis Tailwind 4. On ne sait pas toujours ce qui se clique. Une fois le ticket fait, tout bouton actif change nettement au survol, sans compter sur la couleur seule. Demande de l'auteur, 7 décembre.

**À faire.**
- Présenter des esquisses (variantes de survol, clair et sombre) et coder celle que l'auteur choisit.
- Une règle globale dans `app/globals.css`, dans `@layer base` pour que les classes déjà posées sur un bouton gardent la main : curseur en main sur les boutons actifs, `not-allowed` sur les boutons désactivés, et le signal choisi sur les boutons en pilule (`rounded-full`), c'est-à-dire les recettes de la charte.
- L'anneau du clavier (`:focus-visible`) reste visible, distinct du survol.
- Mettre à jour la charte (§3, §4) et la planche « Boutons et champs » du catalogue.

**Sous-tâches Haiku** : planche du catalogue d'après le code écrit.

**Critères d'acceptation**
- [x] Au survol, un bouton principal, secondaire, fantôme et destructeur change de façon visible en thème clair et en thème sombre, pas seulement de couleur.
- [x] Le curseur passe en main sur un bouton actif, et pas sur un bouton désactivé.
- [x] Au clavier, l'anneau de focus reste visible sur chaque recette.
- [x] Avec « réduire les animations », le changement est instantané.

**Dépend de.** Rien.

**Ce qui a été fait** (7 décembre, fil « Améliorer les animations de l'interface », variantes choisies sur esquisses : https://claude.ai/artifact/TX77Nrc94S5mnYbKapb9G7).
- `app/globals.css` : en couche `base`, curseur en main sur tout bouton actif (Tailwind 4 ne le met plus) et interdit sur un bouton désactivé ; en couche `components`, la variante « relief » choisie par l'auteur sur esquisses (B) : au survol, toute pilule active (`button`, `a`, `[role=button]` en `rounded-full`) prend une ombre portée, sans déplacement. Le changement de fond de chaque recette reste le sien.
- Vérifié dans l'app (page de connexion, navigateur sans tête) : ombre au survol en sombre et en clair, curseur en main. L'anneau du clavier (`:focus-visible`, hors couche) n'est pas touché.
- Charte §4 et planche « Contrôles », section `boutons`.
