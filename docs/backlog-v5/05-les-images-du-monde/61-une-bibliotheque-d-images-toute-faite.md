# ☐ V5-61 — Une bibliothèque d'images toute faite, pour jouer illustré sans IA (proposition C) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §5, proposition C.

**Spec.** `specs/images-du-monde.md` §3, §7.

**Objectif.** Un poste trop petit, ou une partie sans IA, n'aura jamais d'image générée. Une fois le ticket fait, le moteur pioche dans un paquet d'images faites à l'avance dans le style du jeu.

**À faire.**
- Dresser la liste des images à faire : paysages par biome, saison et heure ; intérieurs par sorte de lieu ; portraits par espèce, âge et allure. Viser 300 images, environ 30 Mo en WebP.
- Les produire avec la charte d'image (V5-55) et la consigne du moteur (V5-56), les trier à la main, les étiqueter.
- Dire où vit le paquet : il ne va ni dans Git ni dans le stockage en ligne sans l'accord de l'auteur.
- Le moteur pioche par étiquettes à graine fixe : la même page garde la même image.

**Sous-tâches Haiku** : étiqueter les fichiers d'après leur consigne.

**Critères d'acceptation**
- [ ] Chaque biome et chaque sorte de lieu courante a au moins trois images.
- [ ] Sans moteur d'images, une page de lieu montre une image de sa sorte, la même à chaque visite.

**Dépend de.** V5-55, V5-56.

**Ce qui a été fait** (à remplir à la clôture).
