# ☐ V4-24 — Les quêtes s'offrent et avancent sans l'IA · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une quête libre, une offre de quête du wiki, une annonce, une étape cochée et l'aide à une intrigue passent aujourd'hui par le récit (`new_quest`, `quest_offer`, `notice_quest`, `quest_step`, `intrigue_help`). Une fois le ticket fait, le moteur les décide, et l'IA les raconte.

**À faire.**
- Dans `src/core`, tests d'abord :
  - **Offrir** : un présent qui porte une quête du wiki ou une intrigue l'offre quand le personnage lui parle et que son attitude le permet. Une quête libre se tire de tables (qui, quoi, où, récompense selon `specs/intrigues.md` et les règles de V3.2-94), à graine fixe.
  - **Annonce** : lire un panneau tire une annonce (V3.2-116).
  - **Cocher une étape** : seulement sur un fait que le moteur connaît (lieu atteint, objet en main, personne à qui l'on a parlé, créature vaincue). Une étape que rien ne vérifie se coche à la main, par la personne qui joue.
  - **Servir une intrigue** : d'après l'action et sa cible, plus d'après le récit.
- Sert les deux rôles (ADR 0148, point 8).

**Partage avec la conversation par sujets (ADR 0183, V4-227).** L'offre reste ici ; le sujet « du travail » (`quest`) de V4-228 ne fait que l'appeler, quand la disposition du PNJ le permet.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Parler à qui porte une quête la fait offrir, avec la pastille d'acceptation actuelle (test).
- [ ] Une étape « rapporter l'objet » se coche quand l'objet est remis, pas quand le récit le dit (test).
- [ ] Une quête libre tirée a des objectifs vérifiables par le moteur (test).

**Dépend de.** V4-17, V4-22.

**Ce qui a été fait** (à remplir à la clôture).
