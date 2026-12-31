# ☐ V4-389 — Écrire les tournures de l'intime, aux trois tons · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Dépend de** V4-388 pour les symboles et leurs cases. Les lignes directrices peuvent s'écrire avant.

**Objectif.** Donner à la plume de quoi dire la cour, le baiser, la déclaration, le refus, la nuit et le lendemain, aux tons pudique, romancé et cru, dans les trois registres du récit, sans redite sur une longue liaison.

**À faire.**
- Lignes directrices dans `specs/plume-du-moteur.md` : ce que chaque ton dit et ne dit pas ; l'accord sans genre supposé (la fiche décide) ; les trois personnes du récit ; aucun détail de corps que la fiche ne donne pas.
- Tournures du geste et de la réponse, pour chaque issue (accueille, tempère, refuse, s'offense), au moins douze moules par situation.
- La scène : ton pudique (le seuil, l'ellipse, le matin) ; ton romancé (le sentiment, le geste, le souffle) ; ton cru (les actes et les corps nommés simplement).
- Le lexique du corps et des actes, fermé, par ton : un mot par chose et par ton, pour que la grammaire accorde.
- Les lendemains, les revoyures, la rumeur, la jalousie.

**Ce que Fable écrit, et ce qui revient à l'auteur.** Fable écrit en entier les tons pudique et romancé, et un ton cru direct : les actes et les corps y sont nommés sans détour. Le niveau le plus explicite, anatomique et détaillé geste par geste, est laissé à l'auteur : le fichier de données et son gabarit sont prêts dans `data/personnel/` (hors Git), avec les mêmes cases et les mêmes symboles, et le vérificateur les contrôle comme les autres.

**Critères d'acceptation**
- [ ] `npm run plume:banc` : aucune situation de l'intime sous douze moules.
- [ ] Les tournures passent le vérificateur ; aucune ne suppose un genre ni une anatomie.
- [ ] Un fichier d'exemple dans `data/personnel/` montre comment ajouter ses propres tournures crues.
- [ ] L'auteur relit le ton sur la page de lecture.
