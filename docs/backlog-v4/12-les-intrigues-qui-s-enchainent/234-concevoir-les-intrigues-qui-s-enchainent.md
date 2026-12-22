# ☑ V4-234 — Concevoir les intrigues qui s'enchaînent : ADR et spécification · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur du 21 décembre 2026 : un univers vivant où « des intrigues enchaînent sur d'autres intrigues », des histoires de famille « à la Trône de Fer », et un personnage qui « fait partie de l'univers et peut produire lui-même des intrigues malgré lui ». Aujourd'hui une intrigue naît d'un gabarit tiré au sort (`specs/intrigues.md` §6) ; son issue laisse une haine ou un mort, mais rien ne relie une intrigue à la suivante. Une fois le ticket fait, un ADR et la spec disent comment un fait devient la cause d'une histoire.

**À faire.**
- Un ADR et de nouvelles sections dans `specs/intrigues.md`. Points à trancher, avec une recommandation :
  - **Le tort** : la donnée qui relie deux histoires. Recommandé : un fait daté, écrit par le moteur seul, avec sa nature (liste fermée), sa victime, son auteur, qui le sait, sa gravité et sa cause. Où il vit (journal, bloc, table) : nommer tout changement de schéma, que l'auteur valide.
  - **Qui porte un tort** : la victime, puis ses proches (famille, amitié forte, faction), selon leurs liens et leur psyché. Tout le monde ne se venge pas : un tort peut donner une vengeance, une plainte, une demande de réparation, un chantage par un témoin, la peur, ou rien.
  - **L'auteur inconnu** : un tort dont l'auteur n'est pas su ouvre une recherche avant toute vengeance.
  - **Le personnage comme auteur** : la règle actuelle n'ouvre un rôle au personnage que si la destinée le permet (`specs/intrigues.md` §5 et §7). Recommandé : une intrigue née d'un acte du personnage n'est pas une destinée mais une conséquence, toujours permise ; le réglage de densité la borne.
  - **L'amortissement** : une chaîne ne doit ni s'éteindre toujours ni embraser la ville. Recommandé : un tort s'use avec le temps, une réparation l'éteint, et une borne par ville.
  - **Les familles au présent** et **les menaces** : ce que V4-238 et V4-240 ajoutent, et ce que V4-42, V4-43, V4-44 et V4-49 couvrent déjà.
- Dire ce que le tamis du présent (V4-222), le retour du jeu dans la simulation (V4-220) et la loi (V4-47) prennent et laissent.
- Écrire les « Lignes directrices » de V4-235 à V4-241.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'ADR est accepté par l'auteur, chaque point tranché.
- [x] La spec donne un exemple suivi sur trois intrigues enchaînées, dont une née d'un acte du personnage.
- [x] Tout changement de schéma est nommé ; aucune règle absolue contredite.

**Dépend de.** Rien.

**Ce qui a été fait** (22 décembre 2026, Fable).
- **ADR 0184** « Le tort relie deux histoires », acceptée : douze points tranchés avec leur recommandation, et cinq choix soumis à l'auteur (stockage, destinée, riposte, contenu dur, réglage des menaces).
- **`specs/intrigues.md` §12 à §20** : le tort et son bloc `wrongs`, les porteurs et les sept réponses, la recherche de l'auteur, le personnage à l'origine, les familles et les maisons, les menaces, le langage des gabarits et vingt-huit gabarits nouveaux, ce que V4-220, V4-222 et V4-47 prennent et laissent, un exemple suivi sur trois intrigues dont une née d'un acte du personnage.
- **Lignes directrices** écrites dans V4-235 à V4-241.
- **Schéma** : aucune migration. Deux types de bloc nouveaux (`wrongs`, `threat`), des champs facultatifs sur l'état d'une intrigue et sur le gabarit. Aucune règle absolue contredite.
- L'auteur a retenu les cinq recommandations le 22 décembre (carte de fusion de la PR #473).
