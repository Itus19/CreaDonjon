# ☐ V4-28 — Essayer un moteur d'IA lancé par le poste, à la place de LM Studio · `M` · **avec modèle IA** · Modèle conseillé : Opus (essai, sans code livré)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui la personne installe LM Studio, y charge un modèle et règle à la main le contexte et la réflexion ; LM Studio occupe lui-même de la mémoire. Une fois le ticket fait, on sait si le poste gagnerait à lancer lui-même un petit serveur de modèle (par exemple `llama-server` de llama.cpp, licence MIT), et à quel prix.

**À faire.**
- Dans un dossier d'essai hors du dépôt : le même modèle servi par LM Studio et par le serveur seul. Mémoire totale, vitesse, cache du début de prompt d'un tour à l'autre, réflexion éteinte, taille sur le disque.
- Dire ce que cela demanderait au poste (`specs/app-sur-le-poste.md` §5) : où vit le fichier du modèle, qui le télécharge (jamais dans l'installateur : 250 Mo au plus), comment le serveur démarre et s'arrête avec la fenêtre.
- C'est une dépendance : nom, licence, taille, et pourquoi (P9, `docs/SECURITE.md` §6). L'auteur décide.
- LM Studio et tout fournisseur compatible OpenAI restent utilisables dans tous les cas.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Les mesures côte à côte, dans ce ticket.
- [ ] Une estimation en tickets, et une recommandation soumise à l'auteur.

**Dépend de.** V4-5, V4-16.

**Ce qui a été fait** (à remplir à la clôture).
