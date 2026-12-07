# ☑ V3.2-213 — Un texte qui raconte le début de l'histoire, même quand l'IA se tait · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Après la création du personnage et « Commencer la partie », l'écran solo s'ouvre sur un fil vide : seulement « 2 changements », aucun texte qui pose la scène (signalé par l'auteur, 7 décembre, partie neuve dans Anteau, modèle local). Une fois le ticket fait, le fil commence toujours par une mise en contexte, et l'ouverture peut être redemandée à l'IA.

**Constat.** `ouvrirLaPartie` (V3.2-93) écrit l'ouverture au journal (`rule_application`, source `opening`), puis demande la narration en best-effort. Quand le modèle échoue (fournisseur injoignable, délai, sortie sans récit), rien d'autre ne raconte l'ouverture : le fil n'affiche que les deux faits bruts, repliés en « 2 changements ». L'état de l'IA reste « aucun tour joué », parce qu'il ne reflète que les tours joués depuis l'écran. Et « raconter » refusait l'ouverture : `reconstructTurnForNarration` n'acceptait qu'un jet ou une action.

**À faire.**
- Noyau (`src/core/rules/ouverture.ts`) : chaque accroche reçoit son récit à la deuxième personne, sans accord genré ; `texteDOuverture` compose « Lieu, le matin, vers 8 h. » + l'accroche + « Que fais-tu ? » ; `lireOuverture` relit une ouverture dans le journal, y compris celles écrites avant ce ticket (le lieu se relit dans le premier fait) ; `consigneDOuverture` porte la consigne de narration.
- Journal : l'ouverture garde `location_name` et `after_absence` (V3.2-158).
- Fil (`turnFil.ts`, `Fil.tsx`) : un item `opening` remplace « 2 changements » : « Début de l'histoire », le texte du moteur sous le liseré de la narration, les autres faits (années passées, héritage), et « Raconter l'ouverture » tant qu'aucune narration ne la suit.
- `reconstructTurnForNarration` accepte l'ouverture (sans jet de PNJ) ; la route `.../raconter` la sert.
- Règles 8 et 11 inchangées : le texte du moteur ne contient que des faits fixés par le moteur.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une ouverture sans narration affiche le texte du moteur dans le fil (test `turnFil.test.ts`).
- [x] Une partie ouverte avant ce ticket l'affiche aussi (test `ouverture.test.ts`, `lireOuverture`).
- [x] « Raconter l'ouverture » redemande la narration ; le bouton disparaît une fois racontée (test `turnFil.test.ts` pour `narrated`).
- [x] Récits épicènes, sans « le personnage » (test `ouverture.test.ts`).

**Dépend de.** V3.2-93.

**Ce qui a été fait.** 7 décembre, fil « Afficher le récit d'ouverture de la partie ». Fichiers : `src/core/rules/ouverture.ts`, `src/server/services/ouverture.ts`, `src/server/services/turnFil.ts`, `src/server/ai/soloNarration.ts`, `app/api/solo/tour/[eventId]/raconter/route.ts`, `components/solo/Fil.tsx`, `components/solo/SoloScreen.tsx`, `lib/solo/types.ts`. Reste : comprendre pourquoi le modèle local n'a pas raconté l'ouverture de l'auteur ; le bouton en montre désormais la raison dans l'état de l'IA.
