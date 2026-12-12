# ☑ V4-167 — Le druide complet, niveaux 1 à 20, Cercle de la Terre compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Huitième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134), l'occultiste (V4-136), le paladin (V4-146) et le barde (V4-145). Le relevé du 12 décembre donne 4 aptitudes jouables sur 18 (`docs/couverture-srd.md`, « Druide ») ; Forme sauvage et Compagnon sauvage sont partielles. Une fois le ticket fait, un druide du Cercle de la Terre se joue du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi le druide maintenant.** Ordre de l'auteur (10 décembre) : roublard, paladin, barde, guerrier, druide ; les quatre premiers sont faits ou en cours de fusion.

**Le cœur : la Forme sauvage devient mécanique.** Aujourd'hui la forme n'est qu'une étiquette sur la ligne de combat (`combat_participants.form`) : la fiche du druide ne change pas, il attaque toujours avec ses armes. Règles 2024 à jouer :
- **Formes connues** : 4 (niveau 2), 6 (4), 8 (8), des Bêtes de FP 1/4 au plus (niveau 2), 1/2 (4), 1 (8) ; pas de vitesse de vol avant le niveau 8 ; une forme échangée par repos long.
- **Le profil** : CA, vitesses, FOR, DEX, CON, sens et attaques de la bête ; le druide garde ses PV, INT, SAG, CHA, ses aptitudes, ses maîtrises (il prend le meilleur bonus de compétence ou de sauvegarde) ; autant de PV temporaires que son niveau de Druide.
- **Pas de sort** sous forme (sauf Sorts de bête, niveau 18, sans composante matérielle coûteuse) ; une Concentration déjà tenue continue.
- **Durée** : la moitié du niveau de Druide, en heures ; **fin** à l'action Bonus, à l'état Neutralisé, à la mort.

**Les autres règles qui manquent**, d'après le relevé :
- **Druidique** (1) : la langue et Communication avec les animaux toujours préparé.
- **Ordre primitif** (1) : Magicien (un sort mineur de plus, + mod. de Sagesse aux tests d'Arcanes et de Nature, au moins +1) ou Gardien (armes de guerre, armures intermédiaires).
- **Incantation** (1) : jouée en code comme les autres lanceurs (Sagesse, lanceur complet) ; la compter jouée.
- **Compagnon sauvage** (2) : la forme du familier au choix (V4-122) ; il disparaît au repos long.
- **Regain sauvage** (5) : un emplacement contre une utilisation de Forme sauvage (une fois par tour, sans action) ; une utilisation contre un emplacement du 1er niveau (une fois par repos long).
- **Fureur élémentaire** (7) : Incantation surpuissante (+ mod. de Sagesse aux dégâts des sorts mineurs de druide) ou Frappe primitive (une fois par tour, +1d8 froid, feu, foudre ou tonnerre à une attaque à l'arme ou sous forme de Bête qui touche) ; **Fureur élémentaire améliorée** (15) : portée des sorts mineurs +90 m, Frappe primitive à 2d8.
- **Sorts de bête** (18), **Archidruide** (20) : Forme sauvage éternelle (une utilisation rendue à l'Initiative s'il n'en reste aucune), Magicien de la nature (utilisations converties en un emplacement, 2 niveaux par utilisation, une fois par repos long), Longévité (récit).
- **Cercle de la Terre** : Aide de la terre (3 : action Magie, une utilisation de Forme sauvage, sphère de 3 m à 18 m, sauvegarde de Constitution, 2d6 nécrotiques, moitié si réussite, et une créature de la sphère soignée de 2d6 ; 3d6 au niveau 10, 4d6 au niveau 14), Récupération naturelle (6 : un sort du cercle sans emplacement une fois par repos long ; des emplacements rendus au repos court comme la Restauration magique), Protection de la nature (10 : immunité à l'état Empoisonné, résistance selon le terrain choisi), Sanctuaire de la nature (14 : cube de 4,5 m d'arbres spectraux, abri partiel — V4-152 — et la résistance de la Protection pour les alliés dedans).

**À faire.** En solo, la phrase choisit (« je prends la forme du loup », « je mords le garde », « je redeviens moi-même ») ; à la table, **esquisses d'abord** pour chaque geste nouveau, et le choix de l'auteur.

**Critères d'acceptation**
- [x] Le relevé régénéré donne le druide à 18 / 18, ou nomme chaque morceau sorti en ticket.
- [x] Un druide de la Terre de niveau 20 joue un combat solo complet : Forme sauvage (profil, PV temporaires, attaques de la bête, Frappe primitive), retour à sa forme, Aide de la terre, Regain sauvage, Forme sauvage éternelle à l'Initiative, Sorts de bête.
- [x] À la table, un druide en forme attaque avec les attaques de sa bête, selon l'esquisse choisie.
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-122 (formes au choix), V4-133 (Faveur épique), V4-109 (recharge à l'Initiative).

## Ce qui a été fait (12 décembre 2026)

- **Forme sauvage** (ADR 0164) : l'effet `wild-shape-form` nomme sa forme (`form`) ; le profil de la bête se relit à chaque contexte et s'ajoute à la fiche (couche 7 : FOR, DEX, CON, CA, vitesses fixées ; sens, compétences, sauvegardes au meilleur des deux) ; durée de la moitié du niveau de Druide en heures (`amount_formula`) ; forme vérifiée à l'activation (Bête, FP, vol au niveau 8, formes connues) ; fin à l'action Bonus, et vérifiée à la bascule de tour (table) et après le tour des PNJ (solo) pour Neutralisé, 0 PV ou mort (`formeSauvageAuTour.ts`). Pas de sort sous forme, sauf Incantation animale sans composante coûteuse.
- **Attaques de la bête** : armes de forme (`forme:<action>`, `armesDeLaForme`), seules proposées sous forme, au solo (« je mords le garde ») comme au jet ciblé de la table.
- **Solo par la phrase** (`druideSolo.ts`) : « je prends la forme du loup », « je redeviens moi-même » (action Bonus), Regain sauvage dans les deux sens.
- **Fiches** : Druidique (Communication avec les animaux), Ordre primitif (Magicien, Gardien), Compagnon sauvage (forme au choix, fin au seul repos long : `until_rest` + `rest: "long"`), Regain sauvage (`resource.<clé>.left`, clé réservée `spell_slot.<n>`), Fureur élémentaire (Incantation puissante sur `damage.spell.cantrip`, Attaques primitives 1d8 puis 2d8 au 15, ouverte par l'option via `has_feature` `choice:<clé>=<option>`), Archidruide (Forme sauvage immarcescible à l'Initiative, Mage de dame Nature). Incantation et Incantation animale jouées en code.
- **Cercle de la Terre** : Aval de la terre (Sphère, JS Con, nécrotique, puis le soin ouvert par un jeton), Ressourcement (emplacements au repos court comme la Restauration magique ; un lancer gratuit partagé par tous les sorts du cercle, `free_cast.pool` et `from_level`), Protégé de dame Nature (Empoisonné, Résistance selon le terrain : `{choice:<clé>|arid=fire,…}`).
- **À la table** (esquisses 1A et 2A, retenues par l'auteur le 12 décembre) : la rangée des formes connues sur la carte de Forme sauvage (`RangeeFormesSauvages.tsx`, route `actions/wild-shape`, ajout vérifié par `changerFormesConnues`, échange d'une forme après un repos long) ; sous forme, un bandeau « Sous forme de loup » avec « Redevenir soi-même » et les attaques de la bête à la place des armes (`ActionsParticipant.tsx`).
- Au passage : en solo, la fenêtre des dégâts connaît les propriétés de l'arme (`when.wielding` filtre comme à la table).
- **Complété avant la fusion du relevé** (l'auteur a choisi « Compléter d'abord », 12 décembre) :
  - Aval de la terre vise les créatures **choisies** dans la Sphère : `targets.area.chosen` ; l'outil de zone laisse la joueuse décocher, comme le MJ, et le serveur garde ses cibles parmi celles du dedans.
  - Fureur élémentaire améliorée : cible de modificateur `spell_range.cantrip` (+90 m), lue par `porteeDuSortMineur` au lancer d'un sort mineur d'au moins 3 m (vérification de portée et outil de zone). En solo, la portée ne se mesure pas : rien à changer.
  - Archidruide : le corps ne vieillit que d'un an par décennie quand les années passent (`ageDuCorps`, `tirerLesMorts` et `tirerLesNaissances`) ; l'âge au calendrier suit toujours la date de naissance.
  - **Sanctuaire de dame Nature** (second « Compléter d'abord », 12 décembre), sur l'abri de V4-152 (PR 353) : une zone qui dure peut donner des modificateurs à qui elle touche, tant qu'il s'y tient (`zone.modifiers`, figés à la pose avec les choix du lanceur ; `modificateursDesZones`). Le Cube de 4,50 m est l'objet du sort (posé à 36 m, déplacé de 18 m par l'action Bonus « Déplacer le Sanctuaire ») ; le druide et ses alliés dedans ont l'Abri partiel (CA à l'attaque, sauvegardes de Dextérité) et la Résistance de Protégé de dame Nature. Lu par `effetsDesZonesPour` (zonesLecture.ts) dans les auras reçues, l'abri à l'attaque et les défenses aux dégâts d'un PJ ; rien n'est lu sans objet de sort sur le plan.
  - Troisième « Compléter d'abord » : le Sanctuaire tombe comme la Forme sauvage quand le druide est Neutralisé, à 0 PV ou mort (`EFFETS_QUI_TOMBENT_SI_NEUTRALISE`, son Cube quitte le plan) ; en solo, le tour des PNJ applique enfin les défenses du personnage à leurs dégâts typés (Résistance, Immunité, Vulnérabilité, `degatsSelonLesDefenses`), zones comprises.
  - Quatrième « Compléter d'abord » : l'attaque d'un PNJ garde ses parts typées (`AttaquePnjResolue.parts`, gardées dans la pause de réaction) ; chaque part suit la défense du personnage (`degatsParPartsSelonLesDefenses`), un total changé par une réaction se répartissant au prorata.

## Limites

- À la table, « Redevenir soi-même » ne compte pas l'action Bonus sur le compte du tour (le MJ la compte, comme la fin de la Rage).
- La PR qui porte ces compléments contient l'abri de V4-152 (PR 353) : elle se fusionne après elle.
- Mage de dame Nature et Regain sauvage rendent un emplacement **dépensé** du niveau visé ; ils n'en créent pas au-delà du maximum.
- Ressourcement à la table : les emplacements se rendent au repos court du solo (drapeau `arcaneRecovery`, comme la Restauration magique).
