# ☑ V3.2-64 — Ce que l'IA observe, le moteur l'enregistre · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- La sortie structurée du tour gagne des observations (façon de parler, objet vu, émotion visible, humeur de scène) ; le moteur les confronte au wiki, écrit les facettes découvertes et l'humeur dans `scene.disposition` ; ce que le wiki n'a pas passe par `ai_proposals`.
- Aux tours suivants, l'IA reçoit les observations comme faits établis.

**Critères d'acceptation**
- [x] Une observation contraire au wiki est refusée et journalisée (`narratedItems.test.ts` : une arme absente ou un objet caché, `ai_proposals` `rejected` avec sa raison).

**Réalisé.** La sortie du tour gagne `observations` (trois au plus : `speech`, façon de parler ; `emotion`, émotion visible), bornées aux présents. `appliquerObservations` (`src/server/services/observations.ts`) : l'émotion devient l'humeur du présent ou de l'esquisse dans la scène (`disposition`, `avecHumeurs`) ; une façon de parler que le bloc `personality` connaît déjà est découverte telle que le wiki la dit (facette `speech`, nouvelle), sinon elle devient une note du monde (`ai_proposals`, relisible dans Changements). L'objet vu reste `npc_item` (V3.2-54), désormais confronté à la fiche avant tout ajout (`jugerObjetVu`) : un objet déjà là, même nommé autrement, est découvert ; caché ou arme absente, il est refusé et journalisé, sans rien montrer (le refus trahirait l'objet). Aux tours suivants, chaque présent porte « déjà remarqué, fait établi » : humeur, objets découverts, façon de parler entendue (`remarquesDesPresents`, une lecture des facettes de plus par tour). Tout est lié au tour : « Annuler ce tour » retire facette et note et restaure la scène.

**Écarts.** L'humeur de scène générale (de la pièce, pas d'un présent) n'existe pas encore : seule l'humeur de chaque présent est retenue. Une façon de parler que le wiki connaît n'est pas comparée au texte de l'IA (le code ne juge pas le sens d'une phrase) : le wiki l'emporte, l'observation ne fait que la découvrir. Au passage, l'article en tête d'un nom d'objet n'avale plus le début d'un mot (« Lettre », « Lanterne »).
