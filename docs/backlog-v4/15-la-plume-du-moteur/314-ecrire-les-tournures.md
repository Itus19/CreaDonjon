# ☐ V4-314 — Écrire les tournures, lot par lot, jusqu'à tenir trois cents heures · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §14 · ADR 0198.

**Objectif.** Une grammaire sans tournures ne raconte rien. Une fois le ticket fait, chaque situation du compteur (V4-312) a assez de tournures, dans chaque registre, pour que le banc de lecture tienne la cible de répétition sur trois cents heures. C'est le travail d'écriture : il se fait pendant le développement, pas sur le poste de la personne qui joue.

**À faire.**
- Un lot par PR, dans l'ordre : la scène et ses touches sensibles ; les jets et les gestes ; le combat ; les répliques par manière de parler ; le voyage, le repos et le temps long ; le commerce et la fabrication ; les rappels (V4-311).
- Chaque lot part de la liste des situations pauvres du compteur et se termine par un passage du banc : les chiffres avant et après vont dans le ticket.
- Le ton suit les lignes directrices de V4-302 et le réglage « Récit » de l'auteur. L'auteur relit la page de lecture de V4-312 à chaque lot et peut refuser un ton.
- Aucune tournure n'ajoute un fait. Le vérificateur de V4-312 passe avant chaque fusion.
- Les tournures restent enrichissables : un fichier par famille dans `src/i18n/plume/`, et une note dans la spec sur la façon d'en ajouter.

**Sous-tâches Haiku** : lancer le compteur et le banc avant et après chaque lot.

**Critères d'acceptation**
- [ ] Aucune situation du compteur sous les seuils de la spec §12 (12 textes distincts, 40 pour les situations fréquentes).
- [ ] Le banc de lecture tient la cible de répétition sur trois cents heures.
- [ ] Chaque lot a été relu par l'auteur sur la page de lecture.

**Dépend de.** V4-312 ; chaque lot attend la brique qu'il nourrit (V4-307, 313, 315).
