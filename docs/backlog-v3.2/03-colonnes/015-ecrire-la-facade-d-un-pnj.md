# ☑ V3.2-15 — Écrire la façade d'un PNJ, et la faire jouer au narrateur · `M` · **avec** modèle IA — **codé le 5 décembre ; reste à vérifier avec le modèle local**

Thème : [03-colonnes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Suite de V3.2-13 (ADR 0111).** Les colonnes existent et l'écran les lit ; rien ne les écrit encore.

**À faire.**
- **Le rejeu** reconstruit `shown_axes` à partir de `attitude_events.shown_deltas`, avec le même amortissement que `axes` (`src/core/psyche/apply.ts`). Une façade remise à « ce qu'il ressent » repasse `shown_axes` à NULL.
- **Le MJ** pose ou corrige une façade depuis le bloc `relationship` (un second curseur « ce qu'il laisse voir », replié par défaut), ce qui écrit un `attitude_event` d'origine `gm`.
- **L'IA** propose une façade par `ai_proposals` (règle 9), validée par Zod puis par le moteur, avec les seuils de signalement des vraies attitudes.
- **Le narrateur** reçoit la vérité ET la façade, sous une consigne explicite : narrer seulement ce que le PNJ laisse voir, laisser filtrer au plus un indice (règle 11, même discipline que `known_as`).

**Critères d'acceptation**
- [x] Rejouer le journal reconstruit exactement `axes` et `shown_axes` (`src/core/psyche/attitudeFacade.test.ts`).
- [ ] Un PNJ qui hait le personnage mais feint l'amitié : la bande affiche « amical », le narrateur le décrit aimable, le contexte du modèle porte les deux sous la consigne. *(la consigne est testée, `consigneFacade` ; le récit se vérifie avec le modèle local)*
- [x] Aucune valeur ressentie dans une réponse envoyée à l'écran de la personne qui joue : la scène n'envoie que des bandes perçues (déjà le cas), la route `attitudes/[targetId]` ne rend plus que les axes, les listes de souvenirs ne portent pas `shown_deltas`, et le tiroir des conséquences n'affiche jamais une façade.

**Réalisé.** `src/core/psyche/attitudeFacade.ts` : `shown_deltas` porte des axes et peut-être `reset: true` ; poser une façade exacte s'écrit `{ reset: true, axe: valeur }`, ce qui garde le rejeu juste sans delta calculé à rebours. Un seul pas, `appliquerSouvenir`, sert l'écriture (`addAttitudeEvent`) et le rejeu (`rejouerAttitude`).
- **Le MJ** : dans le bloc Relation, une section repliée « Ce qu'il laisse voir », les mêmes fils réglés sur la façade, et « Montrer ce qu'il ressent » pour la lever (route `attitude-facade`, MJ du monde seul, origine `gm`).
- **L'IA** : `npc_facade` dans la sortie du tour (un axe, une bande ou `felt`, jamais un nombre). Le moteur (`proposerFacade`) vérifie un présent réel, refuse ce qui ne change rien, pose le milieu de la bande, signale deux crans ou plus ; tout passe par `ai_proposals` (`set_attitude`, migration `20261205120000_facade_proposee.sql`). « Annuler ce tour » remet la façade d'avant par un souvenir de plus.
- **Le narrateur** : le mot d'attitude d'un présent dit ce qu'il laisse voir ; quand une façade change la bande, ses secrets du MJ portent les deux mots et la consigne. Les attitudes des présents se lisent en une requête au lieu d'une par présent.

**Écarts.** Le plafond d'attirance de V3.2-65 s'applique après le pas : un journal où ce plafond a mordu ne se rejoue pas exactement sur cet axe (antérieur à ce ticket).
