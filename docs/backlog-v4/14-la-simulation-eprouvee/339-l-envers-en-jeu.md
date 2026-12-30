# ☑ V4-339 — L'envers en jeu : chercher, être introduit, fréquenter, protéger ou trahir (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce que le personnage et les PNJ font de l'envers d'une ville, et la garantie que rien de caché n'est envoyé (`specs/societes.md` §6.7, §6.9).

**Lignes directrices** (Fable, 30 décembre). **Lire `docs/SECURITE.md` §2 avant tout.**
1. La confiance en quatre crans, par ville et par interdit ; celle du personnage gardée avec sa partie. **S'arrêter et demander** si cela exige un changement de schéma.
2. Les cinq entrées : contact, renom, signe (une facette de connaissance), compétence (DD par degré), hasard. Le cinquième degré se confie, il ne se trouve pas.
3. L'épreuve (liste fermée d'actes) et ce qui fait perdre la confiance.
4. Les six gestes ; le risque par visite lu sur la loi du lieu.
5. La visibilité : un lieu de l'ombre, une appartenance cachée sont au niveau du MJ jusqu'à la découverte ; le bloc « Ville » ne dit que la loi ; la narration reçoit l'envers dans sa part réservée (ADR 0117). **Un test prouve qu'aucune réponse serveur ne porte un envers non découvert.**
6. Trahir laisse une marque qui suit le personnage là où le milieu a des liens.

L'écran est délégué à Sonnet après esquisses.

**Critères d'acceptation**
- [x] Les trois cas du §6.11 se jouent de bout en bout.
- [x] Un personnage qui est du groupe entre autrement qu'un étranger.
- [x] Rien de caché n'est envoyé à qui ne l'a pas découvert (test d'intégration).

**Dépend de.** V4-337 ; V4-273 (la réputation par groupe), V4-47.

**Ce qui a été fait** (30 décembre 2026). Aucune migration : la confiance vit dans l'état de la scène (`scene.milieux`, par personnage), comme la maison du personnage. « Annuler ce tour » la défait donc aussi.
- **La règle** (`src/core/rules/milieux.ts` ; la forme gardée est à part, dans `milieuxEtat.ts`, pour ne pas alourdir le navigateur) : quatre crans par ville et par interdit (inconnu, introduit, éprouvé, de confiance). L'épreuve est tirée d'une liste fermée (porter, payer, se taire, cacher) et reste la même si l'on redemande. Un silence se tient dix jours, une promesse oubliée trente jours coûte un cran, et la pleine confiance demande trente jours et une visite.
- **Les cinq entrées** : un contact qui estime le personnage, le renom (le mauvais ouvre un trafic, le bon une foi), le signe d'un lieu découvert, une compétence au DD du degré (10, 12, 15, 18), le hasard de qui est là. Le cinquième degré ne se trouve pas, il se confie. Qui est du groupe (sa foi, son peuple, sa magie) y entre d'emblée.
- **Ce qu'on ignore ne se devine pas** : un refus, un silence et une absence se disent avec les mêmes mots, et le DD du dernier degré ne se distingue pas d'une recherche ratée.
- **Les gestes** : chercher, se faire présenter, faire ses preuves, fréquenter, protéger (cacher quelqu'un, soudoyer la garde, lui mentir), trahir. Une visite par jour porte un risque, tiré par le serveur d'après le zèle de la garde ; pris, le personnage a une affaire selon la loi du lieu.
- **Trahir** efface l'affaire en cours, ou rapporte une prime. La marque voyage au pas des nouvelles et ferme ce même milieu ailleurs, même aux siens.
- **Rien de caché ne sort** (`src/core/worldgen/enversCache.ts`) : le bloc « Ville » naît réservé au MJ, mais rien ne protégeait l'envers si le MJ le rendait visible. Il est maintenant retiré côté serveur pour toute personne qui n'est pas MJ, sur les trois chemins d'envoi (la page, la fiche joueuse, le partage public). La narration le reçoit à part, avec la consigne de se taire (ADR 0117).
- **L'écran** : la carte « Tes milieux », dans « Ta réputation », sur la forme de « Ta maison ». Aucune esquisse nouvelle, donc rien de délégué.
- **Coût** (`docs/QUOTAS.md`) : aucune requête de plus pour un tour sans milieu ni geste. Se faire présenter lit de une à quatre petites choses ; la carte part avec la réponse de réputation déjà chargée.
- **Limites assumées** : une dissidence, un peuple ou une fuite poursuivis passent par le délit d'évasion, le plus proche des délits existants ; les denrées interdites gardent la recherche du marché noir (V4-88) ; les PNJ ne font pas ces gestes eux-mêmes, l'histoire et la page de la ville le font pour eux (V4-337, V4-338).
- Vérifié : les trois cas du §6.11 joués de bout en bout au niveau du service, base simulée (`milieux.test.ts`) ; l'absence de fuite prouvée sur la vraie base pour la page et la fiche joueuse (`enversCache.integration.test.ts`), le partage public passant par le même filtre, testé à part. Le reste de l'intégration n'a pas été relancé, et rien n'a encore été joué en vraie partie.
