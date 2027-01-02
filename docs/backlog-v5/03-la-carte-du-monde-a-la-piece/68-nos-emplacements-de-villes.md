# ☑ V5-68 — Nos emplacements de villes : tirés de la terre, plus rien d'Azgaar dans la société · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Choix de l'auteur du 1er janvier 2027 (V5-16, option B) : dans un monde généré, rien de la société ne vient d'Azgaar, pas même l'endroit des villes. Une fois le ticket fait, les emplacements où une ville peut naître sont tirés de la terre par notre règle (`specs/histoire-du-monde.md` §35.11), avec leur nom, leur port et leur région du climat ; les villes que le générateur avait placées ne servent plus.

**À faire.**
- Tests d'abord, dans le noyau : le tirage des emplacements d'après l'attrait et l'écart (§35.11), sans hasard.
- L'import d'une carte générée remplit le monde abstrait avec ces emplacements quand `terreLibre` est posé ; une carte importée par l'auteur ne change pas.
- Le départ de l'histoire (peuples, États, fois) est lu par cellule ; la capitale d'un État est notre emplacement le plus proche de la sienne.
- La géométrie dessinée et les pages des villes suivent.
- Les bancs rejoués sur dix cartes du générateur ; écarts dits.

**Lignes directrices (Fable, V5-16).** À lire d'abord : `specs/histoire-du-monde.md` §35.3, §35.4, §35.11, §34.3 à §34.5 ; ADR 0227 point 9 ; ADR 0214.

*Ordre de travail.*
1. **Le tirage**, pur, dans `worldgen/terreDeLaCarte.ts` (V5-17 y a mis les champs et l'accueil par cellule) : attrait, écart, ordre, exclusions. Le confluent se lit des rivières de la géométrie (une cellule dans deux rivières) ; le havre, du nombre de cellules de mer voisines. Un test sur une petite carte à la main : la meilleure terre au confluent est prise la première, et deux emplacements ne sont jamais plus près que l'écart du second.
2. **Le remplissage** (`azgaar/import.ts`) : avec `terreLibre`, ni `burgs` ni emplacements libres d'Azgaar. Chaque emplacement reçoit `e-<cellule>`, biome, climat (`climatDe`), `river`, `land`, port, région (case de 300 km), et le peuple, l'État et la foi **de sa cellule** dans l'export. La capitale d'un État : notre emplacement le plus proche de son bourg capitale ; un État dont aucune cellule ne porte d'emplacement n'existe pas au départ. Les volcans et les ressources : §35.11.
3. **Les deux sortes d'emplacements.** Le monde abstrait distingue `sites` (avec une population de carte) et `freeSites`. Le plus simple : les capitales de départ en `sites`, tout le reste en `freeSites`, puisque c'est déjà « un endroit où l'on peut fonder ». Vérifier que `planPopulation` (`sim/population.ts`) ouvre alors les fondations sur toute l'histoire, les meilleures terres d'abord, et non « avant la convergence » seulement. **Si cela demande de changer la forme du monde abstrait au-delà de champs facultatifs, s'arrêter et demander.**
4. **Les noms** : la langue du peuple de la cellule (`langue.ts`, §16), graine du monde et cellule ; jamais deux fois le même nom dans un monde.
5. **La géométrie et les pages** : `azgaarToMapGeometry` place nos emplacements ; l'aperçu de « Nouvelle partie » ne montre toujours que la terre. Les pages naissent du présent de l'histoire (§34.4), rien à changer si les identifiants suivent.
6. **Le banc** : dix cartes du générateur à 300 et 1 000 ans, `npm run apercu:present` et `npm run apercu:coherence`, et `npm run test:lent`. Régler d'abord l'écart de base (45 km ; 55 km donne un tiers d'emplacements en moins), ensuite seulement les taux. Dire dans ce ticket les fourchettes du §34.5 et du §35.8 mesurées.
7. **Le garde-fou** : au troisième échec, le monde est livré avec les villes de la carte (l'ancien remplissage), et l'écran le dit.

*Repères mesurés sur Anteau* (prototype `carte-routes-et-accueil/prototype-emplacements.mjs`, fichiers du projet, hors dépôt) : 877 emplacements, 215 ports, 304 sur un fleuve, capacité médiane 5 500, neuf villes d'Azgaar sur dix à moins de 45 km d'un des nôtres. Anteau est une carte importée : ces chiffres sont un ordre de grandeur, pas une cible.

*À ne pas faire.* Toucher à une carte importée ou à un monde existant (même test à l'octet près que V5-17). Garder en base autre chose que ce que l'ADR 0227 permet. Inventer un peuplement de départ : partir de rien est une autre décision de l'auteur.

**Critères d'acceptation**
- [x] Dans un monde généré, aucun emplacement, aucun nom de ville et aucun port ne vient des bourgs d'Azgaar (un test le vérifie sur l'export d'essai).
- [x] La même graine rend les mêmes emplacements et la même histoire.
- [x] Sur dix cartes du générateur, les invariants du §34.5 et les trois premières lignes du §35.8 tiennent, ou l'écart est expliqué et accepté par l'auteur.
- [x] Une carte importée et un monde créé avant rendent le même journal, à l'octet près.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

*Le 1er janvier 2027, l'auteur a aussi choisi de partir de rien* (V5-81, juste après ce ticket) : la lecture « par cellule » des peuples, des États et des fois (points 2 et 3) ne vivra que le temps d'un ticket. La faire au plus simple, sans la régler finement.

**Dépend de.** V5-16, V5-17. V5-81 puis V5-18 viennent après.

**Ce qui a été fait** (2 janvier 2027, sans migration).
- **Le tirage** et les liens possibles, de terre et de mer, dans `worldgen/terreDeLaCarte.ts` ; le remplissage du monde dans `worldgen/azgaar/nosEmplacements.ts`. Une carte générée y passe à sa création, et nulle part ailleurs ; au troisième essai raté, elle retrouve ses villes et leur dessin.
- **Écarts aux lignes directrices**, expliqués au §35.11 : tout est `site` (un emplacement libre n'a qu'un lien), les liens possibles et leur tracé arrivent ici plutôt qu'à V5-18, et la mer a nos propres trajets.
- **Réglages** : l'écart de base reste 45 km (55 essayé, sans gain) ; la part des villes dans une capitale passe à 10 %, la borne basse de la plus grande ville à 3.
- **Les bancs** : tableau au §35.11. Huit mondes sur dix tiennent toutes les bornes du premier coup. À la création complète, sept créations sur quarante (300 et 1 000 ans, réglages simples et vifs) retombent encore sur les villes de la carte ; la cause est le départ de l'histoire, que V5-81 remplace.
- **À savoir** : en attendant V5-18, tous les liens possibles existent dès l'an zéro, comme des sentiers.
