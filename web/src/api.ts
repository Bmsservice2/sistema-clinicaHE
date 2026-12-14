export class ErroApi extends Error {
  constructor(
    public status: number,
    mensagem: string,
    public codigo?: string,
  ) {
    super(mensagem);
  }
}

export async function api<T = unknown>(rota: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const res = await fetch(rota, {
    method: opcoes.metodo ?? (opcoes.corpo !== undefined ? "POST" : "GET"),
    credentials: "same-origin",
    headers: opcoes.corpo !== undefined ? { "content-type": "application/json" } : undefined,
    body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
  });
  const j = (await res.json().catch(() => ({}))) as { erro?: string; codigo?: string };
  if (!res.ok) throw new ErroApi(res.status, j.erro ?? `Erro ${res.status}`, j.codigo);
  return j as T;
}

export interface Eu {
  id: string;
  nome: string;
  email: string;
  perfil: "admin" | "direcao" | "recepcao" | "comercial" | "enfermagem";
  recebeCasosClinicos: boolean;
  trocarSenha: boolean;
  foto: string | null;
  totpAtivo: boolean;
  ultimoAcesso: string | null;
  criadoEm: string;
  /** Última novidade que esta conta já viu (guardada no servidor, por conta). */
  novidadeVista: string | null;
  /** desligada: módulo desligado na tela Módulos (só o admin BMS ainda vê, marcado). */
  telas: { chave: string; codigo: string; titulo: string; desligada?: boolean }[];
  permissoes: string[];
}

export const NOMES_PERFIL: Record<Eu["perfil"], string> = {
  admin: "Administrador (BMS)",
  direcao: "Direção",
  recepcao: "Recepção",
  comercial: "Comercial",
  enfermagem: "Enfermagem",
};

export const dataHora = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "—";
