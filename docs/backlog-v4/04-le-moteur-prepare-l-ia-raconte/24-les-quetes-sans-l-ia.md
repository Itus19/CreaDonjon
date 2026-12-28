# ☑ V4-24 — Les quêtes s'offrent et avancent sans l'IA · `L` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Parler à qui porte une quête la fait offrir, avec la pastille d'acceptation actuelle (test).
- [x] Une étape « rapporter l'objet » se coche quand l'objet est remis, pas quand le récit le dit (test).
- [x] Une quête libre tirée a des objectifs vérifiables par le moteur (test).

**Dépend de.** V4-17, V4-22.

**Ce qui a été fait** (28 décembre 2026).
- **Offrir** (`src/core/rules/quetesDuTour.ts`, tests d'abord ; `src/server/services/quetesDuTour.ts`, dans les suites du tour). Parler à qui porte une quête du wiki la fait offrir, avec la carte actuelle, si cette personne n'est pas hostile. Qui s'inquiète d'une intrigue ou d'une menace demande de l'aide quand on lui parle ; de lui-même seulement aux destinées héroïque et élue. « Tu aurais du travail ? » tire une petite quête ; sans rien demander, elle tombe environ six fois sur cent. Trois quêtes en cours au plus, une par personne, et personne n'offre deux fois la même.
- **La quête libre** (`src/i18n/quetesFr.ts`) : porter un message, prendre des nouvelles, aller voir un lieu, faire une commission. Les gens et les lieux sont ceux du wiki, vivants et connus ; chaque étape porte la vérification qui la coche. Même partie, même jour, même personne : même quête.
- **L'annonce** : lire le panneau d'une ville, d'une auberge ou d'une halle donne la prime contre une menace s'il y en a une, sinon une annonce affichée trois jours. La prime se voit aussi en arrivant.
- **Cocher** : parler à quelqu'un, donner un objet, l'avoir dans le sac, être arrivé, quelqu'un est mort, une menace est détruite, une intrigue est déjouée. Les anciennes quêtes « rapporter » attendent elles aussi que l'objet soit remis. Une étape sans vérification porte une case dans l'onglet Quêtes (volet et téléphone) ; une route la coche (`POST /api/solo/quetes`), refuse ce que le moteur vérifie, et « Annuler ce tour » la défait.
- **Servir une intrigue** : aider, protéger ou libérer qui la mène, menacer, voler, tromper, escroquer ou trahir qui elle vise. Rien n'en est dit.
- **Les deux rôles** : `new_quest`, `quest_offer`, `notice_quest`, `quest_step` et `intrigue_help` sortent du schéma, de la consigne et du contexte. Il ne reste au rôle complet que la parole d'un PNJ (`npc_reaction`) et la note de monde (`world_note`).
- **Le fil** : la carte est posée avant le récit mais se lit après lui. Celui ou celle qui vient de confier une tâche ne dit rien d'autre ce tour.
- **Annuler** : un tour où l'on donne un objet et où tombe la récompense rend le sac d'avant le don.
- Vérifié : tests du noyau, du câblage et du fil ; sur la base réelle, sans IA : l'offre, l'accord, la phrase qui ne coche rien, le don qui coche, la case, la récompense, l'annulation. Ni l'écran ouvert, ni un récit lu avec un vrai modèle.
- **Limites** : être dans un quartier ne vaut toujours pas être dans la ville (limite de V3.2-95). Les petites quêtes ont quatre formes ; d'autres s'ajoutent dans la table.
