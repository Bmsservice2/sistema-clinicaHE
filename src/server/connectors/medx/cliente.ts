import type * as T from "./tipos.js";

/**
 * B5 · Conector MedX v1.
 *
 * - Token pessoal do usuário "Integração Painel" trocado por JWT (15 min) em POST /token,
 *   renovado antes de vencer e uma vez após 401.
 * - Leituras com retentativa em 429 (respeita Retry-After), 5xx e falha de rede.
 * - Escritas em duas etapas: preparar (prévia, não grava) → executar com Idempotency-Key = operationId.
 *   Repetir a execução com o mesmo operationId não duplica; nunca se gera nova prévia após 5xx/timeout.
 * - Ritmo limitado no cliente (o limite por minuto da v1 não é publicado).
 */

export class MedxErro extends Error {
  constructor(
    public status: number,
    public problema: T.ProblemDetails | null,
    public rota: string,
  ) {
    super(`MedX ${status} em ${rota}: ${problema?.detail ?? problema?.title ?? "erro"}${problema?.code ? ` (${problema.code})` : ""}`);
    this.name = "MedxErro";
  }
  get traceId() {
    return this.problema?.traceId;
  }
}

export interface OpcoesMedx {
  baseUrl: string;
  integrationToken: string;
  maxPorMinuto?: number;
  fetch?: typeof fetch;
  /** Para log/telemetria (sem corpo). */
  aoChamar?: (info: { metodo: string; rota: string; status: number; ms: number; tentativa: number }) => void;
  esperar?: (ms: number) => Promise<void>;
  agora?: () => number;
}

type Query = Record<string, string | number | boolean | undefined | null>;

const LEITURA_TENTATIVAS = 4;

export class MedxCliente {
  private jwt: { token: string; expiraEm: number; scope: string[] } | null = null;
  private pedindoToken: Promise<string> | null = null;
  private janela: number[] = [];
  private readonly f: typeof fetch;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly agora: () => number;

  constructor(private readonly o: OpcoesMedx) {
    this.f = o.fetch ?? fetch;
    this.esperar = o.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.agora = o.agora ?? Date.now;
  }

  /** Permissões concedidas ao usuário de integração (scope do JWT). */
  async escopos(): Promise<string[]> {
    await this.token();
    return this.jwt?.scope ?? [];
  }

  // ───────────── autenticação ─────────────

  private async token(forcar = false): Promise<string> {
    if (!forcar && this.jwt && this.jwt.expiraEm - 60_000 > this.agora()) return this.jwt.token;
    if (!this.pedindoToken) {
      this.pedindoToken = (async () => {
        const res = await this.f(`${this.o.baseUrl}/token`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ integrationToken: this.o.integrationToken }),
        });
        if (!res.ok) throw new MedxErro(res.status, await lerProblema(res), "POST /token");
        const r = (await res.json()) as T.TokenResposta;
        this.jwt = {
          token: r.accessToken,
          expiraEm: this.agora() + (r.expiresInSeconds || 900) * 1000,
          scope: (r.scope ?? "").split(" ").filter(Boolean),
        };
        return r.accessToken;
      })().finally(() => {
        this.pedindoToken = null;
      });
    }
    return this.pedindoToken;
  }

  // ───────────── ritmo ─────────────

  private async aguardarVez() {
    const max = this.o.maxPorMinuto ?? 60;
    for (;;) {
      const t = this.agora();
      this.janela = this.janela.filter((x) => t - x < 60_000);
      if (this.janela.length < max) {
        this.janela.push(t);
        return;
      }
      await this.esperar(60_000 - (t - this.janela[0]!) + 10);
    }
  }

  // ───────────── transporte ─────────────

  private async chamar<R>(
    metodo: "GET" | "POST",
    rota: string,
    opts: { query?: Query; corpo?: unknown; headers?: Record<string, string>; repetivel: boolean },
  ): Promise<R> {
    const url = new URL(this.o.baseUrl + rota);
    for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    let renovou = false;
    for (let tentativa = 1; ; tentativa++) {
      await this.aguardarVez();
      const inicio = this.agora();
      let res: Response;
      try {
        res = await this.f(url, {
          method: metodo,
          headers: {
            accept: "application/json",
            authorization: `Bearer ${await this.token()}`,
            ...(opts.corpo !== undefined ? { "content-type": "application/json" } : {}),
            ...opts.headers,
          },
          body: opts.corpo !== undefined ? JSON.stringify(opts.corpo) : undefined,
          signal: AbortSignal.timeout(30_000),
        });
      } catch (e) {
        if (opts.repetivel && tentativa < LEITURA_TENTATIVAS) {
          await this.esperar(espera(tentativa));
          continue;
        }
        throw e;
      }
      this.o.aoChamar?.({ metodo, rota, status: res.status, ms: this.agora() - inicio, tentativa });

      if (res.ok) return (res.status === 204 ? undefined : await res.json()) as R;

      if (res.status === 401 && !renovou) {
        renovou = true;
        await this.token(true);
        continue;
      }
      // 429 não executou nada: pode repetir mesmo em escrita (com o mesmo operationId).
      if (res.status === 429 && tentativa < LEITURA_TENTATIVAS) {
        const ra = Number(res.headers.get("retry-after"));
        await this.esperar(Number.isFinite(ra) && ra > 0 ? ra * 1000 : espera(tentativa));
        continue;
      }
      if (res.status >= 500 && opts.repetivel && tentativa < LEITURA_TENTATIVAS) {
        await this.esperar(espera(tentativa));
        continue;
      }
      throw new MedxErro(res.status, await lerProblema(res), `${metodo} ${rota}`);
    }
  }

  private get<R>(rota: string, query?: Query) {
    return this.chamar<R>("GET", rota, { query, repetivel: true });
  }

  /** Percorre todas as páginas (cursor opaco: não montar nem alterar). */
  async *paginar<I>(rota: string, query: Query = {}): AsyncGenerator<I> {
    let cursor: string | null | undefined;
    do {
      const p = await this.get<T.Pagina<I>>(rota, { limit: 100, ...query, cursor: cursor ?? undefined });
      for (const it of p.items) yield it;
      cursor = p.page.hasMore ? p.page.nextCursor : null;
    } while (cursor);
  }

  async todos<I>(rota: string, query: Query = {}, maximo = 10_000): Promise<I[]> {
    const out: I[] = [];
    for await (const i of this.paginar<I>(rota, query)) {
      out.push(i);
      if (out.length >= maximo) break;
    }
    return out;
  }

  // ───────────── agenda ─────────────

  usuarioAtual() {
    return this.get<T.UsuarioAtual>("/agenda/usuario-atual");
  }
  catalogosAgenda() {
    return this.get<T.AgendaCatalogos>("/agenda/catalogos");
  }
  /** Janela de até 31 dias; início incluído, fim excluído (ISO 8601 com offset). */
  agendaDetalhada(f: T.FiltroAgenda) {
    return this.paginar<T.AgendaDetalhe>("/agenda/agendamentos/detalhes", { ...f });
  }
  agendamento(id: number) {
    return this.get<T.AgendaDetalhe>(`/agenda/agendamentos/${id}/detalhes`);
  }
  agendaDoPaciente(pacienteId: number, f: Partial<T.FiltroAgenda> = {}) {
    return this.todos<T.AgendaDetalhe>(`/agenda/agendamentos/paciente/${pacienteId}`, { ...f });
  }
  /** Janela de até 14 dias; duração até 240 min. */
  disponibilidade(q: { profissionalId?: number; inicio: string; fim: string; duracaoMinutos?: number }) {
    return this.get<T.Disponibilidade>("/agenda/disponibilidade", q);
  }

  // ───────────── contatos ─────────────

  buscarContatos(f: T.FiltroContatos) {
    return this.paginar<T.ContatoGrid>("/contatos/search", { ...f });
  }
  async primeiraPaginaContatos(f: T.FiltroContatos) {
    return this.get<T.Pagina<T.ContatoGrid>>("/contatos/search", { limit: 20, ...f });
  }
  ficha(id: number) {
    return this.get<{ id: number; numeroFicha?: number; versao?: string; dados: Record<string, unknown> }>(`/contatos/${id}`, {
      incluirSaude: false,
    });
  }
  contexto(pacienteId: number, blocos: T.BlocoContexto[], incluirContato = false) {
    return this.get<T.PacienteContexto>(`/pacientes/${pacienteId}/contexto`, { blocos: blocos.join(","), incluirContato });
  }

  // ───────────── finanças ─────────────

  async procedimentos(query?: string) {
    const out: T.Procedimento[] = [];
    let cursor: string | null | undefined;
    do {
      const r = await this.get<T.CatalogoFinanceiro>("/financas/procedimentos", { query, limit: 100, cursor: cursor ?? undefined });
      out.push(...(r.procedimentos ?? []));
      cursor = r.page?.hasMore ? r.page.nextCursor : null;
    } while (cursor);
    return out;
  }
  catalogoFinanceiro(tipo: "unidades" | "convenios" | "profissionais" | "formas-pagamento" | "contas-correntes" | "subgrupos") {
    return this.get<T.CatalogoFinanceiro>(`/financas/${tipo}`, { limit: 100 });
  }
  /** Catálogo completo (todas as páginas): subgrupos do plano de contas, contas correntes… */
  async catalogoCompleto(tipo: "contas-correntes" | "subgrupos" | "unidades") {
    const out: T.CatalogoFinanceiro[] = [];
    let cursor: string | null | undefined;
    let voltas = 0;
    do {
      const r = await this.get<T.CatalogoFinanceiro>(`/financas/${tipo}`, { limit: 100, cursor: cursor ?? undefined });
      out.push(r);
      cursor = r.page?.hasMore ? r.page.nextCursor : null;
    } while (cursor && ++voltas < 20);
    return {
      subgrupos: out.flatMap((r) => r.subgrupos ?? []),
      contasCorrentes: out.flatMap((r) => r.contasCorrentes ?? []),
      unidades: out.flatMap((r) => r.unidades ?? []),
    };
  }
  /** Totais a receber/pagar no período de vencimento (até 90 dias), opcionalmente agrupados por dia, mês, conta ou subgrupo. */
  resumoFinanceiro(q: { vencimentoInicio: string; vencimentoFim: string; natureza?: "receber" | "pagar"; situacao?: "aberto" | "pago" | "vencido" | "a_vencer"; agruparPor?: "dia" | "mes" | "conta" | "subgrupo" }) {
    return this.get<T.ResumoFinanceiro>("/financas/resumo", q);
  }
  lancamentos(q: Query) {
    return this.paginar<T.Lancamento>("/financas/lancamentos", q);
  }
  /** Período de no máximo 90 dias; `tipo` = fatura | orcamento; até 50 por página. */
  faturas(q: Query) {
    return this.paginar<T.FaturaResumo>("/financas/faturas", { limit: 50, ...q });
  }
  itensFatura(faturaId: number) {
    return this.todos<T.ItemFatura>(`/financas/faturas/${faturaId}/itens`);
  }

  // ───────────── estoque ─────────────

  /** Exige `query` (2 a 100 caracteres, busca por nome) ou `somenteAbaixoDoMinimo=true`; até 50 por página. */
  itensEstoque(q: { query?: string; somenteAbaixoDoMinimo?: boolean; incluirOcultos?: boolean }) {
    return this.todos<T.ItemEstoque>("/estoque/itens", { limit: 50, ...q });
  }
  /** Exige exatamente um: `itemId` ou `alerta` (vencendo · vencidos · saldo_negativo); até 50 por página. */
  lotesEstoque(q: { itemId: number } | { alerta: "vencendo" | "vencidos" | "saldo_negativo" }) {
    return this.todos<T.LoteEstoque>("/estoque/lotes", { limit: 50, ...q });
  }

  // ───────────── escrita (prévia → execução) ─────────────

  preparar(area: T.AreaEscrita, pedido: unknown) {
    // Prévia não grava: pode repetir em falha transitória.
    return this.chamar<T.Previa>("POST", `/${area}/preview`, { corpo: pedido, repetivel: true });
  }

  executar<R = unknown>(area: T.AreaEscrita, operationId: string) {
    // Mesmo operationId no corpo e na Idempotency-Key: repetir não duplica (resultado guardado 24 h).
    return this.chamar<T.Execucao<R>>("POST", `/${area}/executar`, {
      corpo: { operationId },
      headers: { "Idempotency-Key": operationId },
      repetivel: true,
    });
  }
}

function espera(tentativa: number) {
  return Math.min(30_000, 1000 * 2 ** (tentativa - 1)) + Math.floor(Math.random() * 250);
}

async function lerProblema(res: Response): Promise<T.ProblemDetails | null> {
  try {
    const txt = await res.text();
    if (!txt) return null;
    const j = JSON.parse(txt) as Record<string, unknown>;
    // /token responde {"error":"invalid_client"} em vez de ProblemDetails.
    if (typeof j.error === "string" && !j.detail) return { status: res.status, title: j.error, code: j.error };
    return j as T.ProblemDetails;
  } catch {
    return null;
  }
}
