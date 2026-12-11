/**
 * Tipos da API de Integração MEDX v1, conferidos no swagger publicado
 * (/swagger/v1/swagger.json, lido em 30/11/2026: 78 rotas, 133 schemas).
 * Só o que o painel usa; nomes dos campos iguais aos da API.
 */

export interface PageMetadata {
  limit: number;
  hasMore: boolean;
  nextCursor?: string | null;
  total?: number | null;
}
export interface Pagina<T> {
  items: T[];
  page: PageMetadata;
  meta?: { requestId?: string | null; generatedAt: string };
}

export interface Ref {
  id: number;
  nome?: string | null;
}

export interface TokenResposta {
  accessToken: string;
  tokenType?: string;
  expiresInSeconds: number;
  scope?: string;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  traceId?: string;
}

// ── Agenda ──

/** Status confirmados: não existe "Confirmado"; a confirmação é o campo `confirmacao`. */
export const STATUS_AGENDA = {
  0: "Desmarcado",
  1: "Agendado",
  2: "Compareceu",
  3: "Faltou",
  4: "Restrição de horário",
  5: "Encaixe",
  6: "Primeira vez",
  7: "Retorno",
  8: "Reservado",
  9: "Reservado 1",
  10: "Iniciado atendimento",
  11: "Finalizado atendimento",
  12: "Compareceu e desistiu",
} as const;

export interface AgendamentoResumo {
  id?: number | null;
  inicio: string;
  fim: string;
  profissional?: Ref;
  paciente?: Ref;
  setor?: Ref;
  tipo?: Ref;
  status?: Ref;
}

export interface AgendaDetalhe extends AgendamentoResumo {
  id: number;
  procedimentoId?: number | null;
  descricao?: string | null;
  confirmacao?: string | null;
  sms?: string | null;
  chegada?: string | null;
  atendidoEm?: string | null;
  saiuEm?: string | null;
  criadoEm?: string | null;
  atualizadoEm?: string | null;
  criadoPor?: Ref | null;
  editadoPor?: Ref | null;
  versao?: string | null;
  cpf?: string | null;
}

export interface FiltroAgenda {
  inicio: string;
  fim: string;
  profissionalId?: number;
  pacienteId?: number;
  setorId?: number;
  status?: number;
  incluirContato?: boolean;
  limit?: number;
}

export interface Disponibilidade {
  profissional: { id: number; nome?: string | null; setor?: Ref };
  duracaoMinutos: number;
  fusoHorario?: string | null;
  horarios: { inicio: string; fim: string }[];
  avisos: string[];
}

export interface AgendaCatalogos {
  profissionais: { id: number; nome?: string | null; setor?: Ref }[];
  setores: Ref[];
  tipos: Ref[];
  status: Ref[];
}

export interface UsuarioAtual {
  id: number;
  nome?: string | null;
  nomeNaAgenda?: string | null;
  profissionalDaAgenda: boolean;
  setor?: Ref;
}

export type PedidoAgenda =
  | { acao: "criar"; pacienteId: number; profissionalId: number; inicio: string; duracaoMinutos: number; tipoId?: number }
  | { acao: "remarcar"; agendamentoId: number; inicio: string; duracaoMinutos: number; profissionalId?: number }
  | { acao: "cancelar"; agendamentoId: number };

export interface SalvarAgendamento {
  id?: number;
  profissionalId: number;
  pacienteId?: number;
  tipoId?: number;
  procedimentoId?: number;
  inicio: string;
  fim: string;
  status: number;
  descricao?: string;
  confirmacao?: string;
  sms?: string;
  chegada?: string;
  atendidoEm?: string;
  saiuEm?: string;
  /** Obrigatório para atualizar: o `versao` lido nos detalhes, sem alterar. */
  versao?: string;
}

export type PedidoAgendaCadastro =
  | { acao: "criar_agendamento"; agendamento: SalvarAgendamento }
  | { acao: "atualizar_agendamento"; agendamento: SalvarAgendamento & { id: number; versao: string } }
  | { acao: "criar_tipo"; tipo: { nome: string; duracaoMinutos?: number } }
  | { acao: "criar_setor"; setor: { nome: string; smsDdd?: string; smsTelefone?: string } };

// ── Contatos / pacientes ──

export interface ContatoGrid {
  id: number;
  numeroFicha?: number | null;
  nome?: string | null;
  nomeSocial?: string | null;
  telefoneResidencial?: string | null;
  telefoneResidencialAlternativo?: string | null;
  celular?: string | null;
  email?: string | null;
  nascimento?: string | null;
  cpfCnpj?: string | null;
  convenioId?: number | null;
  convenio?: string | null;
}

export interface FiltroContatos {
  nome?: string;
  /** nome, ficha, telefones e CPF/CNPJ */
  busca?: string;
  tipo?: string;
  malaDireta?: boolean;
  ultimaConsultaInicio?: string;
  ultimaConsultaFim?: string;
  limit?: number;
  includeTotal?: boolean;
}

export type BlocoContexto = "cadastro" | "agenda" | "prontuario" | "financeiro";

export interface BlocoResposta<T> {
  /** disponivel | sem_dados | nao_solicitado | sem_permissao */
  status?: string | null;
  escopoNecessario?: string | null;
  dados?: T | null;
}

export interface ContextoAgendamento {
  id: number;
  inicio: string;
  fim: string;
  status: number;
  profissionalId: number;
  profissional?: string | null;
}

export interface FinanceiroResumo {
  quantidade: number;
  aReceber: number;
  aPagar: number;
  pagos: number;
  recebidos: number;
  vencidos: number;
  aVencer: number;
}

export interface PacienteContexto {
  pacienteId: number;
  consultadoEm: string;
  cadastro?: BlocoResposta<{ id: number; nome?: string | null; nomeSocial?: string | null }>;
  contato?: BlocoResposta<{ telefone?: string | null; celular?: string | null; email?: string | null }>;
  agenda?: BlocoResposta<{ referenciaEm: string; ultimo?: ContextoAgendamento | null; proximo?: ContextoAgendamento | null }>;
  prontuario?: BlocoResposta<unknown>;
  financeiro?: BlocoResposta<FinanceiroResumo>;
}

// ── Finanças ──

export interface Procedimento {
  id: number;
  nome?: string | null;
  codigo?: string | null;
  precoBase?: number | null;
  custo?: number | null;
  produto: boolean;
  quantidadeMinima?: number | null;
  saldo?: number | null;
  sessoes?: number | null;
  comissao?: number | null;
  oculto: boolean;
  atualizadoEm?: string | null;
}

export interface CatalogoFinanceiro {
  categoria?: string | null;
  procedimentos?: Procedimento[];
  profissionais?: { id: number; nome?: string | null; nomeCompleto?: string | null; ativo: boolean; agendavel: boolean }[];
  formasPagamento?: { id: number; nome?: string | null }[];
  contasCorrentes?: { id: number; nome?: string | null; tipo?: string | null }[];
  subgrupos?: { id: number; nome?: string | null; grupoId?: number | null }[];
  unidades?: { id: number; nome?: string | null }[];
  page?: PageMetadata;
}

export interface ResumoFinanceiroGrupo {
  chave?: string | null;
  id?: number | null;
  nome?: string | null;
  quantidade: number;
  aReceber: number;
  aPagar: number;
  pagos: number;
  recebidos: number;
  vencidos: number;
  aVencer: number;
}
export interface ResumoFinanceiro extends Omit<ResumoFinanceiroGrupo, "chave" | "id" | "nome"> {
  vencimentoInicio?: string;
  vencimentoFim?: string;
  grupos?: ResumoFinanceiroGrupo[] | null;
}

export interface Lancamento {
  id: number;
  vencimento: string;
  pagamento?: string | null;
  descricao?: string | null;
  documento?: string | null;
  valorOriginal: number;
  valorPago: number;
  saldo: number;
  tipo?: string | null;
  status?: string | null;
  paciente?: Ref | null;
  conta?: Ref | null;
  subgrupo?: Ref | null;
  faturaId?: number | null;
}

export interface FaturaResumo {
  id: number;
  data: string;
  paciente?: Ref | null;
  profissional?: Ref | null;
  tipo?: string | null;
  status?: string | null;
  valor: number;
  convertido: boolean;
  orcamentoOrigemId?: number | null;
}

export interface ItemFatura {
  id: number;
  procedimentoId: number;
  procedimento?: string | null;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  sessoes?: number | null;
  sessoesRealizadas?: number | null;
}

export type PedidoFinanceiro =
  | { acao: "criar_fatura"; fatura: Record<string, unknown> }
  | {
      acao: "criar_lancamento";
      lancamento: {
        vencimento: string;
        pagamento?: string;
        descricao: string;
        documento?: string;
        observacao?: string;
        credito: number;
        debito: number;
        subgrupoId?: number;
        contaId?: number;
        unidadeId?: number;
        pacienteId?: number;
        numeroControle?: string;
        repetirMeses: number;
      };
    };

// ── Estoque (novo no contrato: leitura e saída) ──

export interface ItemEstoque {
  itemId: number;
  nome?: string | null;
  apresentacao?: string | null;
  marca?: string | null;
  codigoDeBarras?: string | null;
  estoqueMinimo?: number | null;
  saldoTotal: number;
  abaixoDoMinimo: boolean;
  proximoVencimento?: string | null;
  oculto: boolean;
  saldos: { unidadeId?: number | null; unidade?: string | null; saldo: number }[];
}

export interface LoteEstoque {
  itemId: number;
  item?: string | null;
  lote?: string | null;
  /** Texto digitado no MedX (ex.: "04/27"). */
  validade?: string | null;
  vencimento?: string | null;
  apresentacao?: string | null;
  unidadeId?: number | null;
  unidade?: string | null;
  saldo: number;
  vencido: boolean;
  sugeridoFefo: boolean;
}

export interface PedidoSaidaEstoque {
  unidadeId?: number;
  /** Paciente ou fornecedor (obrigatório). Preservar o sinal do ID. */
  contatoId: number;
  itens: { itemId: number; quantidade: number; lote?: string; validade?: string }[];
  observacao?: string;
  numeroDocumento?: string;
}

// ── Escrita em duas etapas ──

export type AreaEscrita =
  | "agenda/operacoes"
  | "agenda/cadastros"
  | "contatos/operacoes"
  | "financas/operacoes"
  | "estoque/saidas";

export interface Previa {
  operationId: string;
  acao?: string | null;
  titulo?: string | null;
  expiraEm: string;
  dados?: unknown;
  avisos?: string[];
  confirmacaoNecessaria: boolean;
  agendamento?: AgendamentoResumo;
  encaixe?: boolean;
}

export interface Execucao<T = unknown> {
  operationId?: string | null;
  acao?: string | null;
  dados?: T;
  agendamento?: AgendamentoResumo;
}
