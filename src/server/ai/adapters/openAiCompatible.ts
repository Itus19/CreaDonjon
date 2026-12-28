import "server-only";
import { classerReponseFournisseur, extraireMessageFournisseur } from "@/src/core/ai/providerError";
import { estAdresseLocale } from "@/src/core/ai/providerUrl";
import { AiProviderError, type RaisonDeCoupure, type AiCapabilities, type AiProvider, type AiToolCall, type AiToolDefinition, type CompletionRequest, type CompletionResult } from "../provider";

/**
 * Délai d'un appel (ADR 0103 : « délai court »). Assez pour un gros modèle
 * distant qui raconte un tour, assez court pour qu'un fournisseur pendu ne
 * retienne pas la requête jusqu'à ce que l'hébergeur la coupe.
 */
const DELAI_PAR_DEFAUT_MS = 45_000;

/**
 * V4-18 (ADR 0148, point 7) — en local, une réponse diffusée n'a pas de délai
 * total : un modèle lent mais qui écrit n'est pas en panne. Ce qui l'arrête,
 * c'est le silence. À caler d'après la mesure sur le poste (V4-16).
 */
const SILENCE_LOCAL_MS = 30_000;
/**
 * Avant le premier mot, un modèle local lit tout le contexte sans rien rendre :
 * 1 500 jetons à 20 par seconde font déjà 75 s. Le silence ne se compte donc
 * qu'une fois l'écriture commencée ; d'ici là, cette attente plus longue.
 */
const PREMIER_MOT_LOCAL_MS = 180_000;

/** Taille maximale d'une réponse lue (ADR 0103 : « taille de réponse bornée »). Une narration pèse quelques kilo-octets. */
const TAILLE_MAX_REPONSE = 4 * 1024 * 1024;

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  model: string;
  contextWindow?: number;
  embedDim?: number;
  /** Jeton exigé par le serveur local (LM Studio « Require Authentication ») ; absent : aucun en-tête. Serveur uniquement (règle 1). */
  apiKey?: string;
  /** Délai maximal d'un appel, en millisecondes. */
  timeoutMs?: number;
  /** V4-18 — en local, réponse diffusée : silence toléré une fois l'écriture commencée. */
  silenceMs?: number;
  /** V4-18 — en local, réponse diffusée : attente du premier mot. */
  premierMotMs?: number;
}

/** Un morceau d'une réponse diffusée (`stream: true`, événements `data:`). */
interface OpenAiChatChunk {
  choices?: Array<{ delta?: { content?: string | null }; finish_reason?: string | null }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  error?: unknown;
}

interface OpenAiToolCall {
  function: { name: string; arguments: string };
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string | null; tool_calls?: OpenAiToolCall[] };
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface OpenAiEmbeddingResponse {
  data: Array<{ embedding: number[]; index?: number }>;
}

function parseToolArguments(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (erreur) {
    // Arguments illisibles : `{}` est refuse ensuite par le schema Zod de l'outil.
    console.error("Arguments d'outil illisibles dans la réponse du modèle", erreur);
    return {};
  }
}

/**
 * V3.2-102 — le JSON d'une sortie contrainte. Un modèle de raisonnement peut
 * laisser son `<think>…</think>` dans le contenu, et certains serveurs
 * entourent le JSON d'une clôture Markdown : on les retire avant de lire.
 * `null` si ce n'est toujours pas un objet JSON.
 */
export function parseStructuredContent(contenu: string): Record<string, unknown> | null {
  const nettoye = contenu
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (nettoye === "") return null;
  try {
    const lu: unknown = JSON.parse(nettoye);
    return typeof lu === "object" && lu !== null && !Array.isArray(lu) ? (lu as Record<string, unknown>) : null;
  } catch {
    // catch-attendu : un contenu qui n'est pas du JSON est une sortie invalide, rendue comme telle (aucun appel d'outil).
    return null;
  }
}

/** Le contenu de chaque ligne `data:` d'un flux d'événements, quel que soit le découpage du réseau. */
async function* lignesDeDonnees(corps: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const lecteur = corps.getReader();
  const decodeur = new TextDecoder();
  let tampon = "";
  for (;;) {
    const { done, value } = await lecteur.read();
    tampon += value ? decodeur.decode(value, { stream: true }) : "";
    const lignes = tampon.split("\n");
    // La dernière ligne n'est peut-être pas finie ; au bout du flux, elle l'est.
    tampon = done ? "" : lignes.pop()!;
    for (const ligne of lignes) {
      if (ligne.startsWith("data:")) yield ligne.slice(5).trim();
    }
    if (done) return;
  }
}

/**
 * Adaptateur partage pour Ollama et LM Studio, et pour tout fournisseur
 * distant compatible OpenAI (OpenAI, OpenRouter, Venice — ADR 0103) : tous
 * exposent un point d'acces compatible OpenAI (specs/cible-locale-et-ia.md §3 — "deux
 * implementations seulement a ecrire, le troisieme est l'API distante").
 * Configure par variables d'environnement pour l'instant, pas encore un
 * reglage par monde/utilisateur — un seul fournisseur actif dans ce ticket
 * (V1-F2), la configurabilite par monde n'a pas encore de deuxieme cas
 * concret pour la justifier (meme raisonnement que le formulaire dedie de
 * V1-D4).
 */
export class OpenAiCompatibleProvider implements AiProvider {
  readonly model: string;
  /** V4-26 — l'hôte et le port du serveur local : un seul modèle à la fois y répond. */
  readonly file?: string;
  private readonly baseUrl: string;
  private readonly contextWindow: number;
  private readonly embedDim: number;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;
  private readonly silenceMs: number;
  private readonly premierMotMs: number;
  private readonly isLocal: boolean;
  /** V3.2-272 : ce serveur a refusé les champs qui éteignent la réflexion (400, 422) ; on ne les renvoie plus. */
  private refuseSansReflexion = false;
  /** V4-18 : ce serveur a refusé `stream_options` ; le compte des jetons se fait alors à la main. */
  private refuseCompteDuFlux = false;

  constructor(config: OpenAiCompatibleConfig) {
    this.model = config.model;
    // Une adresse collée avec son chemin final (`…/v1/chat/completions`, erreur
    // fréquente en copiant la doc d'un fournisseur) : on le retire, puisque ce
    // chemin est ajouté à chaque appel.
    this.baseUrl = config.baseUrl.trim().replace(/\/+$/, "").replace(/\/(chat\/completions|embeddings)$/, "");
    this.contextWindow = config.contextWindow ?? 8192;
    this.embedDim = config.embedDim ?? 1024;
    this.apiKey = config.apiKey?.trim() || undefined;
    this.timeoutMs = config.timeoutMs ?? DELAI_PAR_DEFAUT_MS;
    this.silenceMs = config.silenceMs ?? SILENCE_LOCAL_MS;
    this.premierMotMs = config.premierMotMs ?? PREMIER_MOT_LOCAL_MS;
    this.isLocal = estAdresseLocale(this.baseUrl);
    if (this.isLocal) this.file = new URL(this.baseUrl).host;
  }

  private headers(): Record<string, string> {
    return { "Content-Type": "application/json", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) };
  }

  capabilities(): AiCapabilities {
    return { toolCalls: true, contextWindow: this.contextWindow, embedDim: this.embedDim, isLocal: this.isLocal };
  }

  /**
   * Le seul endroit qui appelle le fournisseur. Les gardes de l'ADR 0103 :
   * aucune redirection suivie (une adresse publique pourrait renvoyer vers une
   * adresse privée), un délai (`signal`), une réponse bornée (à la lecture).
   * Toute défaillance devient une `AiProviderError` qui dit pourquoi.
   */
  private async ouvrir(chemin: string, body: unknown, signal: AbortSignal): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${chemin}`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
        redirect: "manual",
        signal,
      });
    } catch (erreur) {
      const delai = erreur instanceof Error && (erreur.name === "TimeoutError" || erreur.name === "AbortError");
      throw new AiProviderError(delai ? "delai" : "echec", `Fournisseur IA (${this.model}) : ${delai ? "délai dépassé" : "injoignable"}`);
    }
    if (!res.ok) {
      const text = res.status >= 300 && res.status < 400 ? "" : await res.text().catch(() => "");
      throw new AiProviderError(
        classerReponseFournisseur(res.status, text),
        `Fournisseur IA (${this.model}) : ${res.status} ${text.slice(0, 300)}`,
        extraireMessageFournisseur(res.status, text),
        res.status,
      );
    }
    return res;
  }

  private async post(chemin: string, body: unknown, ceder?: AbortSignal): Promise<unknown> {
    const delai = AbortSignal.timeout(this.timeoutMs);
    return this.lireJson(await this.ouvrir(chemin, body, ceder ? AbortSignal.any([delai, ceder]) : delai));
  }

  private async lireJson(res: Response): Promise<unknown> {
    const longueur = Number(res.headers.get("content-length") ?? "0");
    if (longueur > TAILLE_MAX_REPONSE) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse trop lourde`);
    const text = await res.text();
    if (text.length > TAILLE_MAX_REPONSE) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse trop lourde`);
    try {
      return JSON.parse(text);
    } catch {
      // catch-attendu : un corps qui n'est pas du JSON est une réponse invalide du fournisseur, dite comme telle.
      throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse illisible`);
    }
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const outil = request.structuredOutput && request.tools?.length === 1 ? request.tools[0] : null;
    // V3.2-102 — en local (LM Studio, Ollama), la réponse est contrainte par
    // le schéma de l'outil : le modèle ne peut plus écrire autre chose qu'un
    // JSON valide. Un fournisseur distant garde l'appel d'outil, qu'il tient
    // bien, et dont le mode strict d'OpenAI refuserait nos champs facultatifs.
    if (outil && this.isLocal) {
      try {
        return await this.completeStructured(request, outil);
      } catch (erreur) {
        // Un serveur trop ancien refuse `response_format` : on reprend en appel d'outil, comme avant ce ticket.
        if (!(erreur instanceof AiProviderError) || (erreur.status !== 400 && erreur.status !== 422)) throw erreur;
        console.error(`Fournisseur IA (${this.model}) : sortie contrainte refusée, reprise en appel d'outil`, erreur.message);
      }
    }
    return this.completeWithTools(request);
  }

  private baseBody(request: CompletionRequest): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
    };
    if (request.maxOutputTokens !== undefined) body.max_tokens = request.maxOutputTokens;
    if (request.temperature !== undefined) body.temperature = request.temperature;
    // V3.2-272 (ADR 0145) — éteindre la réflexion, en local seulement : un
    // fournisseur distant refuserait ces champs inconnus. `chat_template_kwargs`
    // est lu par llama.cpp, vLLM et les gabarits Qwen, Gemma ; `reasoning_effort`
    // par Ollama. LM Studio les ignore selon le modèle (ADR 0145, conséquences).
    if (request.disableThinking && this.isLocal && !this.refuseSansReflexion) {
      body.chat_template_kwargs = { enable_thinking: false };
      body.reasoning_effort = "none";
    }
    return body;
  }

  /**
   * Une complétion. Un serveur qui refuse les champs sans réflexion (400, 422)
   * est rappelé une fois sans eux, et ne les reçoit plus ensuite : le jeu ne
   * perd jamais un tour pour ça.
   */
  private async chat(body: Record<string, unknown>, ceder?: AbortSignal): Promise<OpenAiChatCompletionResponse> {
    try {
      return (await this.post("/chat/completions", body, ceder)) as OpenAiChatCompletionResponse;
    } catch (erreur) {
      const refus = erreur instanceof AiProviderError && (erreur.status === 400 || erreur.status === 422);
      if (!refus || !("chat_template_kwargs" in body)) throw erreur;
      console.error(`Fournisseur IA (${this.model}) : champs sans réflexion refusés, appel repris sans eux`, erreur.message);
      this.refuseSansReflexion = true;
      const sansEux = { ...body };
      delete sansEux.chat_template_kwargs;
      delete sansEux.reasoning_effort;
      return (await this.post("/chat/completions", sansEux, ceder)) as OpenAiChatCompletionResponse;
    }
  }

  /**
   * V4-18 (ADR 0148, point 7) — le texte au fil de l'eau (`stream: true`).
   *
   * Le délai dépend de l'adresse : en local, l'attente du premier mot puis le
   * silence ; à distance, le délai total de toujours. Une coupure après le
   * premier mot garde ce qui est arrivé (`coupe`) ; avant, elle jette.
   */
  async completeEnFlux(request: CompletionRequest, surMorceau: (texte: string) => void): Promise<CompletionResult> {
    const garde = new AbortController();
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const armer = (ms: number) => {
      clearTimeout(minuterie);
      minuterie = setTimeout(() => garde.abort(new DOMException("délai dépassé", "TimeoutError")), ms);
    };
    armer(this.isLocal ? this.premierMotMs : this.timeoutMs);

    let text = "";
    let morceaux = 0;
    let usage: OpenAiChatChunk["usage"] = null;
    const rendre = (coupe?: RaisonDeCoupure): CompletionResult => ({
      text,
      toolCalls: [],
      inputTokens: usage?.prompt_tokens ?? 0,
      // Sans compte du serveur (flux coupé, champ refusé) : un morceau vaut à peu près un jeton.
      outputTokens: usage?.completion_tokens ?? morceaux,
      cachedTokens: 0,
      ...(coupe ? { coupe } : {}),
    });

    try {
      const res = await this.ouvrirFlux(request, garde.signal);
      // Un serveur qui ignore `stream` répond d'un bloc : son texte arrive en un seul morceau.
      if (!res.body || (res.headers.get("content-type") ?? "").includes("application/json")) {
        const data = (await this.lireJson(res)) as OpenAiChatCompletionResponse;
        text = data.choices?.[0]?.message?.content ?? "";
        usage = data.usage ?? null;
        if (text !== "") surMorceau(text);
        return rendre();
      }

      let fini = false;
      let recu = 0;
      for await (const brut of lignesDeDonnees(res.body)) {
        recu += brut.length;
        if (recu > TAILLE_MAX_REPONSE) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse trop lourde`);
        if (brut === "[DONE]") {
          fini = true;
          break;
        }
        let morceau: OpenAiChatChunk;
        try {
          morceau = JSON.parse(brut) as OpenAiChatChunk;
        } catch {
          // catch-attendu : un événement qui n'est pas du JSON est une réponse invalide du fournisseur, dite comme telle.
          throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : flux illisible`);
        }
        if (morceau.error !== undefined) {
          const corps = JSON.stringify(morceau);
          throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : ${corps.slice(0, 300)}`, extraireMessageFournisseur(500, corps));
        }
        if (morceau.usage) usage = morceau.usage;
        const choix = morceau.choices?.[0];
        if (choix?.finish_reason) fini = true;
        // Une réflexion (`reasoning_content`) n'est pas du récit, mais c'est un signe de vie : elle relance le silence.
        if (this.isLocal && choix) armer(this.silenceMs);
        const bout = choix?.delta?.content;
        if (typeof bout === "string" && bout !== "") {
          text += bout;
          morceaux += 1;
          surMorceau(bout);
        }
      }
      if (!fini) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : flux interrompu`);
      return rendre();
    } catch (erreur) {
      const raison: RaisonDeCoupure = garde.signal.aborted ? "delai" : "echec";
      if (text !== "") {
        console.error(`Fournisseur IA (${this.model}) : récit coupé (${raison})`, erreur);
        return rendre(raison);
      }
      if (erreur instanceof AiProviderError) throw erreur;
      throw new AiProviderError(raison, `Fournisseur IA (${this.model}) : ${raison === "delai" ? "délai dépassé" : "flux interrompu"}`);
    } finally {
      clearTimeout(minuterie);
      // Libère la liaison si on s'arrête avant la fin (sans effet sur un flux déjà lu).
      garde.abort();
    }
  }

  /**
   * L'ouverture du flux. Un serveur qui refuse un champ facultatif (400, 422)
   * est rappelé sans lui, comme dans `chat` : d'abord le compte des jetons,
   * puis les champs sans réflexion.
   */
  private async ouvrirFlux(request: CompletionRequest, signal: AbortSignal): Promise<Response> {
    for (;;) {
      const body = this.baseBody(request);
      body.stream = true;
      if (!this.refuseCompteDuFlux) body.stream_options = { include_usage: true };
      try {
        return await this.ouvrir("/chat/completions", body, signal);
      } catch (erreur) {
        if (!(erreur instanceof AiProviderError) || (erreur.status !== 400 && erreur.status !== 422)) throw erreur;
        if (!this.refuseCompteDuFlux) this.refuseCompteDuFlux = true;
        else if ("chat_template_kwargs" in body) this.refuseSansReflexion = true;
        else throw erreur;
        console.error(`Fournisseur IA (${this.model}) : champ facultatif du flux refusé, appel repris sans lui`, erreur.message);
      }
    }
  }

  /** La réponse contrainte par le schéma de l'outil (`response_format: json_schema`), rendue comme un appel de cet outil. */
  private async completeStructured(request: CompletionRequest, outil: AiToolDefinition): Promise<CompletionResult> {
    const body = this.baseBody(request);
    body.response_format = { type: "json_schema", json_schema: { name: outil.name, strict: true, schema: outil.inputSchema } };
    const data = await this.chat(body, request.signal);
    const contenu = data.choices?.[0]?.message?.content ?? "";
    const input = parseStructuredContent(contenu);
    return {
      text: input === null ? contenu : "",
      // Un contenu illisible : aucun appel, et l'appelant le traite comme une sortie invalide (même chemin qu'avant).
      toolCalls: input === null ? [] : [{ name: outil.name, input }],
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      cachedTokens: 0,
    };
  }

  private async completeWithTools(request: CompletionRequest): Promise<CompletionResult> {
    const body = this.baseBody(request);
    if (request.tools && request.tools.length > 0) {
      body.tools = request.tools.map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description, parameters: t.inputSchema },
      }));
      // "auto", pas "required" : verifie contre un vrai modele de raisonnement local
      // (qwen3 distill) que "required" le pousse a ecrire l'appel d'outil en texte
      // brut dans `reasoning_content` au lieu de la reponse structuree `tool_calls`
      // — pire que de le laisser libre. L'absence d'appel d'outil reste geree en
      // echec par l'appelant (meme mecanisme de nouvelle tentative que toute autre
      // proposition invalide, specs/regles-couche.md §5.1).
      body.tool_choice = "auto";
    }

    const data = await this.chat(body, request.signal);
    const message = data.choices?.[0]?.message;
    const toolCalls: AiToolCall[] = (message?.tool_calls ?? []).map((tc) => ({
      name: tc.function.name,
      input: parseToolArguments(tc.function.arguments),
    }));

    return {
      text: message?.content ?? "",
      toolCalls,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      cachedTokens: 0,
    };
  }

  async embed(texts: string[]): Promise<number[][]> {
    // ADR 0143 §2 : aux modèles qui savent réduire leur sortie (OpenAI
    // `text-embedding-3-*`, Gemini), on demande la dimension du schéma. Les
    // autres ne reçoivent pas ce champ, que certains refusent.
    const reduit = /^(text-embedding-3|gemini-embedding)/i.test(this.model);
    const data = (await this.post("/embeddings", { model: this.model, input: texts, ...(reduit ? { dimensions: this.embedDim } : {}) })) as OpenAiEmbeddingResponse;
    // L'ordre de la réponse suit `index` quand le serveur le donne.
    return [...data.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((d) => d.embedding);
  }
}

/** Lit la config depuis l'environnement (V1-F2) : aucune valeur par defaut devinee — un port par defaut favoriserait silencieusement soit Ollama soit LM Studio. */
export function getOpenAiCompatibleProviderFromEnv(): OpenAiCompatibleProvider {
  const baseUrl = process.env.AI_LOCAL_BASE_URL;
  const model = process.env.AI_LOCAL_MODEL;
  if (!baseUrl || !model) {
    throw new Error("AI_LOCAL_BASE_URL et AI_LOCAL_MODEL doivent être définis (.env.local) pour utiliser l'éditeur de règle assisté.");
  }
  return new OpenAiCompatibleProvider({ baseUrl, model, apiKey: process.env.AI_LOCAL_API_KEY });
}
