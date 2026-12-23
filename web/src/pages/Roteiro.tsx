import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, dataHora, type Eu } from "../api";
import { CONTINGENCIA, PASSOS_ENSAIO, ROTEIRO } from "../roteiro";
import { Ajuda } from "../ajuda/Ajuda";
import { rotaLiberada } from "../acesso";

/** I1 · Roteiro de operação por perfil, volta ao manual e ensaio cronometrado. */

type Chave = keyof typeof ROTEIRO;
const DO_PERFIL: Record<Eu["perfil"], Chave> = { recepcao: "recepcao", comercial: "comercial", enfermagem: "enfermagem", direcao: "direcao", admin: "admin" };
const AJUDA_FALHA = {
  "Painel fora do ar": "sistema.roteiro.manual.painel",
  "MedX fora ou sem integração": "sistema.roteiro.manual.medx",
  "WhatsApp (Meta) fora": "sistema.roteiro.manual.whatsapp",
  "IA (Claude) fora": "sistema.roteiro.manual.ia",
  "Mercado Pago fora": "sistema.roteiro.manual.mercadopago",
} as const;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Roteiro({ eu, pode }: { eu: Eu; pode: (p: string) => boolean }) {
  const [aba, setAba] = useState<Chave | "manual" | "ensaio">(DO_PERFIL[eu.perfil]);
  const r = aba in ROTEIRO ? ROTEIRO[aba as Chave] : null;
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Roteiro de <span className="sem-quebra">operação <Ajuda id="sistema.roteiro" /></span>
          </h1>
          <div className="sub">O que cada perfil faz no dia e como voltar ao manual se alguma peça cair.</div>
        </div>
        <div className="acoes">
          <button className="botao" onClick={() => window.print()}>
            Imprimir
          </button>
          <Ajuda id="sistema.roteiro.imprimir" />
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }} className="sem-impressao">
        {(Object.keys(ROTEIRO) as Chave[]).map((k) => (
          <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setAba(k)}>
            {ROTEIRO[k].titulo}
          </button>
        ))}
        <button className={`chip ${aba === "manual" ? "ativo" : ""}`} onClick={() => setAba("manual")}>
          Volta ao manual
        </button>
        {pode("integracoes:ler") && (
          <button className={`chip ${aba === "ensaio" ? "ativo" : ""}`} onClick={() => setAba("ensaio")}>
            Ensaio cronometrado
          </button>
        )}
        <Ajuda id="sistema.roteiro.abas" />
      </div>

      {r && (
        <div className="cartao">
          <h2 style={{ marginBottom: 2 }}>
            {r.titulo} <Ajuda id="sistema.roteiro.perfil" />
          </h2>
          <div className="mudo" style={{ marginBottom: 12 }}>{r.quem}</div>
          {r.blocos.map((b) => (
            <div key={b.quando} style={{ marginBottom: 14 }}>
              <div className="rotulo-pequeno">{b.quando}</div>
              <ol className="roteiro-passos">
                {b.passos.map((p, i) => (
                  <li key={i}>
                    {p.texto} {p.tela && rotaLiberada(eu, p.tela) && <Link to={p.tela} className="sem-impressao">abrir</Link>}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {aba === "manual" && (
        <div className="g2">
          {CONTINGENCIA.map((c) => (
            <div key={c.falha} className="cartao">
              <h3>
                {c.falha}
                {c.falha in AJUDA_FALHA && <Ajuda id={AJUDA_FALHA[c.falha as keyof typeof AJUDA_FALHA]} />}
              </h3>
              <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>Sinal: {c.sinal}</div>
              <ul className="roteiro-passos">
                {c.manual.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {aba === "ensaio" && <Ensaio />}
    </>
  );
}

function Ensaio() {
  const qc = useQueryClient();
  const [inicio, setInicio] = useState<number | null>(null);
  const [marcas, setMarcas] = useState<number[]>([]);
  const [agora, setAgora] = useState(Date.now());
  const [obs, setObs] = useState("");
  useEffect(() => {
    if (!inicio) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [inicio]);
  const hist = useQuery({ queryKey: ["ensaios"], queryFn: () => api<{ em: string; usuario: string | null; dados: { segundos: number; passos: { passo: string; segundos: number }[]; observacao?: string | null } }[]>("/api/manual/ensaios") });
  const salvar = useMutation({
    mutationFn: () => {
      const passos = marcas.map((m, i) => ({ passo: PASSOS_ENSAIO[i]!, segundos: Math.round((m - (i ? marcas[i - 1]! : inicio!)) / 1000) }));
      return api("/api/manual/ensaio", { corpo: { segundos: Math.round((marcas[marcas.length - 1]! - inicio!) / 1000), passos, observacao: obs || null } });
    },
    onSuccess: () => {
      setInicio(null);
      setMarcas([]);
      setObs("");
      qc.invalidateQueries({ queryKey: ["ensaios"] });
    },
  });
  const decorrido = inicio ? Math.round(((marcas.length === PASSOS_ENSAIO.length ? marcas[marcas.length - 1]! : agora) - inicio) / 1000) : 0;
  return (
    <div className="g-larga">
      <div className="cartao">
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>
            Ensaio da volta ao manual <Ajuda id="sistema.roteiro.ensaio" />
          </h3>
          <b style={{ fontFamily: "var(--fonte-titulo)", fontSize: 30 }}>{mmss(decorrido)}</b>
        </div>
        {!inicio ? (
          <>
            <button className="botao primario" onClick={() => { setInicio(Date.now()); setAgora(Date.now()); }}>
              Começar o ensaio
            </button>
            <Ajuda id="sistema.roteiro.ensaioComecar" />
          </>
        ) : (
          <ol className="roteiro-passos">
            {PASSOS_ENSAIO.map((p, i) => (
              <li key={p} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <span style={{ opacity: i < marcas.length ? 0.6 : 1 }}>{p}</span>
                {i < marcas.length ? (
                  <span className="pilula p-verde">{mmss(Math.round((marcas[i]! - (i ? marcas[i - 1]! : inicio)) / 1000))}</span>
                ) : i === marcas.length ? (
                  <button className="botao" onClick={() => setMarcas([...marcas, Date.now()])}>
                    Feito
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {inicio && marcas.length === PASSOS_ENSAIO.length && (
          <div style={{ marginTop: 10 }}>
            <div className="campo">
              <label htmlFor="ens-obs">
                O que travou? <Ajuda id="sistema.roteiro.ensaioObs" />
              </label>
              <textarea id="ens-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
            </div>
            <button className="botao primario" disabled={salvar.isPending} onClick={() => salvar.mutate()}>
              Salvar o ensaio
            </button>
            <Ajuda id="sistema.roteiro.ensaioSalvar" />
          </div>
        )}
      </div>
      <div className="cartao">
        <h3>
          Ensaios anteriores <Ajuda id="sistema.roteiro.ensaios" />
        </h3>
        {!hist.data?.length ? (
          <div className="mudo">Nenhum ensaio registrado. O primeiro está previsto para a fase de segurança (17/12).</div>
        ) : (
          <ul className="lista-simples">
            {hist.data.map((h) => (
              <li key={h.em} style={{ display: "block" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <b>{dataHora(h.em)}</b>
                  <b>{mmss(h.dados.segundos)}</b>
                </div>
                <div className="mudo" style={{ fontSize: 12 }}>
                  {h.usuario}
                  {h.dados.observacao ? ` · ${h.dados.observacao}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
