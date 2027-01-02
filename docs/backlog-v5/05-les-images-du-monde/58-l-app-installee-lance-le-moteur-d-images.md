# ☐ V5-58 — L'app installée télécharge et lance le moteur d'images · `M` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3, §6.

**Spec.** `specs/images-du-monde.md` §8 (fiche de modèle), §9 (l'atelier d'images : processus, jeton, téléchargement, mémoire). ADR 0242, **proposé** : ne pas coder avant l'accord de l'auteur sur la dépendance.

**Objectif.** Personne ne doit installer Python ni chercher un modèle à la main. Une fois le ticket fait, l'app installée propose les images, télécharge ce qu'il faut et s'en occupe seule.

**À faire.**
- Lire `specs/app-sur-le-poste.md` §2, §3 et §9 d'abord.
- Un réglage du poste « Images » : éteint par défaut ; à l'allumage, dire le poids (4,5 Go) et télécharger le modèle hors de l'installateur, avec reprise et vérification de l'empreinte.
- Lancer et arrêter le moteur d'images avec l'app, sur une adresse locale seulement.
- Désinstaller retire le modèle.
- L'écran du réglage demande des esquisses.

**Sous-tâches Haiku** : libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Sur un poste neuf, allumer « Images » suffit pour rendre une première image.
- [ ] Un téléchargement interrompu reprend.
- [ ] L'installateur ne grossit pas du poids du modèle.

**Dépend de.** V5-57, V4-5.

**Ce qui a été fait** (à remplir à la clôture).
