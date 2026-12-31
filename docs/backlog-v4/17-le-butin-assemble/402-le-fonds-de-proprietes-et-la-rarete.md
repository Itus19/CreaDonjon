# ☐ V4-402 — Un objet porte des propriétés tirées d'un fonds, et sa rareté s'en déduit · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Il n'existe que les 262 fiches du Manuel. Une fois le ticket fait, un fonds fermé de propriétés (enchantements et défauts) se pose sur un objet assemblé, chacune avec un poids, et la rareté se calcule.

**À faire.**
- `data/butin/proprietes.json` et son schéma (spec §5) : famille, étiquettes, intention, élément, attache, condition, poids en formule, effets en briques existantes. Un premier fonds de 60 propriétés et 9 défauts au moins, toutes jouées par le moteur.
- `rareteDe`, `capaciteEmployee`, le refus de deux propriétés d'une même famille, l'accord de la matière (spec §6).
- Le banc de calibrage : réécrire les objets magiques du SRD dans le fonds et mesurer la part dont la rareté calculée retombe sur la rareté écrite ; régler les poids.
- Signaler toute propriété qui demanderait une brique nouvelle au lieu de l'écrire en texte.
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Chaque propriété du fonds a des effets que `objetAssemble` rend, et aucune n'est du texte seul (test).
- [ ] Arme +1 : 3 points, peu commune ; Langue de feu : rare ; Marque du givre : très rare (test).
- [ ] 80 % au moins des objets du SRD réécrits retombent sur leur rareté ; les écarts sont listés dans le ticket.
- [ ] Un objet ne dépasse jamais sa capacité, sauf éveil (test de propriété sur mille tirages).

**Dépend de.** V4-401.

**Ce qui a été fait** (à remplir à la clôture).
