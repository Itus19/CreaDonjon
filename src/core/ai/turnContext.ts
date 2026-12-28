import { ORACLE_FACT_PREFIX, ORACLE_INSTRUCTION } from "../rules/oracle";
import { ROAD_INSTRUCTION } from "../voyage/recit";
import { ragContextPart } from "../rag/chunks";
import { UNTRUSTED_DATA_PREAMBLE, fenceDataOnly as fenceUntrustedData } from "./promptSafety";

/**
 * V3-B3 — Le contexte envoyé au modèle pour narrer un tour solo.
 *
 * Généralise `spikeSoloProposal.buildSpikeNpcContext` (S2/S1, trois PNJ
 * codés en dur) à de vraies données de campagne : la scène, les présents
 * avec leur bande d'attitude nommée, le résultat mécanique du tour, les
 * indices de narration des règles déclenchées, les quêtes actives.
 *
 * **Fonction PURE.** Elle ne lit rien en base — l'appelant (V3-B3, côté
 * service) résout déjà tout : le `known_as` est appliqué, l'attitude est
 * déjà traduite en bande nommée (jamais le nombre), les quêtes sont déjà
 * filtrées par l'audience du joueur. Ce module ne fait que composer et
 * encadrer ; il ne peut donc pas se tromper de viewer, il n'en connaît pas.
 *
 * **Quel contenu est encadré, et lequel ne l'est pas — sans exception, à
 * dessein.** `fenceUntrustedData` (règle absolue 10) protège de la prose
 * qu'un humain — ou un modèle — a écrite : le nom d'un lieu, d'un PNJ, le
 * texte d'une quête, un `narrate_hint` posé sur un déclencheur homebrew,
 * et depuis V3-B4 les dernières narrations elles-mêmes (de la prose de
 * modèle réinjectée, encadrée comme n'importe quelle autre). `facts`/
 * `changes` n'ont besoin d'AUCUN encadrement : ce sont des phrases
 * COMPOSÉES par le serveur à partir de gabarits fixes et de nombres
 * (`turnLoop.ts`/`describeChange`) — B1 l'a déjà posé en principe ("les
 * faits nomment désormais le dé et chaque modificateur... jamais
 * recomposés"). `playerAction` est le texte du joueur lui-même, jamais une
 * donnée du monde. Le test de ce fichier vérifie exactement cette
 * frontière : les cinq premières sont fenced, les trois dernières ne le
 * sont jamais — un sixième champ de "contenu du monde" ajouté ici sans
 * passer par `fenceUntrustedData` casserait ce test.
 *
 * **La consigne « ne répète pas » (V3-B4) reste hors de l'encadrement.**
 * C'est une vraie instruction du système, pas une donnée que le fencing
 * inviterait le modèle à ignorer — la seule ligne de ce fichier qui suit
 * une balise `<donnee>` sans être elle-même encadrée.
 */

export interface TurnContextNpc {
  /** L'id réel de l'entité — jamais inventé, c'est ce qui borne un futur `npc_id` d'outil (même garde-fou que le spike). */
  id: string;
  /** Déjà résolu par `known_as` si le personnage ne connaît pas son vrai nom. */
  name: string;
  /** `null` : aucune attitude suivie pour cette paire — omis plutôt qu'un "neutre" inventé. */
  attitudeLabel: string | null;
  zone: "engaged" | "near" | "far";
  /** V3-C2 — le trait tiré au générateur pour une esquisse (aucune fiche, donc aucune attitude suivie). `undefined` pour un PNJ réel. */
  note?: string;
  /** V3.1-193 — comment l'accorder (`pronounGuidance` de son bloc `character`) ; absent quand rien n'est choisi. */
  pronouns?: string;
  /**
   * Qui est ce PNJ : le premier paragraphe de sa page que la personne qui joue
   * peut lire (« aubergiste du Fanal », « orphelin qui traîne au port »),
   * tronqué. Sans lui, le modèle devine un métier à partir du nom (un client
   * qui propose de servir). Absent d'une page vide ou d'une esquisse.
   */
  description?: string;
  /** V3.2-100 — « tempérament : Dureté forte ; parle : sec » (`npcTemperamentText`), lu sur son bloc `personality` quand le personnage peut le voir. */
  temperament?: string;
  /**
   * V3.2-64 — ce que le personnage a déjà remarqué de lui et que le moteur a
   * retenu (humeur vue, objets découverts, façon de parler entendue,
   * `remarquesSurPnj`) : un fait établi, que la narration ne contredit pas.
   */
  noticed?: string;
}

export interface TurnContextQuest {
  title: string;
  /** Les objectifs NON cochés seulement — ce qui reste à faire, pas l'historique. */
  openObjectives: string[];
  /** V3.2-95 — les mêmes avec leur repère court (« E1 ») pour `quest_step` ; absent : la ligne garde sa forme d'avant. */
  steps?: { token: string; text: string }[];
}

/** V3.2-94 — une quête écrite dans le wiki, pas commencée, dont le donneur est présent : il peut la confier. */
export interface TurnContextOfferableQuest {
  /** L'id du bloc `quest` : ce qui borne l'enum `quest_id` de `quest_offer`. */
  id: string;
  title: string;
  giverName: string;
  objectives: string[];
}

export interface TurnContextPlayer {
  /** Le nom du personnage joué : c'est lui que la narration tutoie. */
  name: string;
  /** Comment l'accorder (« tu es surpris·e »), absent quand rien n'est choisi. */
  pronouns?: string;
  /**
   * V3.2-104 — son apparence, écrite par la personne qui joue : le premier
   * paragraphe lisible de sa description, coupé comme celui d'un PNJ.
   */
  description?: string;
  /**
   * V3.2-104 — ses signes dissimulés (V3.2-81) : l'IA sait ce que sait le MJ
   * (ADR 0117), mais aucun PNJ ne les voit tant qu'il ne les a pas découverts.
   */
  concealedMarks?: string[];
  /** V3.2-100 — « PV 5/12, blessures sérieuses ; états : Empoisonné » (`playerStateText`) : un fait du moteur, que le récit respecte. */
  state?: string;
  /**
   * V3.2-137 — ses penchants d'intimité nommés (`intimacyNarration`), jamais
   * les nombres. Absent quand la facette est vide, quand le réglage « Récit »
   * coupe les scènes intimes, ou quand l'âge adulte n'est pas établi.
   */
  intimacy?: string;
  /**
   * V3.2-170 — ce que la rue montre de lui dans cette ville (« on s'écarte
   * sur ton passage ; on t'appelle « … » »), calculé par le moteur depuis les
   * rumeurs ; absent quand la ville ne sait rien de lui.
   */
  standing?: string;
  /** V3.2-170 — la ville parle assez de lui pour lui donner un surnom (`pc_title`), et ne l'a pas encore fait. */
  nicknameOffer?: boolean;
}

export interface TurnContextInput {
  locationName: string;
  /**
   * V3.2-261 (ADR 0143) — les passages du wiki que la recherche a trouvés pour
   * cette action, déjà filtrés pour le joueur (`searchWikiPassages`), dans
   * l'ordre de pertinence. Bornés ici à `WIKI_PASSAGES_MAX_CHARS`.
   */
  wikiPassages?: string[];
  /**
   * Le personnage joué, que la narration tutoie. Sans lui, le modèle lit son
   * nom dans les faits et le raconte à la troisième personne, comme un PNJ
   * de plus. `null` quand l'entité est introuvable : la consigne du « tu »
   * reste dans le prompt système.
   */
  player: TurnContextPlayer | null;
  /** L'id du PNJ à qui le joueur parle dans ce tour (`npcAddressedBy`), `null` si personne n'est clairement désigné. */
  addressedNpcId: string | null;
  time: { day: number; hour: number; minute: number };
  /** V3.2-59 : la date du monde (« jeudi 14 brumaire 1247 »), quand le calendrier en a une ; `null` : « jour N », comme avant. */
  dateLabel?: string | null;
  lighting: "bright" | "dim" | "dark";
  npcs: TurnContextNpc[];
  quests: TurnContextQuest[];
  /** V3.2-94 — les quêtes du wiki qu'un présent peut confier (`quest_offer`). Contenu du monde : encadré. */
  offerableQuests?: TurnContextOfferableQuest[];
  /** `record.facts` de `TurnOutcome` (V3-B2) — déjà établis, déjà journalisés. */
  facts: string[];
  /** `changes` de `TurnOutcome`. */
  changes: string[];
  /** `hints` de `TurnOutcome` — les `narrate_hint` des règles déclenchées. Contenu du monde (posé par un auteur de règle) : encadré. */
  hints: string[];
  playerAction: string;
  /**
   * V3-B4 — Les *n* dernières narrations, la plus récente en tête. Contenu
   * ENCADRÉ (c'est de la prose déjà produite par un modèle, réinjectée
   * comme donnée de référence) ; la consigne de ne pas la répéter, elle,
   * reste hors de l'encadrement — c'est une VRAIE instruction du système,
   * pas une donnée du monde que le modèle aurait le droit d'ignorer.
   */
  recentNarrations: string[];
  /**
   * V3.2-11 (ADR 0110) — la bourse du personnage joué, composée par le serveur
   * à partir de nombres (« 1 po, 12 pa, 3 pc », « vide ») : comme les faits,
   * jamais encadrée. Absente hors scène.
   */
  purse?: string;
  /**
   * ADR 0117 — ce que seul le MJ sait du lieu et des PNJ présents : les
   * paragraphes de leurs pages que la personne qui joue ne lit pas. Contenu du
   * monde, encadré, À PART de ce que le personnage sait ; la consigne qui le
   * suit interdit de le dire. Absent ou vide : rien de caché.
   */
  secrets?: { name: string; text: string }[];
  /** V3.2-11 — la carte du lieu (« Bière : 4 pc ») : des libellés écrits dans le wiki, donc ENCADRÉS. */
  priceList?: string[];
  /** V3.2-11 — l'ardoise du lieu (« « Bière », 4 pc, due à Mabelle ») : libellés et noms du monde, ENCADRÉS. */
  tab?: string[];
  /**
   * Le premier paragraphe visible de la page du lieu (`premierParagraphe`,
   * déjà filtré pour le joueur). Sans lui, le modèle ne peut rien décrire de
   * vrai et reste dans le vague. Contenu du monde : encadré.
   */
  locationDescription: string | null;
  /**
   * ME-5 — la météo calculée par le moteur (`describeWeatherForAi`) : le
   * temps dehors et ce que le personnage en perçoit là où il est. Un fait du
   * moteur, jamais encadré ; `null` hors scène.
   */
  weather: string | null;
  /**
   * V4-81 — ce qui pousse et vit là, pour une scène dehors (`natureARaconter`),
   * du plus utile au moins utile. Porteur de noms du monde : encadré. Absent
   * dedans, en ville, en mer ou en combat.
   */
  nature?: string[];
  /**
   * V3.2-231 (ADR 0139) — où en est le voyage (`ligneDeRoute`) : calculé par
   * le moteur, mais porteur de noms de la carte, donc encadré ; sa consigne
   * suit hors balise. Absent hors voyage.
   */
  road?: string;
  /**
   * Les dernières actions du joueur AVANT ce tour, de la plus ancienne à la
   * plus récente : le fil de la scène, pour que le modèle sache où elle va.
   * Texte du joueur, comme `playerAction` : jamais encadré.
   */
  recentPlayerActions: string[];
  /**
   * Vrai quand le joueur pose une question (`estQuestionDirecte`) : la
   * réplique du PNJ désigné est alors due. Sinon il peut se taire, faire un
   * geste, et la scène avance sans dialogue forcé.
   */
  addressedIsQuestion: boolean;
  /**
   * V3.2-19 — les lieux voisins (`lieuxVoisins`) que le joueur peut voir : là
   * où la narration peut proposer de l'emmener (`move_to`). Noms du monde :
   * encadrés ; l'id borne l'enum de l'outil.
   */
  moveTargets: { id: string; name: string }[];
  /** V3.2-19 — les pièces connues du lieu (bloc « Pièces » visible, puis esquisses de la scène). Contenu du monde : encadré. */
  rooms: { name: string; description: string }[];
  /** V3.2-19 — la pièce où se trouve le personnage, `null` s'il est dans le lieu sans pièce précise. Encadrée. */
  currentRoom: { name: string; description: string } | null;
  /**
   * V3.2-128 — le plan de l'espace où se trouve le personnage (`planPourLeRecit`) :
   * ses repères, ses sorties et la place des gens. Noms du monde : encadrés ;
   * la consigne qui l'accompagne est hors balise.
   */
  plan?: { reperes: string[]; sorties: string[]; places: string[] };
  /**
   * V3.2-28 — les présents du lieu qui sont dans une AUTRE pièce
   * (`presentsAilleurs`) : nom tel que le joueur le connaît, et leur pièce
   * (`null` : l'espace principal). Le modèle les sait là sans les faire agir
   * dans celle du personnage. Encadrés.
   */
  elsewhere?: { name: string; room: string | null }[];
  /**
   * V3.2-38 — les gens de la ville qui ne sont pas là et dont un présent peut
   * parler (`testimony`), seulement quand le joueur pose une question. Leur
   * libellé (« noble, d'âge mûr ») et leur repère. Encadrés.
   */
  absents?: { id: string; label: string }[];
}

/** Exportes : V3-D4 (`gmQuestionContext.ts`) en est le second consommateur — meme lieu, memes PNJ, memes quetes, pour une question hors du temps de jeu plutot qu'une narration de tour. */
export const LIGHTING_LABELS: Record<TurnContextInput["lighting"], string> = {
  bright: "plein jour",
  dim: "pénombre",
  dark: "obscurité",
};

export const ZONE_LABELS: Record<TurnContextNpc["zone"], string> = {
  engaged: "au contact",
  near: "à portée",
  far: "au loin",
};

/**
 * V3.2-11 — l'argent se règle au moteur, jamais en narration : le PNJ cite les
 * prix qu'on lui donne, peut réclamer ce qui est dû, et ce qu'il propose
 * (rabais, troc) reste de la parole tant qu'aucun échange n'est réglé.
 */
/**
 * V3.2-11, revue le 26 novembre : quand on demande un prix, le PNJ le DIT, lu
 * sur la carte. « L'ardoise dit le prix » sans le prix était une esquive : le
 * mot « ardoise » désignait à la fois la dette et le tableau des prix, et sans
 * carte la consigne ne laissait au modèle que cette dérobade.
 */
export const MONEY_INSTRUCTION =
  "Consigne sur l'argent : ne fixe jamais un prix toi-même. Quand le personnage demande ce que coûte quelque chose, le PNJ dit le prix à voix haute, tel qu'il est sur la carte-du-lieu (« la soupe et le pain, 3 pc »), sans renvoyer à un tableau ou à une ardoise. Ce qui n'est pas sur la carte, le PNJ dit qu'il n'en a pas ou propose ce qui y est. Un PNJ peut réclamer ce que le personnage doit ici (dettes-du-personnage). Un rabais ou un troc qu'un PNJ propose reste une parole : rien n'est payé, donné ni retiré tant que le moteur n'a pas réglé un échange dans les faits.";

/** Le même, quand le lieu n'a pas de carte : aucun prix à citer, donc aucun renvoi à un prix affiché. */
export const MONEY_INSTRUCTION_NO_PRICE_LIST =
  "Consigne sur l'argent : ce lieu n'a pas de carte des prix, et tu ne fixes jamais un prix toi-même. Aucun PNJ ne cite de prix, ni ne renvoie à un tableau, une ardoise ou un prix affiché, et le décor n'en montre aucun (pas de prix effacés ni illisibles : il n'y a rien d'écrit). Si le personnage demande ce que coûte quelque chose, le PNJ répond sans chiffre (« on verra ça à la fin », « ce que tu jugeras juste ») ou dit qu'il ne vend pas cela. Un PNJ peut réclamer ce que le personnage doit ici (dettes-du-personnage). Un rabais ou un troc reste une parole : rien n'est payé, donné ni retiré tant que le moteur n'a pas réglé un échange dans les faits.";

/**
 * La météo tirée (V3-C6) est celle du dehors. Sans cette consigne, la pluie
 * tombait sur une ardoise au milieu d'une salle d'auberge (26 novembre).
 */
/**
 * V3.2-128 — le plan l'emporte sur le récit (ADR 0104 §2) : sans cette
 * consigne, le modèle ouvrait des portes que la pièce n'a pas.
 */
export const PLAN_INSTRUCTION =
  "Consigne sur le plan : plan-de-la-piece dit ce que l'espace où se trouve le personnage contient vraiment. Tu ne décris aucune porte, fenêtre, escalier, trappe ni passage qui ne soit dans ses sorties, et tu places les gens là où il les met. Tu peux évoquer de petits objets du décor (une chope, une bougie) ; si ta narration montre une sortie ou un objet qui n'est pas dans plan-de-la-piece, signale-le dans room_feature : le moteur l'accepte ou le refuse.";

export const WEATHER_INSTRUCTION =
  "Consigne : la météo du lieu est celle du dehors. Quand le personnage est à l'intérieur, elle ne se perçoit que par les fenêtres, le toit, la porte ou les vêtements de ceux qui entrent ; elle ne mouille ni n'abîme rien de ce qui est dedans.";

/**
 * ADR 0117 — en solo, le moteur et l'IA sont les deux moitiés du MJ : l'IA
 * sait ce que le personnage ignore, et s'en sert pour rester cohérente.
 */
export const SECRETS_INSTRUCTION =
  "Consigne : secrets-du-mj est ce que seul le MJ sait ; le personnage joué l'ignore. Sers-t'en pour que les PNJ et le monde agissent de façon cohérente (motifs, gestes, mensonges, hésitations, ce qui se trouve où). N'en écris jamais le contenu, ni dans la narration, ni dans une réplique, ni dans une world_note, sauf ce que les faits établis de ce tour font découvrir au personnage. Un PNJ peut mentir ou se taire pour le cacher.";

/** V3.2-104 — ce que le personnage joué cache sur lui : l'IA le sait, les PNJ non, sauf ce que secrets-du-mj dit qu'ils en savent. */
export const PC_CONCEALED_INSTRUCTION =
  "Consigne : signes-dissimules-du-personnage sont cachés sur le personnage joué (sous un vêtement, un bandage, du maquillage). Aucun PNJ ne les remarque, ne les commente ni n'y réagit, sauf si secrets-du-mj dit qu'il les connaît ou si les faits établis de ce tour les font découvrir. Ne les décris pas comme visibles.";

/** Les PNJ restent ce que leur page dit qu'ils sont : c'est ce qui empêche un client d'offrir de servir. */
export const NPC_ROLE_INSTRUCTION =
  "Consigne : chaque PNJ agit selon ce que pnjs-presents dit de lui. Seul le personnel du lieu sert, encaisse ou loue une chambre. Un PNJ dont rien n'est dit n'est pas du personnel : n'invente pas son métier.";

/**
 * V3.2-94 (ADR 0128) — une tâche confiée dans le récit devient une quête que
 * le moteur valide et chiffre. L'IA ne fixe jamais la récompense.
 */
export const QUEST_INSTRUCTION =
  "Consigne sur les quêtes : quand un PNJ présent confie au personnage une vraie tâche (retrouver, livrer, escorter, enquêter), propose-la dans new_quest : son donneur, un titre court, une à cinq étapes concrètes et l'enjeu. Si c'est une quête de quetes-a-confier, utilise quest_offer avec son id au lieu de new_quest. Le PNJ ne cite jamais de somme ni de récompense chiffrée : le moteur la fixe et l'affiche. La quête attend ensuite la réponse du joueur : ne raconte pas qu'il l'a acceptée.";

/** V4-81 — un modèle ne sait pas ce qui pousse dans une taïga en automne : le moteur le dit, il n'y ajoute rien. */
export const NATURE_INSTRUCTION =
  "Glisse un de ces détails quand la scène s'y prête, sans le répéter d'un récit à l'autre. Ne nomme aucune autre plante ni aucun autre animal sauvage que ceux donnés ; une plante que le personnage ne sait pas nommer reste décrite, jamais nommée.";

/** V3.2-100 — sans elle, le récit disait le personnage « frais et dispos » à 2 PV. */
/** V3.2-170 — la réaction de la rue vient du moteur ; la narration la montre parfois, sans la changer. */
export const STANDING_INSTRUCTION =
  "La-rue dit comment les passants de cette ville réagissent au personnage, d'après ce qu'on raconte de lui (calculé par le moteur). Montre-le de temps en temps, par un détail, sans le répéter à chaque tour ni le contredire ; un surnom cité, les gens qui ont entendu parler de lui l'emploient.";
export const NICKNAME_INSTRUCTION =
  "La ville parle assez de lui pour lui donner un surnom : si la scène s'y prête (une foule, une taverne), tu peux le lui faire entendre et le proposer dans pc_title, tiré de ce qu'on raconte de lui (la nature de l'acte). Le moteur décide s'il est retenu.";

export const PLAYER_STATE_INSTRUCTION =
  "Consigne : la narration respecte l'état du personnage joué. Blessé, il souffre et peine ; un état (empoisonné, à terre, épuisé…) se voit dans ses gestes. Ne change jamais ses PV ni ses états : seul le moteur le fait, dans les faits établis.";

/** V3.2-137 — les penchants d'intimité du personnage joué teintent son ressenti, sans décider à sa place. */
export const PC_INTIMACY_INSTRUCTION =
  "Consigne : la ligne Intimité du personnage joué teinte ce que la narration dit de son ressenti devant la nudité, le corps et le désir (trouble ou indifférence, gêne ou aisance). Elle ne lui prête jamais un acte, une parole ni un choix que la personne qui joue n'a pas écrits.";

/** V3.2-95 — une étape cochée par le récit passe d'abord par le moteur. */
export const QUEST_STEP_INSTRUCTION =
  "Consigne sur les étapes : quand ta narration montre le personnage accomplir une étape de quetes-en-cours, donne son repère dans quest_step (une par tour). Le moteur vérifie (l'objet dans le sac, le PNJ mort, le lieu atteint) et peut refuser : ne raconte pas que la quête est terminée ni qu'une récompense est remise, le moteur le dira au tour suivant.";

export function npcLine(npc: TurnContextNpc): string {
  const attitude = npc.attitudeLabel ?? "attitude inconnue";
  const note = npc.note ? `, ${npc.note}` : "";
  const pronoms = npc.pronouns ? `, pronoms : ${npc.pronouns}` : "";
  const qui = npc.description ? ` — ${npc.description}` : "";
  const temperament = npc.temperament ? ` (${npc.temperament})` : "";
  const remarque = npc.noticed ? ` [déjà remarqué, fait établi : ${npc.noticed}]` : "";
  return `- ${npc.name} (id: ${npc.id}) — ${ZONE_LABELS[npc.zone]}, ${attitude}${note}${pronoms}${qui}${temperament}${remarque}`;
}

export function questLine(quest: TurnContextQuest): string {
  if (quest.steps && quest.steps.length > 0) return `- ${quest.title} : ${quest.steps.map((e) => `[${e.token}] ${e.text}`).join(" ; ")}`;
  if (quest.openObjectives.length === 0) return `- ${quest.title}`;
  return `- ${quest.title} : ${quest.openObjectives.join(" ; ")}`;
}

/** V3.2-261 — environ 400 jetons : de quoi rappeler trois à cinq passages sans noyer la scène. */
export const WIKI_PASSAGES_MAX_CHARS = 1500;

export const WIKI_PASSAGES_INSTRUCTION =
  "Consigne : wiki-pertinent rappelle ce que le personnage sait déjà du monde, en lien avec son action. Reste cohérent avec ces passages, ne les contredis pas et ne les récite pas.";

function wikiPart(passages: string[] | undefined): string | null {
  const part = passages && passages.length > 0 ? ragContextPart(passages, WIKI_PASSAGES_MAX_CHARS, fenceUntrustedData) : null;
  return part ? `${part}\n\n${WIKI_PASSAGES_INSTRUCTION}` : null;
}

/**
 * Assemble le contexte d'un tour solo, prêt à poser en message `user`
 * derrière `AiProvider` (`src/server/ai/soloNarration.ts`, V3-B2).
 */
export function buildTurnContext(input: TurnContextInput): string {
  const jour = input.dateLabel ?? `jour ${input.time.day}`;
  const locationText = `${input.locationName} — ${jour}, ${String(input.time.hour).padStart(2, "0")}h${String(input.time.minute).padStart(2, "0")} — ${LIGHTING_LABELS[input.lighting]}`;
  const addressed = input.addressedNpcId && input.npcs.some((n) => n.id === input.addressedNpcId) ? input.addressedNpcId : null;

  const parts: (string | null)[] = [
    fenceUntrustedData("lieu", locationText),
    // ME-5 : un fait calculé par le moteur, hors balise ; la consigne générale de V3.2-41 suit.
    input.weather ? `Météo (calculée par le moteur, ne la change pas) :\n${input.weather}\n\n${WEATHER_INSTRUCTION}` : null,
    // V3.2-231 : la route, calculée par le moteur ; elle porte des noms de la carte, donc encadrée. Sa consigne, hors balise.
    input.road ? `${fenceUntrustedData("en-route", input.road)}\n\n${ROAD_INSTRUCTION}` : null,
    (input.nature?.length ?? 0) > 0 ? `${fenceUntrustedData("nature-alentour", (input.nature ?? []).map((n) => `- ${n}`).join("\n"))}\n\nConsigne : ${NATURE_INSTRUCTION}` : null,
    input.locationDescription ? fenceUntrustedData("description-du-lieu", input.locationDescription) : null,
    wikiPart(input.wikiPassages),
    input.player
      ? fenceUntrustedData(
          "personnage-joue",
          `${input.player.name}${input.player.pronouns ? ` (pronoms : ${input.player.pronouns})` : ""}${input.player.description ? `\nApparence : ${input.player.description}` : ""}${input.player.state ? `\nÉtat : ${input.player.state}` : ""}${input.player.intimacy ? `\nIntimité : ${input.player.intimacy}` : ""}`
        )
      : null,
    // V3.2-137 : la consigne d'intimité, hors balise, seulement quand la ligne existe.
    input.player?.intimacy ? PC_INTIMACY_INSTRUCTION : null,
    // V3.2-104 : ses signes dissimulés, à part, et la consigne (une vraie instruction) hors balise.
    (input.player?.concealedMarks?.length ?? 0) > 0
      ? `${fenceUntrustedData("signes-dissimules-du-personnage", (input.player?.concealedMarks ?? []).map((m) => `- ${m}`).join("\n"))}\n\n${PC_CONCEALED_INSTRUCTION}`
      : null,
    // V3.2-170 : ce que la rue montre, dans sa balise (le surnom est né d'une proposition), la consigne hors balise.
    input.player?.standing ? `${fenceUntrustedData("la-rue", input.player.standing)}\n\n${input.player.nicknameOffer ? `${STANDING_INSTRUCTION} ${NICKNAME_INSTRUCTION}` : STANDING_INSTRUCTION}` : null,
    // V3.2-100 : l'état vient du moteur (un état peut être écrit à la main : il reste dans la balise) ; la consigne, hors balise.
    input.player?.state ? PLAYER_STATE_INSTRUCTION : null,
    input.currentRoom
      ? fenceUntrustedData("piece-actuelle", `${input.currentRoom.name}${input.currentRoom.description ? ` — ${input.currentRoom.description}` : ""}`)
      : null,
    input.plan
      ? `${fenceUntrustedData(
          "plan-de-la-piece",
          [
            `Repères : ${input.plan.reperes.length > 0 ? input.plan.reperes.join(", ") : "aucun meuble"}`,
            `Sorties : ${input.plan.sorties.join(" ; ")}`,
            ...input.plan.places.map((p) => `- ${p}`),
          ].join("\n")
        )}\n\n${PLAN_INSTRUCTION}`
      : null,
    input.rooms.length > 0 ? fenceUntrustedData("pieces-du-lieu", input.rooms.map((r) => `- ${r.name}${r.description ? ` : ${r.description}` : ""}`).join("\n")) : null,
    input.moveTargets.length > 0 ? fenceUntrustedData("lieux-accessibles", input.moveTargets.map((l) => `- ${l.name} (id: ${l.id})`).join("\n")) : null,
    input.npcs.length > 0 ? fenceUntrustedData("pnjs-presents", input.npcs.map(npcLine).join("\n")) : null,
    input.npcs.length > 0 ? NPC_ROLE_INSTRUCTION : null,
    (input.secrets?.length ?? 0) > 0
      ? `${fenceUntrustedData("secrets-du-mj", (input.secrets ?? []).map((x) => `- ${x.name} : ${x.text}`).join("\n"))}\n\n${SECRETS_INSTRUCTION}`
      : null,
    // V3.2-28 : qui est ailleurs dans le lieu, et une vraie consigne (hors balise) sur ce qu'on en fait.
    (input.elsewhere?.length ?? 0) > 0
      ? `${fenceUntrustedData("ailleurs-dans-le-lieu", (input.elsewhere ?? []).map((e) => `- ${e.name} (${e.room ?? "espace principal du lieu"})`).join("\n"))}\n\nConsigne : les personnes d'ailleurs-dans-le-lieu ne sont pas avec le personnage. Il peut les entendre de loin ou les retrouver en changeant de pièce, mais elles ne parlent ni n'agissent à côté de lui.`
      : null,
    (input.absents?.length ?? 0) > 0
      ? `${fenceUntrustedData("absents-de-la-ville", (input.absents ?? []).map((a) => `- ${a.label} (id: ${a.id})`).join("\n"))}\n\nConsigne : si un PNJ présent parle de l'une de ces personnes (où la trouver, ce qu'elle fait), remplis testimony. Il ne dit que ce que sa place lui permet de savoir, et il peut se tromper.`
      : null,
    input.npcs.length === 0 && (input.currentRoom !== null || (input.elsewhere?.length ?? 0) > 0)
      ? "Consigne : personne d'autre n'est avec le personnage là où il se trouve. N'y fais apparaître personne, sauf si le joueur fait venir quelqu'un."
      : null,
    input.quests.length > 0 ? fenceUntrustedData("quetes-en-cours", input.quests.map(questLine).join("\n")) : null,
    input.quests.some((q) => (q.steps?.length ?? 0) > 0) ? QUEST_STEP_INSTRUCTION : null,
    (input.offerableQuests?.length ?? 0) > 0
      ? fenceUntrustedData(
          "quetes-a-confier",
          (input.offerableQuests ?? []).map((q) => `- ${q.title} (id: ${q.id}), confiée par ${q.giverName}${q.objectives.length > 0 ? ` : ${q.objectives.join(" ; ")}` : ""}`).join("\n")
        )
      : null,
    input.npcs.length > 0 ? QUEST_INSTRUCTION : null,
    input.hints.length > 0 ? fenceUntrustedData("indices-de-narration", input.hints.join("\n")) : null,
    // V3.2-11 : ce que la personne a et doit, et ce que le lieu vend. La
    // consigne qui suit est une vraie instruction du système, hors balise.
    input.priceList && input.priceList.length > 0 ? fenceUntrustedData("carte-du-lieu", input.priceList.join("\n")) : null,
    input.purse ? `Bourse du personnage joué : ${input.purse}` : null,
    input.tab && input.tab.length > 0 ? fenceUntrustedData("dettes-du-personnage", input.tab.join("\n")) : null,
    (input.priceList?.length ?? 0) > 0 ? MONEY_INSTRUCTION : input.purse !== undefined || (input.tab?.length ?? 0) > 0 ? MONEY_INSTRUCTION_NO_PRICE_LIST : null,
    // V3-B4 : la prose vient dans l'encadrement (c'est de la donnee de
    // reference, deja produite par un modele), la consigne reste DEHORS —
    // une vraie instruction du systeme, jamais quelque chose que le modele
    // aurait le droit d'ignorer comme "contenu du monde".
    input.recentNarrations.length > 0
      ? `${fenceUntrustedData("dernieres-narrations", input.recentNarrations.map((n, i) => `${i + 1}. ${n}`).join("\n"))}\n\nConsigne : ne répète pas ces phrases ni leurs formulations dans ta nouvelle narration.`
      : null,
    input.recentPlayerActions.length > 0
      ? `Les actions précédentes du joueur dans cette scène, de la plus ancienne à la plus récente :\n${input.recentPlayerActions.map((a) => `- ${a}`).join("\n")}`
      : null,
    `Faits établis de ce tour :\n${input.facts.length > 0 ? input.facts.map((f) => `- ${f}`).join("\n") : "(aucun)"}`,
    // V3.2-101 (ADR 0125) : un oracle a tranché ; la consigne une seule fois, hors des faits.
    input.facts.some((f) => f.startsWith(ORACLE_FACT_PREFIX)) ? ORACLE_INSTRUCTION : null,
    input.changes.length > 0 ? `Changements :\n${input.changes.map((c) => `- ${c}`).join("\n")}` : null,
    `Action du joueur : ${input.playerAction}`,
    // L'id, jamais le nom : un nom est du contenu du monde, il reste dans sa
    // balise ; cette ligne-ci est une vraie consigne du système.
    addressed && input.addressedIsQuestion
      ? `Consigne : le joueur parle au PNJ d'id ${addressed} et lui pose une question. Ce PNJ lui répond dans npc_reaction (npc_id = ${addressed}), au discours direct, avec ses propres mots.`
      : null,
    addressed && !input.addressedIsQuestion
      ? `Consigne : le joueur parle au PNJ d'id ${addressed}. Fais-le parler (npc_reaction, npc_id = ${addressed}) seulement si sa parole apporte quelque chose ; sinon un geste ou un silence suffit, et la scène avance.`
      : null,
  ];

  const texte = parts.filter((p): p is string => p !== null);
  // V3.2-102 : la consigne de la règle 10 une seule fois, en tête, plutôt que dans chaque balise.
  return [UNTRUSTED_DATA_PREAMBLE, ...texte].join("\n\n");
}
