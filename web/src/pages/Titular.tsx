import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

/** LGPD · direitos do titular: localizar, exportar, parar contato e anonimizar no painel. */

interface Dados {
  cadastro: { medxId: number | null; nome: string; telefones: string[]; email: string | null; anonimizadoEm: string | null }[];
  conversas: { telefone: string; nomeWhatsapp: string | null; optOut: boolean; mensagens: unknown[] }[];
  consentimentos: { finalidade: string; situacao: string; baseLegal: string | null; em: string }[];
  resumo: { mensagens: number; consultasFuturas: number; tratamentosEmAndamento: number };
  cobrancas: unknown[];
  lembretes: unknown[];
  reativacao: unknown[];
  reabordagens: unknown[];
  agendamentos: unknown[];
}

export function Titular() {
  const [busca, setBusca] = useState("");
  const [alvo, setAlvo] = useState<{ telefone?: string; medxId?: number } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [conf, setConf] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const qs = (a: { telefone?: string; medxId?: number }) => new URLSearchParams(a.telefone ? { telefone: a.telefone } : { medxId: String(a.medxId) }).toString();
  const consultar = useMutation({
    mutationFn: (a: { telefone?: string; medxId?: number }) => api<Dados>(`/api/lgpd/titular?${qs(a)}`),
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo: object; ok: string }) => api(rota, { corpo }),
    onSuccess: (_r, v) => {
      setMsg({ tipo: "ok", texto: v.ok });
      if (alvo) consultar.mutate(alvo);
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const procurar = (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const t = busca.trim();
    const a = /^\d{1,9}$/.test(t) || /^-\d+$/.test(t) ? { medxId: Number(t) } : { telefone: t };
    setAlvo(a);
    consultar.mutate(a);
  };
  const d = consultar.data;

  return (
    <div className="cartao" style={{ marginTop: 14 }}>
      <h3>
        Direitos do titular (LGPD) <Ajuda id="sistema.titular" />
      </h3>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
        Localizar, exportar, parar o contato e anonimizar o que o <b>painel</b> guarda de uma pessoa. Cadastro, prontuário e financeiro oficiais ficam no MedX. Toda consulta fica na auditoria.
      </div>
      <form onSubmit={procurar} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input aria-label="Telefone ou ID do MedX" placeholder="telefone (com DDD) ou ID do paciente no MedX" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ maxWidth: 320 }} />
        <button className="botao" disabled={busca.trim().length < 2 || consultar.isPending}>
          Localizar
        </button>
        <Ajuda id="sistema.titular.localizar" />
      </form>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginTop: 10 }}>{msg.texto}</div>}
      {d && alvo && (
        <div style={{ marginTop: 12 }}>
          <ul className="lista-simples">
            <li>
              <span>Cadastro no painel</span>
              <b>{d.cadastro.length ? d.cadastro.map((c) => `${c.nome}${c.medxId != null ? ` (MedX ${c.medxId})` : ""}${c.anonimizadoEm ? " · anonimizado" : ""}`).join(", ") : "—"}</b>
            </li>
            <li>
              <span>Conversas e mensagens</span>
              <b>
                {d.conversas.length} · {d.resumo.mensagens} mensagens{d.conversas.some((c) => c.optOut) ? " · não recebe mais" : ""}
              </b>
            </li>
            <li>
              <span>
                Consentimentos e oposições <Ajuda id="sistema.titular.consentimentos" />
              </span>
              <b>{d.consentimentos.length ? d.consentimentos.map((c) => `${c.finalidade}: ${c.situacao === "opt_out" ? "não quer" : "permitido"} (${dataHora(c.em)})`).join(" · ") : "—"}</b>
            </li>
            <li>
              <span>Outros registros</span>
              <b>
                {d.agendamentos.length} agendamentos · {d.cobrancas.length} cobranças · {d.lembretes.length} lembretes · {d.reativacao.length} reativação · {d.reabordagens.length} reabordagens
              </b>
            </li>
          </ul>
          <div className="acoes-linha" style={{ marginTop: 10 }}>
            <a className="botao" href={`/api/lgpd/titular/exportar?${qs(alvo)}`}>
              Exportar dados (JSON)
            </a>
            <Ajuda id="sistema.titular.exportar" />
            <button className="botao" onClick={() => confirm("Registrar que esta pessoa não quer mais receber mensagens da clínica?") && acao.mutate({ rota: "/api/lgpd/titular/parar-contato", corpo: alvo, ok: "Oposição registrada: não recebe mais nenhuma mensagem iniciada pela clínica." })}>
              Parar todo contato
            </button>
            <Ajuda id="sistema.titular.pararContato" />
          </div>
          <div className="aviso atencao" style={{ marginTop: 12 }}>
            <b>Anonimizar no painel</b> <Ajuda id="sistema.titular.anonimizar" /> apaga nomes, telefones e textos das conversas aqui (não dá para desfazer). Não roda com consulta marcada ou tratamento em andamento.
            {d.resumo.consultasFuturas || d.resumo.tratamentosEmAndamento ? (
              <div style={{ marginTop: 6 }}>
                Bloqueado: {d.resumo.consultasFuturas} consulta(s) marcada(s) · {d.resumo.tratamentosEmAndamento} tratamento(s) em andamento.
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <input aria-label="Motivo" placeholder="motivo (ex.: pedido por e-mail em 09/12)" value={motivo} onChange={(e) => setMotivo(e.target.value)} style={{ maxWidth: 300 }} />
                <input aria-label="Digite ANONIMIZAR" placeholder="digite ANONIMIZAR" value={conf} onChange={(e) => setConf(e.target.value)} style={{ maxWidth: 170 }} />
                <button
                  className="botao perigo"
                  disabled={conf !== "ANONIMIZAR" || motivo.trim().length < 5}
                  onClick={() => acao.mutate({ rota: "/api/lgpd/titular/anonimizar", corpo: { ...alvo, motivo, confirmacao: conf }, ok: "Dados anonimizados no painel." })}
                >
                  Anonimizar
                </button>
                <Ajuda id="sistema.titular.anonimizarConfirmar" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
