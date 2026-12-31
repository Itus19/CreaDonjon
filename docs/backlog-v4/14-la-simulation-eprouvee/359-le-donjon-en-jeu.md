# ☑ V4-359 — Le donjon en jeu : descendre, la réglette des niveaux et les réglages (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Faire jouer et voir la profondeur (`specs/histoire-du-monde.md` §32.8, §32.10, §32.11).

**Lignes directrices** (Fable, 30 décembre). Les règles viennent de V4-356 à V4-358.
1. L'escalier comme sortie ; le plan par niveau ; la réglette des niveaux (esquisse A), sans jamais dire le nombre total.
2. Ce qui s'use (lumière, vivres, repos, sac) : afficher ce qui existe, sans règle nouvelle.
3. Les éléments d'énigme sur le plan et dans la demande ; les indices rangés dans la page du lieu.
4. Les six réglages sous trois préréglages dans « Nouvelle partie » et en cours de partie.
5. Le champ du MJ sur la page du lieu : profondeur, fond, énigme.
6. (V4-404) Un trésor ramassé, au réglage du monde `butin` = `assembled` : `assemblerLeTresor` (`src/core/butin/sources.ts`) à la place de `composerLeTresor`, avec la provenance de la ville de ceux qui l'ont laissé ; ses objets magiques entrent au sac par `separerLeSecret` (V4-95).

Esquisses d'abord (trois propositions), puis l'esquisse recommandée est codée sans attendre. Catalogue de l'interface mis à jour. Jamais d'émoji.

**Critères d'acceptation**
- [x] On descend, on remonte, on retrouve le niveau tel qu'on l'a laissé.
- [x] Avec les défauts, rien ne change à l'écran.

**Dépend de.** V4-356, V4-357, V4-358.

**Ce qui a été fait** (31 décembre). Aucune migration. Les trois esquisses sont celles de la spec (§32.11) ; la A est codée.
- **Descendre, remonter** (`src/server/services/donjon.ts`, `donjons/marche.ts`) : la phrase dit le pas, le moteur trouve le chemin par les salles connues, s'arrête devant qui n'a pas fait la paix. La page d'un niveau naît à la première descente ; on retrouve ses salles, ses portes, ses morts et ses trêves tels qu'on les a laissés. « Annuler ce tour » remet la scène, donc le niveau.
- **Ce qui vit là** : un groupe qui pense dit d'abord son prix, « j'accepte » fait la paix ; le bruit d'une porte forcée fait venir le plus proche. Un trésor vu se prend une fois, un trésor caché se cherche.
- **Les énigmes** : l'état du mécanisme se garde, l'essai tient en une phrase, une clé doit être dans le sac. Forcer, crocheter, un sort ou l'accord de qui vit là ouvrent aussi. Les indices et, une fois la porte ouverte, sa réponse, vont dans la page du niveau. Au village voisin, on raconte de travers la première porte.
- **L'écran** : la réglette, où aller, ce qui s'use (lumière, rations, heures debout, sac) et le mécanisme, dans l'onglet Plan (`PanneauDuDonjon.tsx`). Les réglages des donjons sous trois préréglages (`ReglagesDesDonjons.tsx`), au départ et en cours de partie.
- **La main du MJ** : le bloc « Donjon » (profondeur, fond, énigme d'une porte). Il vaut même dans un monde à un seul niveau.
- **Corrigé au passage** : « je tire le levier » se lisait comme une attaque ; « la réserve » ne se choisissait pas quand « la réserve du fond » était à portée.

**À savoir.**
- Le sixième réglage, le grand donjon, vient avec V4-360.
- Les éléments d'une énigme se touchent sous la réglette, pas sur le dessin du plan.
- Se perdre sans lumière et bloquer une porte pour dormir (§32.8) seraient des règles nouvelles : non codés.
- Essayé en mémoire et au navigateur sur des écrans isolés ; pas dans une vraie partie.
