import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

interface Regra {
  chave: string;
  descricao: string;
  valor: unknown;
  padrao: unknown;
  personalizada: boolean;
  atualizadoEm: string | null;
}

const ROTULOS: Record<string, string> = {
  "sinal.percentual": "Sinal (%)",
  "sinal.validade_horas": "Validade do Pix do sinal (horas)",
  "lembrete.antecedencia_dias": "Lembrete com sinal (dias antes)",
  "vaga.lista_espera": "Oferecer vaga à lista de espera",
  "consulta.valor": "Valor da consulta (R$)",
  "consulta.duracao_minutos": "Duração da 1ª consulta (min)",
  "agenda.sugerir_a_partir_dias": "Sugerir horários a partir de (dias)",
  "ia.ficha.campos": "Campos da ficha que a IA vê",
  "voz.dr_joao": "Voz do Dr. João",
  "atendimento.prazo_resposta_minutos": "Prazo para responder (minutos)",
  "financeiro.email_caixa": "Financeiro: e-mail da caixa de cobranças",
  "financeiro.email_palavras": "Financeiro: palavras que marcam um e-mail de cobrança",
  "financeiro.email_dias": "Financeiro: dias de e-mail lidos para trás",
  "financeiro.medx_subgrupo_id": "Financeiro: subgrupo do MedX (despesas)",
  "financeiro.medx_conta_id": "Financeiro: conta corrente do MedX",
  "financeiro.lancar_medx_automatico": "Financeiro: lançar no MedX ao pagar",
  "financeiro.categorias_medx": "Financeiro: categoria → subgrupo do MedX",
  "financeiro.saldo_atual": "Financeiro: saldo em conta (previsão de caixa)",
  "financeiro.fixas_antecedencia_dias": "Financeiro: contas fixas entram (dias antes do vencimento)",
  "financeiro.resumo_frequencia": "Financeiro: resumo por e-mail para a direção",
  "financeiro.resumo_destinatarios": "Financeiro: quem recebe o resumo por e-mail",
  "reativacao.limite_diario": "Reativação: contatos novos por dia",
  "reativacao.base_legal": "Reativação: base legal (D4)",
  "reativacao.meses_atras": "Reativação: meses de agenda lidos",
  "reativacao.dias_sem_retorno": "Reativação: dias sem retorno",
  "reativacao.carencia_dias": "Reativação: carência após conversa",
  "reabordagem.cadencia_dias": "Reabordagem: dias entre envios",
  "reabordagem.automatica": "Reabordagem automática",
  "reabordagem.dias_silencio": "Reabordagem: dias de silêncio para entrar",
  "reabordagem.dias_espera_resposta": "Reabordagem: dias de espera após o último envio",
};

const CAMPOS_FICHA: Record<string, string> = {
  primeiro_nome: "Primeiro nome",
  ultima_consulta: "Data da última consulta",
  proxima_consulta: "Próxima consulta marcada",
  profissional: "Profissional",
  pendencia_financeira: "Há valor em aberto (sim/não)",
  status_sinal: "Status do sinal",
  paciente_da_casa: "Já é paciente (sim/não)",
};

function Editor({ r, podeEditar }: { r: Regra; podeEditar: boolean }) {
  const qc = useQueryClient();
  const [valor, setValor] = useState<unknown>(r.valor);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const salvar = useMutation({
    mutationFn: () => api(`/api/regras/${encodeURIComponent(r.chave)}`, { metodo: "PUT", corpo: { valor } }),
    onSuccess: () => {
      setMsg({ tipo: "ok", texto: "Salvo." });
      qc.invalidateQueries({ queryKey: ["regras"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const mudou = JSON.stringify(valor) !== JSON.stringify(r.valor);
  const id = `regra-${r.chave}`;

  let campo;
  if (r.chave === "ia.ficha.campos") {
    const sel = new Set(valor as string[]);
    campo = (
      <div style={{ display: "grid", gap: 6 }}>
        {Object.entries(CAMPOS_FICHA).map(([k, rot]) => (
          <label key={k} style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 400 }}>
            <input
              type="checkbox"
              disabled={!podeEditar}
              checked={sel.has(k)}
              onChange={(e) => {
                const n = new Set(sel);
                if (e.target.checked) n.add(k);
                else n.delete(k);
                setValor([...n]);
              }}
            />
            {rot}
          </label>
        ))}
        <div className="mudo" style={{ fontSize: 12 }}>🔒 CPF, diagnóstico, exames e prontuário nunca vão para a IA.</div>
      </div>
    );
  } else if (r.chave === "financeiro.categorias_medx" || r.chave === "financeiro.saldo_atual") {
    campo = (
      <div className="mudo" style={{ fontSize: 13 }}>
        Ajustada na tela Financeiro › {r.chave === "financeiro.saldo_atual" ? "Previsão de caixa" : "Lançamento no MedX"}.
      </div>
    );
  } else if (r.chave === "financeiro.resumo_destinatarios") {
    campo = <ListaTexto id={id} desabilitado={!podeEditar} valor={valor as string[]} mudar={setValor} />;
  } else if (r.chave === "financeiro.resumo_frequencia") {
    campo = (
      <select id={id} disabled={!podeEditar} value={String(valor)} onChange={(e) => setValor(e.target.value)}>
        <option value="diario">Diário (dias úteis)</option>
        <option value="semanal">Semanal (segunda)</option>
        <option value="desligado">Desligado</option>
      </select>
    );
  } else if (typeof r.padrao === "boolean") {
    campo = (
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input id={id} type="checkbox" disabled={!podeEditar} checked={!!valor} onChange={(e) => setValor(e.target.checked)} /> Ativo
      </label>
    );
  } else if (Array.isArray(r.padrao) && typeof r.padrao[0] === "string") {
    // Lista de textos (palavras, datas "MM-DD"): separada por vírgula.
    campo = <ListaTexto id={id} desabilitado={!podeEditar} valor={valor as string[]} mudar={setValor} />;
  } else if (Array.isArray(r.padrao)) {
    campo = (
      <input
        id={id}
        disabled={!podeEditar}
        value={(valor as number[]).join(", ")}
        onChange={(e) =>
          setValor(
            e.target.value
              .split(",")
              .map((x) => Number(x.trim()))
              .filter((x) => !Number.isNaN(x) && x > 0),
          )
        }
      />
    );
  } else if (r.chave === "financeiro.email_caixa") {
    campo = <input id={id} type="email" disabled={!podeEditar} value={String(valor ?? "")} onChange={(e) => setValor(e.target.value.trim())} />;
  } else if (typeof r.padrao === "string") {
    campo = <textarea id={id} disabled={!podeEditar} value={String(valor ?? "")} onChange={(e) => setValor(e.target.value)} />;
  } else {
    campo = (
      <input
        id={id}
        type="number"
        step="any"
        disabled={!podeEditar}
        value={valor == null ? "" : String(valor)}
        onChange={(e) => setValor(e.target.value === "" ? null : Number(e.target.value))}
      />
    );
  }

  return (
    <div className="cartao">
      <div className="campo" style={{ marginBottom: 8 }}>
        <label htmlFor={id}>{ROTULOS[r.chave] ?? r.chave}</label>
        <div className="ajuda">{r.descricao}</div>
        {campo}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {podeEditar && (
          <button className="botao primario" disabled={!mudou || salvar.isPending} onClick={() => salvar.mutate()}>
            Salvar
          </button>
        )}
        <span className={`pilula ${r.personalizada ? "p-azul" : "p-cinza"}`}>{r.personalizada ? `ajustada em ${dataHora(r.atualizadoEm)}` : "recomendação inicial"}</span>
        {msg && <span className={`pilula ${msg.tipo === "ok" ? "p-verde" : "p-vermelho"}`}>{msg.texto}</span>}
      </div>
    </div>
  );
}

export function Regras({ pode }: { pode: (p: string) => boolean }) {
  const q = useQuery({ queryKey: ["regras"], queryFn: () => api<Regra[]>("/api/regras") });
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Base de <span className="sem-quebra">regras <Ajuda id="sistema.regras" /></span>
          </h1>
          <div className="sub">Sinal, lembretes, vaga, voz do Dr. João e o que a IA pode ver. Toda alteração fica na auditoria.</div>
        </div>
      </div>
      {q.isLoading && <div className="vazio">Carregando…</div>}
      {q.error && <div className="aviso erro">{(q.error as Error).message}</div>}
      <div className="grade g2">
        {q.data?.map((r) => (
          <Editor key={`${r.chave}-${r.atualizadoEm}`} r={r} podeEditar={pode("regras:editar")} />
        ))}
      </div>
    </>
  );
}

/** Texto livre enquanto digita; vira lista (sem vazios) a cada mudança. */
function ListaTexto({ id, desabilitado, valor, mudar }: { id: string; desabilitado: boolean; valor: string[]; mudar: (v: string[]) => void }) {
  const [texto, setTexto] = useState(valor.join(", "));
  return (
    <input
      id={id}
      disabled={desabilitado}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        mudar(e.target.value.split(",").map((x) => x.trim()).filter(Boolean));
      }}
    />
  );
}
