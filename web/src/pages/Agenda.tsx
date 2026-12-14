import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";
import { PrimeirosContatos } from "./PrimeirosContatos";

interface Cartao {
  id: string;
  nome: string;
  conversaId: string | null;
  valor: number;
  status: string;
  expiraEm: string | null;
  pagaEm: string | null;
  agendaInicio: string | null;
  profissionalNome: string | null;
  medxSituacao: string | null;
  medxErro: string | null;
  confirmadaEm: string | null;
  pixCopiaECola: string | null;
  coluna: "aguardando" | "paga" | "confirmada" | "expirada";
}
interface Quadro {
  regra: { valorConsulta: number | null; percentual: number; validadeHoras: number; valorSinal: number | null; aPartirDias: number };
  conferencia: { em: string; resumo: string } | null;
  cartoes: Cartao[];
  conectores: { medx: boolean; mercadoPago: boolean };
  modos: { medxEscrita: string; cobranca: string; whatsapp: string };
}
interface Horarios {
  duracaoMinutos: number;
  horarios: { inicio: string; fim: string }[];
  avisos: string[];
}

const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const fuso = { timeZone: "America/Sao_Paulo" } as const;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { ...fuso, hour: "2-digit", minute: "2-digit" });
const diaLongo = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { ...fuso, weekday: "short", day: "2-digit", month: "2-digit" });
const diaIso = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);

function Contagem({ ate }: { ate: string | null }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!ate) return null;
  const min = Math.round((new Date(ate).getTime() - agora) / 60_000);
  if (min <= 0) return <span className="pilula p-vermelho">vencido · aguardando a rotina</span>;
  const txt = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
  return <span className={`pilula ${min < 120 ? "p-laranja" : "p-amarelo"}`}>expira em {txt}</span>;
}

const COLUNAS: [Cartao["coluna"], string][] = [
  ["aguardando", "Pré-reserva aguardando Pix"],
  ["paga", "Sinal pago"],
  ["confirmada", "Confirmada no MedX"],
  ["expirada", "Expirada ou cancelada → reabordagem"],
];

export function Agenda({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const conversaId = params.get("c");
  const [novaAberta, setNovaAberta] = useState(!!conversaId);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const q = useQuery({ queryKey: ["agenda-sinal"], queryFn: () => api<Quadro>("/api/agenda/sinal"), refetchInterval: 20_000 });
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["agenda-sinal"] });
    qc.invalidateQueries({ queryKey: ["inicio"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota }: { rota: string }) => api<{ envio?: string }>(rota, { corpo: {} }),
    onSuccess: (r) => {
      if (r?.envio) setMsg({ tipo: r.envio === "enviado" ? "ok" : "info", texto: r.envio === "enviado" ? "Pix reenviado na conversa." : `Pix ${r.envio}` });
      recarregar();
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  const copiar = (t: string) => navigator.clipboard?.writeText(t).then(() => setMsg({ tipo: "ok", texto: "Pix copia e cola copiado." }));

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const r = d.regra;

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            S3 · Agenda e <span className="sem-quebra">sinal <Ajuda id="agenda.sinal" /></span>
          </h1>
          <div className="sub">Horário livre do MedX, pré-reserva, Pix do sinal com prazo e confirmação no MedX quando o pagamento cai.</div>
        </div>
        <div className="acoes">
          <button className="botao" onClick={() => acao.mutate({ rota: "/api/agenda/conferir" })}>
            Conferir pagamentos agora
          </button>
          <Ajuda id="agenda.sinal.conferir" />
          {pode("cobranca:criar") && (
            <>
              <button className="botao primario" onClick={() => setNovaAberta(true)}>
                + Pré-reserva com sinal
              </button>
              <Ajuda id="agenda.sinal.novaPreReserva" />
            </>
          )}
        </div>
      </div>

      <div className="regra-sinal">
        <span>
          <b>Regra do sinal:</b> {r.percentual}% de {reais(r.valorConsulta)} = <b>{reais(r.valorSinal)}</b> pelo Pix, válido por {r.validadeHoras} h. Horários sugeridos a partir de{" "}
          {r.aPartirDias} dias. <Link to="/regras">Ajustar</Link> <Ajuda id="agenda.sinal.regra" />
        </span>
        <span className="mudo">
          {d.conferencia ? `Conferência automática: ${dataHora(d.conferencia.em)} · ${d.conferencia.resumo}` : "Conferência automática ainda não rodou"}
        </span>
      </div>
      {(!d.conectores.medx || !d.conectores.mercadoPago) && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          Para pré-reservar é preciso {[!d.conectores.medx && "o token do MedX", !d.conectores.mercadoPago && "o token do Mercado Pago"].filter(Boolean).join(" e ")}.
        </div>
      )}
      {(d.modos.cobranca !== "liberado" || d.modos.medxEscrita !== "liberado") && (
        <div className="aviso atencao" style={{ marginBottom: 12 }}>
          Ambiente com trava: gravação no MedX <b>{d.modos.medxEscrita}</b>, cobrança Pix <b>{d.modos.cobranca}</b>. Em “somente teste” só pacientes e números de teste. <Ajuda id="agenda.sinal.trava" />
        </div>
      )}
      {r.valorSinal == null && <div className="aviso erro" style={{ marginBottom: 12 }}>Defina o valor da consulta em <Link to="/regras">Regras</Link> para cobrar o sinal.</div>}
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}

      {novaAberta && (
        <NovaPreReserva
          conversaId={conversaId}
          valorSinal={r.valorSinal}
          aPartirDias={r.aPartirDias}
          fechar={() => setNovaAberta(false)}
          criada={(t) => {
            setMsg({ tipo: "ok", texto: t });
            setNovaAberta(false);
            recarregar();
          }}
        />
      )}

      <div className="quadro">
        {COLUNAS.map(([col, titulo]) => {
          const lista = d.cartoes.filter((c) => c.coluna === col);
          return (
            <section key={col} className="quadro-coluna">
              <h3>
                {titulo} <Ajuda id={`agenda.sinal.coluna.${col}`} /> <span className="contador">{lista.length}</span>
              </h3>
              {lista.length === 0 && <div className="mudo" style={{ fontSize: 13, padding: 8 }}>—</div>}
              {lista.map((c) => (
                <article key={c.id} className="cartao-sinal">
                  <b>{c.nome}</b>
                  <div className="mudo" style={{ fontSize: 12 }}>
                    {c.agendaInicio ? `${diaLongo(c.agendaInicio)} às ${hora(c.agendaInicio)}` : "sem horário"}
                    {c.profissionalNome ? ` · ${c.profissionalNome}` : ""}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
                    <b>{reais(c.valor)}</b>
                    {col === "aguardando" && <Contagem ate={c.expiraEm} />}
                    {col === "paga" && (
                      <span className={`pilula ${c.medxSituacao === "falhou" || c.medxSituacao === "cancelada" ? "p-vermelho" : "p-amarelo"}`}>
                        {c.medxSituacao === "bloqueada" ? "MedX travado neste ambiente" : c.medxSituacao === "falhou" ? "MedX falhou · nova tentativa" : c.medxSituacao === "cancelada" ? "pago sem horário" : "confirmando no MedX"}
                      </span>
                    )}
                    {col === "confirmada" && <span className="pilula p-verde">confirmação pronta na conversa</span>}
                    {col === "expirada" && <span className="pilula p-cinza">{c.status === "expirada" ? "Pix venceu" : c.status}</span>}
                  </div>
                  {c.medxErro && <div className="mudo" style={{ fontSize: 11, marginTop: 4 }}>{c.medxErro}</div>}
                  {c.pagaEm && <div className="mudo" style={{ fontSize: 11 }}>pago em {dataHora(c.pagaEm)}</div>}
                  <div className="acoes-linha" style={{ marginTop: 8 }}>
                    {col === "aguardando" && c.pixCopiaECola && (
                      <button className="botao" onClick={() => copiar(c.pixCopiaECola!)}>
                        Copiar Pix
                      </button>
                    )}
                    {col === "aguardando" && c.conversaId && pode("cobranca:criar") && (
                      <button className="botao" onClick={() => acao.mutate({ rota: `/api/agenda/cobrancas/${c.id}/reenviar` })}>
                        Reenviar
                      </button>
                    )}
                    {col === "aguardando" && pode("cobranca:criar") && (
                      <button className="botao perigo" onClick={() => confirm("Cancelar a pré-reserva e devolver a vaga?") && acao.mutate({ rota: `/api/agenda/cobrancas/${c.id}/cancelar` })}>
                        Cancelar
                      </button>
                    )}
                    {c.conversaId && (
                      <Link className="botao" to={`/conversas?c=${c.conversaId}`}>
                        Conversa
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>

      <PrimeirosContatos />
    </>
  );
}

function NovaPreReserva({
  conversaId,
  valorSinal,
  aPartirDias,
  fechar,
  criada,
}: {
  conversaId: string | null;
  valorSinal: number | null;
  aPartirDias: number;
  fechar: () => void;
  criada: (texto: string) => void;
}) {
  const conv = useQuery({
    queryKey: ["conversa", conversaId], placeholderData: undefined,
    queryFn: () => api<{ conversa: { nome: string; nomeWhatsapp: string | null; janelaAte: string | null }; paciente: { nome: string; medxId: number | null } | null }>(`/api/conversas/${conversaId}`),
    enabled: !!conversaId,
  });
  const profs = useQuery({ queryKey: ["agenda-profissionais"], queryFn: () => api<{ id: number; nome: string }[]>("/api/agenda/profissionais") });
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [prof, setProf] = useState<number | null>(null);
  const [aPartir, setAPartir] = useState(diaIso(new Date(Date.now() + aPartirDias * 86400_000)));
  const [slot, setSlot] = useState<string | null>(null);
  const [enviar, setEnviar] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (conv.data && !nome) setNome(conv.data.paciente?.nome ?? conv.data.conversa.nomeWhatsapp ?? "");
  }, [conv.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (profs.data?.length && prof == null) setProf(profs.data[0]!.id);
  }, [profs.data, prof]);

  const horarios = useQuery({
    queryKey: ["agenda-horarios", prof, aPartir], placeholderData: undefined,
    queryFn: () => api<Horarios>(`/api/agenda/horarios?profissionalId=${prof}&aPartirDe=${aPartir}&dias=7`),
    enabled: prof != null,
  });
  const porDia = useMemo(() => {
    const m = new Map<string, { inicio: string }[]>();
    for (const h of horarios.data?.horarios ?? []) {
      const k = diaIso(new Date(h.inicio));
      m.set(k, [...(m.get(k) ?? []), h]);
    }
    return [...m.entries()];
  }, [horarios.data]);

  const profNome = profs.data?.find((p) => p.id === prof)?.nome ?? null;
  const janelaAberta = !!conv.data?.conversa.janelaAte && new Date(conv.data.conversa.janelaAte).getTime() > Date.now();
  const criar = useMutation({
    mutationFn: () =>
      api<{ envio: string; pix: string | null }>("/api/agenda/pre-reservas", {
        corpo: { conversaId, nome, email: email || null, profissionalId: prof, profissionalNome: profNome, inicio: slot, enviarWhatsapp: enviar && !!conversaId },
      }),
    onSuccess: (r) => criada(`Pré-reserva feita e Pix gerado. Mensagem: ${r.envio}.`),
    onError: (e) => setErro((e as Error).message),
  });

  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h2>
        Nova pré-reserva com sinal <Ajuda id="agenda.sinal.form" />
        <button className="botao" style={{ marginLeft: "auto" }} onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </h2>
      <div className="form-conta" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <div className="campo">
          <label htmlFor="pr-nome">
            Nome completo <Ajuda id="agenda.sinal.form.nome" />
          </label>
          <input id="pr-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          {conv.data && <span className="ajuda">{conv.data.paciente?.medxId ? "já está no MedX" : "contato novo: será cadastrado no MedX"}</span>}
        </div>
        <div className="campo">
          <label htmlFor="pr-email">
            E-mail (pagador do Pix) <Ajuda id="agenda.sinal.form.email" />
          </label>
          <input id="pr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="opcional se houver e-mail padrão" />
        </div>
        <div className="campo">
          <label htmlFor="pr-prof">Profissional</label>
          <select id="pr-prof" value={prof ?? ""} onChange={(e) => { setProf(Number(e.target.value)); setSlot(null); }}>
            {profs.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          {profs.error && <span className="ajuda texto-vermelho">{(profs.error as Error).message}</span>}
        </div>
        <div className="campo">
          <label htmlFor="pr-data">
            A partir de <Ajuda id="agenda.sinal.form.aPartir" />
          </label>
          <input id="pr-data" type="date" value={aPartir} onChange={(e) => { setAPartir(e.target.value); setSlot(null); }} />
        </div>
      </div>
      <div className="rotulo-pequeno">
        Horários livres no MedX <Ajuda id="agenda.sinal.form.horarios" />
      </div>
      {horarios.isLoading && prof != null ? (
        <div className="mudo">Buscando…</div>
      ) : horarios.error ? (
        <div className="aviso erro">{(horarios.error as Error).message}</div>
      ) : porDia.length === 0 ? (
        <div className="mudo">Nenhum horário livre nesses 7 dias. Escolha outra data.</div>
      ) : (
        <div className="horarios">
          {porDia.map(([dia, lista]) => (
            <div key={dia} className="horarios-dia">
              <b>{diaLongo(`${dia}T12:00:00-03:00`)}</b>
              <div>
                {lista.map((h) => (
                  <button key={h.inicio} className={`chip ${slot === h.inicio ? "ativo" : ""}`} onClick={() => setSlot(h.inicio)}>
                    {hora(h.inicio)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {slot && (
        <div className="aviso info" style={{ marginTop: 10 }}>
          Pré-reservar <b>{diaLongo(slot)} às {hora(slot)}</b>
          {profNome ? ` com ${profNome}` : ""} e cobrar o sinal de <b>{reais(valorSinal)}</b>.
          {conversaId && (
            <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
              <input type="checkbox" checked={enviar} onChange={(e) => setEnviar(e.target.checked)} />
              Enviar a mensagem e o Pix na conversa agora{!janelaAberta ? " (janela de 24 h fechada: não vai sair)" : ""}
              <Ajuda id="agenda.sinal.form.enviar" />
            </label>
          )}
        </div>
      )}
      {erro && <div className="aviso erro" style={{ marginTop: 10 }}>{erro}</div>}
      <div className="acoes-linha" style={{ marginTop: 10 }}>
        <button className="botao primario" disabled={!slot || nome.trim().length < 3 || valorSinal == null || criar.isPending} onClick={() => { setErro(null); criar.mutate(); }}>
          {criar.isPending ? "Reservando…" : "Pré-reservar e gerar Pix"}
        </button>
        <Ajuda id="agenda.sinal.form.criar" />
        <button className="botao" onClick={fechar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
