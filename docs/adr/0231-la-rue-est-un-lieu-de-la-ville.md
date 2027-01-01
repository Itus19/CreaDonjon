# ADR 0231 — La rue est un lieu de la ville

**Statut :** acceptée, 1er janvier 2027 (V5-65).

**Contexte.** La scène ne portait la ville (`scene.life`) que dans un lieu dont on sait le type : taverne, temple, marché. Sur la page de la ville elle-même, elle était vide. Or toute partie commence là. Près de quatre-vingt-dix endroits du code lisent la ville par ce champ : travail, prêt, logis, loi, coutumes, savoirs, rumeurs, événements. Tous se taisaient dans la rue.

**Options.**
1. Chaque service lit la ville sur sa page quand la scène ne la porte pas. C'est ce que V5-38 a fait pour l'entraînement : une lecture de plus par service, et un oubli possible à chaque service nouveau.
2. Ajouter la ville à la scène le temps d'un tour, puis la retirer avant d'enregistrer. Deux formes de la même scène circulent, et la seconde finit par s'enregistrer.
3. La rue devient un type de lieu, `street`, comme les autres.

**Décision.** L'option 3. Une page qui porte une ville et n'est pas un lieu typé a pour type `street`. Le moteur n'y tire personne : on y croise qui la scène y met. Qui travaille « dans la ville » n'y est pas posé non plus. Les événements qui se passent dans la rue (`events.ts` les y plaçait déjà) s'y voient enfin. `dansSaVille`, l'aide de V5-38, disparaît.

**Conséquences.**
- Rien ne change dans les services : ils lisent le même champ qu'avant.
- Un tour dans la rue pèse ce qu'il pèse dans une taverne (`docs/QUOTAS.md`) : la scène, relue plusieurs fois par tour, porte la page de la ville.
- Une partie en cours qui se tient dans la rue le reçoit à son premier tour (`avecSaVille`).
- Un type de lieu de plus à traiter partout où une table les liste tous ; TypeScript le réclame.
