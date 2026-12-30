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

## Ce qui a été fait

### Lot 1 — la scène (30 décembre 2026)

665 tournures ajoutées à `src/i18n/plume/sceneFr.ts` : 63 lots complétés (toujours **à la fin** du lot, pour que les identifiants `lot:rang` déjà mémorisés restent justes) et 12 lots neufs, qui disent le même geste selon l'heure (`geste-aube`, `geste-air-soir`…). Les situations nées de V4-306 (l'arrivée et son heure, le compte des gens et un geste, la venue et un geste) sont complétées aussi. Aucune tournure ne nomme un objet, un bruit ou une odeur que le moteur n'a pas décidé, ni une cause (« mais », « car ») ; le vérificateur passe. Le test doré de la scène a été relevé, comme son en-tête le prévoit.

Banc de lecture (`npm run plume:banc`, 12 000 tours, soit 300 heures), sur master après V4-306 :

| Mesure | Avant | Après | Cible |
|---|---|---|---|
| Moules de phrase | 1 478 | 2 152 | |
| Situations sous leur cible | 289 sur 291 | 225 sur 303 | 0 |
| Situation fréquente la plus pauvre | 6 moules | 40 moules | 40 |
| Phrase relue à moins de 20 tours | 451 sur 19 824 | 160 sur 20 132 | jamais |
| Phrase relue au mot près en dix heures | 20,2 % | 9,7 % | moins de 5 % |
| Même moule relu en dix heures | 76 à 78 % | 65 à 70 % | |
| Temps d'un tour | 0,12 ms | 0,11 ms | moins de 5 ms |

**Ce qui reste.** Les situations les plus relues sous leur cible sont maintenant toutes des répliques (6 moules pour 12 au niveau courant, 3 par manière de parler) : c'est le lot suivant. D'où viennent les 9,7 % qui restent n'a pas été mesuré phrase par phrase ; deux pistes à vérifier au lot suivant : les phrases sans case (l'heure, le temps qu'il fait), qui se relisent vite dans un lieu où l'on reste dix heures, et le petit nombre de gestes par métier.

**Relecture de l'auteur** : à faire sur la page de lecture, lot 1.
