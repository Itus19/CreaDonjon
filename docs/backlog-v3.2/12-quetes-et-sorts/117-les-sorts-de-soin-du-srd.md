# ☑ V3.2-117 — Les sorts de soin du SRD se jouent · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Trouvé en faisant V3.2-96 (29 novembre) : `scripts/ingest-srd.ts` lit `damage_at_slot_level` et `damage_at_character_level`, mais pas `heal_at_slot_level`. Les sorts de soin du SRD (Soins, Mot de guérison, Soins de groupe…) n'ont donc pas de bloc `effects` : en solo, ils se lancent comme « effet laissé au récit », sans PV rendus.

- L'import lit `heal_at_slot_level` et écrit la formule du soin au niveau de base dans `effects` (sans type de dégâts : `spellGenre` y reconnaît un soin), avec la montée par niveau d'emplacement comme pour les dégâts. Le modificateur de caractéristique d'incantation (`+ MOD` dans la donnée source) passe par le parser fermé, comme les autres formules.
- Réimporter le SRD en ligne selon la méthode habituelle de l'import (voir `docs/QUOTAS.md` pour ce que ça coûte).

**Critères d'acceptation**
- [x] Test de l'import : Soins donne une formule de soin au niveau 1, plus forte à un emplacement de niveau 3.
- [ ] En solo, « je lance Soins sur Mira » rend des PV, et soigne quelqu'un à 0 PV. *Après la réimportation du SRD en ligne.*

*Fait le 29 novembre.* `srdHealing` (`srdMapping.ts`) lit `heal_at_slot_level` ; le « MOD » de la source devient la variable `{spell_mod}`, que `castSpell` remplit avec le modificateur de la caractéristique d'incantation (`resolveDamageRoll` reçoit ses variables). Points de vie temporaires (Simulacre de vie) et maximum augmenté (Aide) ne sont pas des soins : ils restent au récit. Le soin vaut aussi pour la fiche jouable de la table, qui lance par `castSpell`. Reste : réimporter le SRD en ligne.

**Sous-tâches Haiku** : vérifications.
