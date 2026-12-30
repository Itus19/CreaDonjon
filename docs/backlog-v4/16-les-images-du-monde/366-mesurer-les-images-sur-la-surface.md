# ☐ V4-366 — Mesurer sur la Surface : combien de temps pour une image, et avec quelle mémoire · `S` · **avec modèle IA** · Modèle conseillé : Sonnet

Thème : [16-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §1.

**Objectif.** Les temps de l'étude viennent d'une machine proche de la Surface, pas de la Surface. Une fois le ticket fait, on sait ce qu'elle rend vraiment, sur son processeur et sur sa puce graphique, et si le modèle de texte peut rester chargé.

**À faire.**
- Sur la Surface, dans un dossier à part et hors du dépôt : installer OpenVINO GenAI, télécharger `rupeshs/sdxl-turbo-openvino-int8` (4,5 Go) et un modèle SD 1.5 LCM.
- Rendre les quatre sujets de l'étude sur le processeur (`CPU`) puis sur la puce Iris Xe (`GPU`) : temps par image, mémoire au plus haut, température ou ralentissement s'il y en a.
- Refaire la mesure avec LM Studio ouvert et un modèle de texte chargé.
- Si le temps le permet : `sd-server` de stable-diffusion.cpp avec Vulkan et `--diffusion-fa`, et un modèle récent (Z-Image Turbo ou FLUX.2 klein 4B) pour savoir s'il est hors de portée.
- Dire ce que la mesure consomme : 5 à 10 Go de disque sur le poste, rien en ligne.

**Sous-tâches Haiku** : reporter les chiffres dans l'étude.

**Critères d'acceptation**
- [ ] Un tableau de temps et de mémoire par modèle et par moteur, mesuré sur la Surface, ajouté à l'étude.
- [ ] Une phrase qui dit si l'image et le texte tiennent ensemble en mémoire.
- [ ] Les fichiers d'essai sont retirés du poste, ou leur dossier est dit à l'auteur.

**Dépend de.** Rien. Demande le poste de l'auteur (session à distance).

**Ce qui a été fait** (à remplir à la clôture).
