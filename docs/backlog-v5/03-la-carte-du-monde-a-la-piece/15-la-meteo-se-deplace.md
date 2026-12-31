# ☑ V5-15 — La météo se déplace, et la saison ferme des passages · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Chaque ville a son ciel tiré à part : un orage ne passe pas d'une ville à sa voisine, le vent n'a pas de direction (`docs/audit/2026-12-30-generation-de-carte.md` §4.4). Une fois le ticket fait, les fronts glissent sur la carte dans le sens du vent, et l'hiver ferme les cols.

**À faire.**
- Tests d'abord. Les fronts se tirent par région du monde et avancent dans le sens du vent dominant (V5-9) ; chaque lieu lit le front qui passe au-dessus de lui, corrigé par son altitude et son versant. `weatherAt` garde sa forme.
- Le vent a une direction, donnée au récit et à la mer (durée d'une traversée).
- Le voyage lit la saison et le relief : col fermé par la neige, gué fermé par la crue, fleuve gelé qu'on traverse à pied. Ce sont des lectures, pas une couche annuelle.
- Le ciel d'une partie en cours changerait : garder l'ancien tirage pour les parties commencées avant, par une version dans les réglages de la partie.

**Critères d'acceptation**
- [x] Deux villes à moins de 30 km ont presque toujours le même front le même jour, décalé de quelques heures.
- [x] Le versant sous le vent d'une chaîne est plus sec que l'autre sur une année.
- [x] Une partie commencée avant garde son ciel.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-9.

**Ce qui a été fait** (31 décembre 2026, `specs/meteo.md` §13, ADR 0225). Sans migration.
- **Les fronts** : un même motif couvre le monde et avance de 12 km à l'heure dans le sens du vent dominant. Chaque ville garde sa position, ses vents et son versant dans son climat, posés à l'import et à la naissance d'une partie. À 25 km, même temps plus de 93 % des jours. Sous le vent d'une chaîne, 8 % du temps sous la pluie contre 18 % de l'autre côté.
- **Le vent a une direction**, dite par le récit sans IA (deux lots de tournures), le contexte de l'IA et l'en-tête. En mer, il porte ou retient le navire selon le cap.
- **La saison ferme des passages** : col sous la neige, gué en crue d'un sentier, rivière gelée passée à pied. L'itinéraire les évite quand un détour raisonnable existe, le dit au départ, s'arrête devant sinon ; « je force le passage » tente le coup.
- **Une partie commencée avant garde son ciel** : 3 600 relevés sur trois climats, identiques octet pour octet à l'ancien calcul. L'absence de repère tient lieu de version, plutôt qu'un numéro dans les réglages (ADR 0225).
- **Quota** : aucune lecture de plus ; la géométrie se lisait déjà au départ et au changement de cap.

**Limites.** Une carte importée avant V5-9 ne dit pas ses vents : la réimporter. La fonte des neiges ne gonfle pas les rivières. Les seuils (altitude d'un col, pluie d'une crue, effet du vent) sont des choix maison. Pas encore vérifié dans une vraie partie.
