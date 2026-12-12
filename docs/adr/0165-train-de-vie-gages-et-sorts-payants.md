# ADR 0165 — Train de vie, personnes à gages et sorts payants

**Statut** : proposée · **Ticket** : V4-97 · **Date** : 12 décembre 2026

## Contexte

Le SRD 5.2.1 (« Équipement ») chiffre trois services sans en donner les conséquences : le train de vie (un prix par jour selon le palier), les employés (2 po par jour qualifié, 2 pa sinon) et les sorts payants (un prix par niveau, offert selon village, bourgade ou ville). Le moteur ne tenait aucun de ces comptes.

## Décision

- **Les chiffres sont des données** : `data/srd/services-2024.json`, validé au chargement (`servicesSrd.ts`).
- **Train de vie** : un réglage de la partie (`solo_lifestyle`, coupé par défaut, modifiable en jeu). Le dû s'accumule jour par jour au palier du moment et se règle à la septième nuit ; une nuit payée à l'auberge est retirée de sa journée. Une bourse trop courte ne crée pas de dette : la semaine se vit au plus haut palier payable, et le palier vécu va au récit (état du personnage). Les comptes vivent dans la scène (`trainDeVie`), comme la faim et la soif.
- **Personnes à gages** : on engage un présent dont l'archétype de vie donne une tâche (porter : sans formation ; garder, guider, aider à fabriquer : qualifié). Une hostilité marquée (`friendship_hostility` ≤ −40, le miroir du seuil d'amitié des compagnons) refuse ou fait partir ; les gages se paient chaque minuit, un jour impayé fait partir. Les personnes à gages suivent le personnage d'un lieu à l'autre. Liste dans la scène (`gages`).
- **Sorts payants** : un lanceur présent vend les sorts de sa fiche qui ne blessent pas, au prix de la table plus le coût des composantes. Taille du lieu (choix de l'auteur, le SRD ne la chiffre pas) : village jusqu'à 999 âmes, bourgade jusqu'à 5 999, ville au-delà, toute capitale est une ville. Règle 5 : seuls une prêtresse, ou un lanceur dont le personnage a vu la magie, montrent leurs sorts. Le sort se joue par l'exécuteur unique, ses effets partent avec le tour.
- **Ce que fait la tâche** : un porteur prend sa part de la charge jusqu'à sa propre capacité (sa Force, lue sur sa fiche) ; une garde écarte les bruits sans danger de la nuit, et l'attaque se voit venir avec la meilleure Perception passive des deux ; un guide aide (action Aider) au jet de Survie de la route ; l'aide à fabriquer attend V4-89.
- **Usages par jour d'un lanceur** : comptés hors combat dans la scène (`sortsVendus`), remis à zéro le jour suivant ; à court, il refuse sans rien encaisser.
- **Le geste passe par la phrase** (esquisse A, choix de l'auteur) : trois directions d'échange (`hire`, `dismiss`, `spell_service`) dans la barre d'intention ; le serveur relit tout.

## Conséquences

- Aucune migration : un réglage JSON et deux champs de la scène.
- L'aide à fabriquer d'un artisan à gages se branchera avec V4-89.
- En solo, la fiche lit la scène une fois de plus (les porteurs) à chaque calcul.
