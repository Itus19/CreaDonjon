# ☑ V3.2-174 — Un ton préréglé pour chaque contenu mature · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Dans « Les contenus matures » (écran « Nouvelle partie » et volet « Réglages »), seules les scènes intimes ont un champ de style, et il faut savoir quoi y écrire pour obtenir une narration détaillée. L'auteur (7 décembre, en relançant une partie solo) demande une présélection du genre « romancé » ou « cru ». Une fois le ticket fait, chacun des trois contenus allumés propose un ton, **Pudique, Romancé ou Cru**, qui envoie à l'IA une consigne écrite d'avance, plus un champ libre pour l'affiner. « Cru » doit être le plus détaillé possible.

**À faire.**
- `src/core/campaigns/recit.ts` : `MATURE_TONES` (`modest`, `romantic`, `raw`), et par contenu un ton (`ton_intime`, `ton_violence`, `ton_durs`, romancé d'office) et des précisions (`style_intime` existant, `style_violence`, `style_durs`). Lecture tolérante : une partie d'avant lit « romancé » et garde son style des scènes intimes. Écriture par `zRecitPatch` (règle 4). Aucune migration : tout vit dans `campaigns.table_settings.recit` (jsonb).
- `src/core/ai/narrationPrompt.ts` : une consigne par contenu et par ton ; la section d'un contenu allumé dit ce qui est permis, la consigne du ton, la limite absolue (adultes seulement ; souffrance jamais érotisée ni infligée à un enfant décrit), puis les précisions de la table. Un contenu coupé n'envoie rien, ni ton ni précisions (V3.2-91).
- `components/solo/reglages/ReglagesPartie.tsx` : sous chaque interrupteur allumé, le ton en pastilles radio avec une phrase qui dit ce qu'il fait, et le champ de précisions avec un exemple en filigrane. Le même composant sert au départ et en cours de partie (V3.2-105).
- Libellés dans `messages/fr.json` et `messages/en.json`, en écriture épicène. Planche « Nouvelle partie » du catalogue (`Ecrans.dc.html`).

**Sous-tâches Haiku** : rien (le ticket est petit).

**Critères d'acceptation**
- [x] Chaque ton choisit sa consigne, un seul par contenu, et la limite d'âge reste en ton cru (test de la consigne).
- [x] Les précisions de chacun des trois contenus suivent le ton ; un contenu coupé n'envoie ni ton ni précisions (test de la consigne).
- [x] Un ton illisible retombe sur « romancé » ; une partie d'avant garde son style des scènes intimes ; le schéma d'écriture refuse un ton inconnu (test du réglage).
- [ ] À l'écran : allumer la violence, choisir « Cru », écrire une précision, puis rouvrir le volet « Réglages » en cours de partie : le ton et le texte sont restés.
- [ ] Avec le modèle local : un combat en ton cru est nettement plus détaillé qu'en ton pudique.

**Dépend de.** V3.2-91, V3.2-105.

**Ce qui a été fait.** 7 décembre 2026. Fichiers ci-dessus. Les trois premiers critères sont vérifiés par `src/core/ai/narrationPrompt.test.ts` et `src/core/campaigns/recit.test.ts`. L'interrupteur « Violence crue » s'appelle désormais « Violence » à l'écran, puisque le ton dit à quel point elle est crue ; la clé `violence_crue` ne change pas. Le panneau Récit de « Gestion de campagne » (`RecitPanel`, MJ humain) n'a pas changé : il garde son seul champ de style des scènes intimes. Le résultat dépend aussi du modèle chargé dans LM Studio : certains adoucissent malgré la consigne.
