import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Ajuda } from "../ajuda/Ajuda";
import { api, dataHora } from "../api";
import { BotaoExcel } from "./BotaoExcel";
import { clicavel, MenuCaixa, MenuContasCategoria, useMenu, type FocoCaixa } from "./FinanceiroDetalhe";

/** Categorias das despesas (as mesmas chaves do servidor: services/categorias.ts). */
export const CATEGORIAS: Record<string, string> = {
  pessoal: "Pessoal e pró-labore",
  aluguel: "Aluguel e condomínio",
  consumo: "Energia, água, internet e telefone",
  insumos: "Insumos, medicamentos e materiais",
  marketing: "Marketing e divulgação",
  impostos: "Impostos e taxas",
  servicos: "Contabilidade e serviços",
  manutencao: "Equipamentos e manutenção",
  sistemas: "Sistemas e assinaturas",
  tarifas: "Tarifas bancárias e juros",
  outros: "Outros",
};

const reais = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBr = (d: string | null | undefined) => (d ? d.split("-").reverse().join("/") : "—");
const mesBr = (m: string) => {
  const [a, mm] = m.split("-");
  return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(mm) - 1]}/${a}`;
};
const mesesRecentes = (n: number) => {
  const out: string[] = [];
  const d = new Date();
  for (let i = 0; i < n; i++) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
};

function Mensagem({ msg }: { msg: { tipo: "ok" | "erro" | "info"; texto: string } | null }) {
  return msg ? <div className={`aviso ${msg.tipo}`} style={{ marginTop: 8 }}>{msg.texto}</div> : null;
}

export function SeletorCategoria({ valor, mudar, id, vazio = "Automática" }: { valor: string; mudar: (v: string) => void; id?: string; vazio?: string }) {
  return (
    <select id={id} value={valor} onChange={(e) => mudar(e.target.value)}>
      <option value="">{vazio}</option>
      {Object.entries(CATEGORIAS).map(([k, n]) => (
        <option key={k} value={k}>
          {n}
        </option>
      ))}
    </select>
  );
}

// ───────────── Categorias do mês ─────────────

interface Gastos {
  mes: string;
  itens: { categoria: string; nome: string; pago: number; aberto: number; socia: number }[];
  total: { pago: number; aberto: number; socia: number };
}

type Coluna = "pago" | "aberto" | "socia" | null;
export function GastosPorCategoria({ abrirConta }: { abrirConta: (id: string, paga: boolean, centro?: string) => void }) {
  const [mes, setMes] = useState(mesesRecentes(1)[0]!);
  const menu = useMenu<{ categoria: string | null; nome: string | null; coluna: Coluna }>();
  // Cada número da tabela abre, logo abaixo dele, o menu com a lista das contas que o compõem.
  const celula = (categoria: string | null, nome: string | null, coluna: Coluna, rotulo: string) =>
    clicavel((el) => menu.abrir(el, { categoria, nome, coluna }), rotulo);
  const q = useQuery({ queryKey: ["fin-categorias", mes], queryFn: () => api<Gastos>(`/api/financeiro/categorias?mes=${mes}`) });
  const d = q.data;
  const maior = d ? Math.max(1, ...d.itens.map((i) => i.pago + i.aberto)) : 1;
  return (
    <div className="cartao">
      {menu.aberto && <MenuContasCategoria ancora={menu.aberto.ancora} mes={mes} {...menu.aberto.item} fechar={menu.fechar} abrirConta={abrirConta} />}
      <h2 style={{ flexWrap: "wrap" }}>
        Para onde vai o dinheiro <Ajuda id="financeiro.categorias" />
        <select aria-label="Mês" value={mes} onChange={(e) => setMes(e.target.value)} style={{ marginLeft: "auto", width: "auto" }}>
          {mesesRecentes(12).map((m) => (
            <option key={m} value={m}>
              {mesBr(m)}
            </option>
          ))}
        </select>
        {d && d.itens.length > 0 && (
          <BotaoExcel
            titulo={`Para onde vai o dinheiro ${mesBr(mes)}`}
            sub="Clínica: pagas no mês e em aberto com vencimento no mês. Sócia à parte."
            ajuda="financeiro.categorias.excel"
            montar={() => ({
              colunas: [{ t: "Categoria" }, { t: "Pago", num: true }, { t: "Em aberto", num: true }, { t: "Total da clínica", num: true }, { t: "Sócia", num: true }],
              linhas: d.itens.map((i) => [i.nome, reais(i.pago), reais(i.aberto), reais(i.pago + i.aberto), reais(i.socia)]),
              totais: [["Total", reais(d.total.pago), reais(d.total.aberto), reais(d.total.pago + d.total.aberto), reais(d.total.socia)]],
            })}
          />
        )}
      </h2>
      <div className="mudo" style={{ fontSize: 12, marginBottom: 8 }}>
        Clínica: pagas no mês e em aberto com vencimento no mês. As contas da sócia aparecem à parte. A categoria vem do fornecedor (a última escolhida para ele) ou das palavras da conta; corrija na própria conta.
      </div>
      {q.isLoading ? (
        <div className="vazio">Carregando…</div>
      ) : !d || d.itens.length === 0 ? (
        <div className="vazio">Nenhuma conta neste mês.</div>
      ) : (
        <table className="tabela">
          <thead>
            <tr>
              <th>Categoria</th>
              <th className="num">Pago</th>
              <th className="num">Em aberto</th>
              <th style={{ width: "30%" }} aria-hidden />
              <th className="num">Sócia</th>
            </tr>
          </thead>
          <tbody>
            {d.itens.map((i) => (
              <tr key={i.categoria}>
                <td className="celula-clicavel" {...celula(i.categoria, i.nome, null, `Ver todas as contas de ${i.nome}`)}>{i.nome}</td>
                <td className="num celula-clicavel" {...celula(i.categoria, i.nome, "pago", `Ver as contas pagas de ${i.nome}`)}>{reais(i.pago)}</td>
                <td className={`num ${i.aberto ? "celula-clicavel" : ""}`} {...(i.aberto ? celula(i.categoria, i.nome, "aberto", `Ver as contas em aberto de ${i.nome}`) : {})}>{i.aberto ? reais(i.aberto) : "—"}</td>
                <td aria-hidden>
                  <div style={{ display: "flex", height: 10, borderRadius: 3, overflow: "hidden", background: "#efe7d8" }}>
                    <div style={{ width: `${(i.pago / maior) * 100}%`, background: "#8a6d3b" }} />
                    <div style={{ width: `${(i.aberto / maior) * 100}%`, background: "#d9c29a" }} />
                  </div>
                </td>
                <td className={`num mudo ${i.socia ? "celula-clicavel" : ""}`} {...(i.socia ? celula(i.categoria, i.nome, "socia", `Ver as contas da sócia em ${i.nome}`) : {})}>{i.socia ? reais(i.socia) : "—"}</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700 }}>
              <td className="celula-clicavel" {...celula(null, null, null, "Ver todas as contas do mês")}>Total</td>
              <td className="num celula-clicavel" {...celula(null, null, "pago", "Ver todas as contas pagas do mês")}>{reais(d.total.pago)}</td>
              <td className="num celula-clicavel" {...celula(null, null, "aberto", "Ver todas as contas em aberto do mês")}>{reais(d.total.aberto)}</td>
              <td />
              <td className="num celula-clicavel" {...celula(null, null, "socia", "Ver todas as contas da sócia do mês")}>{reais(d.total.socia)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

// ───────────── Contas fixas ─────────────

interface Fixa {
  id: string;
  fornecedor: string;
  descricao: string | null;
  valor: number | null;
  valorVariavel: boolean;
  diaVencimento: number;
  categoria: string | null;
  categoriaNome: string | null;
  centro: "clinica" | "socia";
  ativa: boolean;
  vencimentoDoMes: string;
  contaDoMes: { id: string; status: string; valor: number | null } | null;
}

const fixaVazia = { fornecedor: "", descricao: "", valor: "", valorVariavel: false, diaVencimento: "10", categoria: "", centro: "clinica", ativa: true };
type FormFixa = typeof fixaVazia;

function FormularioFixa({ inicial, salvar, cancelar }: { inicial: FormFixa; salvar: (f: FormFixa) => Promise<void>; cancelar: () => void }) {
  const [f, setF] = useState(inicial);
  const set = <K extends keyof FormFixa>(k: K, v: FormFixa[K]) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="form-conta" style={{ marginBottom: 10 }}>
      <div className="campo">
        <label htmlFor="fx-forn">Fornecedor</label>
        <input id="fx-forn" value={f.fornecedor} onChange={(e) => set("fornecedor", e.target.value)} placeholder="Ex.: Imobiliária, Enel, Contador" />
      </div>
      <div className="campo">
        <label htmlFor="fx-desc">Descrição</label>
        <input id="fx-desc" value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="Ex.: aluguel da sala" />
      </div>
      <div className="campo">
        <label htmlFor="fx-valor">{f.valorVariavel ? "Valor estimado (R$)" : "Valor (R$)"}</label>
        <input id="fx-valor" type="number" step="0.01" min="0" value={f.valor} onChange={(e) => set("valor", e.target.value)} />
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: 400, fontSize: 13, marginTop: 4 }}>
          <input type="checkbox" checked={f.valorVariavel} onChange={(e) => set("valorVariavel", e.target.checked)} /> Valor muda todo mês (energia, água…) <Ajuda id="financeiro.fixas.variavel" />
        </label>
      </div>
      <div className="campo">
        <label htmlFor="fx-dia">Vence todo dia <Ajuda id="financeiro.fixas.dia" /></label>
        <input id="fx-dia" type="number" min="1" max="31" value={f.diaVencimento} onChange={(e) => set("diaVencimento", e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor="fx-cat">Categoria <Ajuda id="financeiro.campo.categoria" /></label>
        <SeletorCategoria id="fx-cat" valor={f.categoria} mudar={(v) => set("categoria", v)} vazio="Escolha…" />
      </div>
      <div className="campo">
        <label htmlFor="fx-centro">Centro <Ajuda id="financeiro.campo.centro" /></label>
        <select id="fx-centro" value={f.centro} onChange={(e) => set("centro", e.target.value)}>
          <option value="clinica">Clínica</option>
          <option value="socia">Sócia</option>
        </select>
      </div>
      <div className="acoes-linha" style={{ gridColumn: "1 / -1" }}>
        <button className="botao primario" disabled={!f.fornecedor.trim()} onClick={() => salvar(f)}>
          Salvar
        </button>
        <button className="botao" onClick={cancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function ContasFixas({ pode, recarregarContas, abrirConta }: { pode: (p: string) => boolean; recarregarContas: () => void; abrirConta: (id: string, paga: boolean, centro?: string) => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fin-fixas"], queryFn: () => api<{ antecedencia: number; totalMensal: number; fixas: Fixa[] }>("/api/financeiro/fixas") });
  const [editando, setEditando] = useState<string | "nova" | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const podeEditar = pode("financeiro:aprovar");
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["fin-fixas"] });
    recarregarContas();
  };
  const salvar = (id?: string) => async (f: FormFixa) => {
    try {
      const corpo = {
        fornecedor: f.fornecedor.trim(),
        descricao: f.descricao.trim() || null,
        valor: f.valor ? Number(f.valor) : null,
        valorVariavel: f.valorVariavel,
        diaVencimento: Number(f.diaVencimento),
        categoria: f.categoria || null,
        centro: f.centro as "clinica" | "socia",
        ativa: f.ativa,
      };
      const r = await api<{ geradas: number }>(id ? `/api/financeiro/fixas/${id}` : "/api/financeiro/fixas", { corpo, metodo: id ? "PATCH" : "POST" });
      setMsg({ tipo: "ok", texto: `Conta fixa salva.${r.geradas ? ` ${r.geradas} conta(s) do mês já entraram em Contas a pagar.` : ""}` });
      setEditando(null);
      recarregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  const alternar = async (x: Fixa) => {
    try {
      await api(`/api/financeiro/fixas/${x.id}`, {
        metodo: "PATCH",
        corpo: { fornecedor: x.fornecedor, descricao: x.descricao, valor: x.valor, valorVariavel: x.valorVariavel, diaVencimento: x.diaVencimento, categoria: x.categoria, centro: x.centro, ativa: !x.ativa },
      });
      recarregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  const d = q.data;
  return (
    <div className="cartao">
      <h2 style={{ flexWrap: "wrap" }}>
        Contas fixas do mês <Ajuda id="financeiro.fixas" />
        {d && d.fixas.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {d && d.fixas.length > 0 && (
          <BotaoExcel
            titulo="Contas fixas"
            sub={`Total por mês das ativas: ${reais(d.totalMensal)}`}
            ajuda="financeiro.fixas.excel"
            montar={() => ({
              colunas: [{ t: "Conta" }, { t: "Centro" }, { t: "Categoria" }, { t: "Descrição" }, { t: "Dia do vencimento", num: true }, { t: "Valor", num: true }, { t: "Tipo de valor" }, { t: "Situação" }, { t: "Este mês" }, { t: "Vencimento deste mês" }],
              linhas: d.fixas.map((x) => [
                x.fornecedor,
                x.centro === "socia" ? "sócia" : "clínica",
                x.categoriaNome ?? "",
                x.descricao ?? "",
                x.diaVencimento,
                reais(x.valor),
                x.valorVariavel ? "estimado" : "fixo",
                x.ativa ? "ativa" : "pausada",
                !x.ativa ? "" : x.contaDoMes ? (x.contaDoMes.status === "paga" ? "paga" : "na fila") : "ainda não entrou",
                dataBr(x.vencimentoDoMes),
              ]),
              totais: [["Total por mês (ativas)", null, null, null, null, reais(d.totalMensal)]],
            })}
          />
        )}
        {podeEditar && editando !== "nova" && (
          <button className="botao primario" style={{ marginLeft: d && d.fixas.length > 0 ? undefined : "auto" }} onClick={() => setEditando("nova")}>
            + Conta fixa
          </button>
        )}
        {podeEditar && editando !== "nova" && <Ajuda id="financeiro.fixas.nova" />}
      </h2>
      <div className="mudo" style={{ fontSize: 12, marginBottom: 8 }}>
        Entram sozinhas em Contas a pagar {d?.antecedencia ?? 10} dias antes do vencimento (regra ajustável em Regras). Conta de valor variável entra com o valor estimado para revisar; quando o boleto do mês chega pelo e-mail ou é enviado, ele completa essa mesma conta.
      </div>
      {editando === "nova" && <FormularioFixa inicial={fixaVazia} salvar={salvar()} cancelar={() => setEditando(null)} />}
      {q.isLoading ? (
        <div className="vazio">Carregando…</div>
      ) : !d || d.fixas.length === 0 ? (
        <div className="vazio">Nenhuma conta fixa cadastrada. Cadastre aluguel, energia, internet, salários, contador…</div>
      ) : (
        <div className="rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th>Conta</th>
                <th>Vence</th>
                <th className="num">Valor</th>
                <th>Este mês <Ajuda id="financeiro.fixas.esteMes" /></th>
                <th>{podeEditar && <Ajuda id="financeiro.fixas.acoes" />}</th>
              </tr>
            </thead>
            <tbody>
              {d.fixas.map((x) => (
                <Fragment key={x.id}>
                  <tr style={{ opacity: x.ativa ? 1 : 0.5 }}>
                    <td>
                      <b>{x.fornecedor}</b> {x.centro === "socia" && <span className="pilula p-roxo">sócia</span>}
                      <div className="mudo" style={{ fontSize: 12 }}>{[x.categoriaNome, x.descricao].filter(Boolean).join(" · ") || "sem categoria"}</div>
                    </td>
                    <td>dia {x.diaVencimento}</td>
                    <td className="num">
                      {reais(x.valor)}
                      {x.valorVariavel && <div className="mudo" style={{ fontSize: 11 }}>estimado</div>}
                    </td>
                    <td>
                      {!x.ativa ? (
                        <span className="pilula p-cinza">pausada</span>
                      ) : x.contaDoMes ? (
                        // A conta deste mês já existe: clicar leva até ela em Contas a pagar.
                        <span
                          className={`pilula ${x.contaDoMes.status === "paga" ? "p-verde" : "p-amarelo"}`}
                          {...clicavel(() => abrirConta(x.contaDoMes!.id, x.contaDoMes!.status === "paga", x.centro), `Abrir a conta de ${x.fornecedor} deste mês em Contas a pagar`, false, false)}
                        >
                          {x.contaDoMes.status === "paga" ? "paga" : "na fila"} ›
                        </span>
                      ) : (
                        <span className="mudo" style={{ fontSize: 12 }}>entra perto de {dataBr(x.vencimentoDoMes)}</span>
                      )}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {podeEditar && (
                        <>
                          <button className="botao" onClick={() => setEditando(editando === x.id ? null : x.id)}>
                            Editar
                          </button>{" "}
                          <button className="botao" onClick={() => alternar(x)}>
                            {x.ativa ? "Pausar" : "Retomar"}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                  {editando === x.id && (
                    <tr>
                      <td colSpan={5} style={{ background: "#fbf4e6" }}>
                        <FormularioFixa
                          inicial={{
                            fornecedor: x.fornecedor,
                            descricao: x.descricao ?? "",
                            valor: x.valor != null ? String(x.valor) : "",
                            valorVariavel: x.valorVariavel,
                            diaVencimento: String(x.diaVencimento),
                            categoria: x.categoria ?? "",
                            centro: x.centro,
                            ativa: x.ativa,
                          }}
                          salvar={salvar(x.id)}
                          cancelar={() => setEditando(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              <tr style={{ fontWeight: 700 }}>
                <td>Total por mês (ativas)</td>
                <td />
                <td className="num">{reais(d.totalMensal)}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <Mensagem msg={msg} />
    </div>
  );
}

// ───────────── Previsão de caixa ─────────────

interface Previsao {
  hoje: string;
  saldoAtual: { valor: number; data: string } | null;
  serie: { dia: string; entradas: number; saidas: number; medx: number; consultas: number; contas: number; fixas: number; saldo: number }[];
  em30: { entradas: number; saidas: number; saldoFinal: number };
  em60: { entradas: number; saidas: number; saldoFinal: number };
  menorSaldo: { dia: string; saldo: number };
  consultasAgendadas: number;
  medx: { conectado: boolean; aReceberVencido: number | null; aPagarEmAberto: number | null };
  avisos: string[];
}

export function PrevisaoCaixa({ pode, abrirConta }: { pode: (p: string) => boolean; abrirConta: (id: string, paga: boolean, centro?: string) => void }) {
  const qc = useQueryClient();
  const menu = useMenu<{ de: string; ate: string; titulo: string; foco: FocoCaixa }>();
  const q = useQuery({ queryKey: ["fin-previsao"], queryFn: () => api<Previsao>("/api/financeiro/previsao") });
  const [saldo, setSaldo] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const d = q.data;
  useEffect(() => {
    if (d?.saldoAtual && saldo === "") setSaldo(String(d.saldoAtual.valor));
  }, [d?.saldoAtual]); // eslint-disable-line react-hooks/exhaustive-deps
  const semanas = useMemo(() => {
    if (!d) return [];
    const out: { de: string; ate: string; entradas: number; saidas: number; medx: number; consultas: number; contas: number; fixas: number; saldo: number }[] = [];
    for (let i = 0; i < d.serie.length; i += 7) {
      const s = d.serie.slice(i, i + 7);
      const soma = (k: "entradas" | "saidas" | "medx" | "consultas" | "contas" | "fixas") => s.reduce((a, x) => a + x[k], 0);
      out.push({ de: s[0]!.dia, ate: s[s.length - 1]!.dia, entradas: soma("entradas"), saidas: soma("saidas"), medx: soma("medx"), consultas: soma("consultas"), contas: soma("contas"), fixas: soma("fixas"), saldo: s[s.length - 1]!.saldo });
    }
    return out;
  }, [d]);
  const salvarSaldo = async () => {
    try {
      await api("/api/financeiro/saldo", { metodo: "PUT", corpo: { valor: Number(saldo.replace(",", ".")) } });
      setMsg({ tipo: "ok", texto: "Saldo salvo." });
      qc.invalidateQueries({ queryKey: ["fin-previsao"] });
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  if (q.isLoading) return <div className="cartao"><div className="vazio">Calculando a previsão…</div></div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  if (!d) return null;
  const negativo = d.saldoAtual && d.menorSaldo.saldo < 0;
  const ultimo = d.serie[d.serie.length - 1]?.dia ?? d.hoje;
  const dia30 = d.serie[Math.min(29, d.serie.length - 1)]?.dia ?? d.hoje;
  // O menor saldo abre a semana da tabela em que ele cai (o dia fica dentro dela).
  const semanaDoMenor = semanas.find((s) => d.menorSaldo.dia >= s.de && d.menorSaldo.dia <= s.ate);
  const abrir = (el: HTMLElement, de: string, ate: string, titulo: string, foco: FocoCaixa) => menu.abrir(el, { de, ate, titulo, foco });
  return (
    <div className="cartao">
      {menu.aberto && <MenuCaixa ancora={menu.aberto.ancora} {...menu.aberto.item} fechar={menu.fechar} abrirConta={abrirConta} />}
      <h2>
        Previsão de caixa · próximos 60 dias <Ajuda id="financeiro.previsao" />
        {semanas.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {semanas.length > 0 && (
          <BotaoExcel
            titulo="Previsão de caixa por semana"
            sub={d.saldoAtual ? `Saldo em conta informado: ${reais(d.saldoAtual.valor)} em ${dataBr(d.saldoAtual.data)}` : "Saldo em conta ainda não informado: a última coluna é o acumulado"}
            ajuda="financeiro.previsao.excel"
            montar={() => ({
              colunas: [{ t: "De" }, { t: "Até" }, { t: "A receber no MedX", num: true }, { t: "Consultas agendadas", num: true }, { t: "Contas a pagar", num: true }, { t: "Contas fixas", num: true }, { t: d.saldoAtual ? "Saldo no fim" : "Acumulado", num: true }],
              // Saídas com sinal de menos, como na tela.
              linhas: semanas.map((s) => [dataBr(s.de), dataBr(s.ate), reais(s.medx), reais(s.consultas), reais(s.contas ? -s.contas : 0), reais(s.fixas ? -s.fixas : 0), reais(s.saldo)]),
              totais: [
                [
                  "Total dos 60 dias",
                  null,
                  reais(semanas.reduce((a, s) => a + s.medx, 0)),
                  reais(semanas.reduce((a, s) => a + s.consultas, 0)),
                  reais(0 - semanas.reduce((a, s) => a + s.contas, 0) || 0),
                  reais(0 - semanas.reduce((a, s) => a + s.fixas, 0) || 0),
                  reais(semanas[semanas.length - 1]!.saldo),
                ],
              ],
            })}
          />
        )}
      </h2>
      <div className="linha-instrucao" style={{ marginBottom: 10, flexWrap: "wrap" }}>
        <label htmlFor="saldo-atual" style={{ fontWeight: 600 }}>Saldo em conta hoje (R$) <Ajuda id="financeiro.previsao.saldo" /></label>
        <input id="saldo-atual" type="number" step="0.01" value={saldo} onChange={(e) => setSaldo(e.target.value)} disabled={!pode("financeiro:aprovar")} style={{ flex: "0 0 160px" }} />
        {pode("financeiro:aprovar") && (
          <button className="botao" disabled={saldo === "" || Number(saldo) === d.saldoAtual?.valor} onClick={salvarSaldo}>
            Salvar saldo
          </button>
        )}
        <span className="mudo" style={{ fontSize: 12 }}>{d.saldoAtual ? `informado para ${dataBr(d.saldoAtual.data)}` : "ainda não informado"}</span>
      </div>
      <div className="kpis kpis-dinheiro">
        <div className="kpi" {...clicavel((el) => abrir(el, d.hoje, dia30, "Entradas previstas em 30 dias", "entradas"), "Ver as entradas previstas em 30 dias")}>
          <Valor texto={reais(d.em30.entradas)} />
          <span>entradas previstas em 30 dias <Ajuda id="financeiro.previsao.entradas" /></span>
        </div>
        <div className="kpi" {...clicavel((el) => abrir(el, d.hoje, dia30, "Saídas previstas em 30 dias", "saidas"), "Ver as saídas previstas em 30 dias")}>
          <Valor texto={reais(d.em30.saidas)} />
          <span>saídas previstas em 30 dias <Ajuda id="financeiro.previsao.saidas" /></span>
        </div>
        <div className="kpi" {...clicavel((el) => abrir(el, d.hoje, dia30, d.saldoAtual ? "Saldo previsto em 30 dias" : "Resultado dos 30 dias", "saldo"), "Ver o que entra e sai em 30 dias")}>
          <Valor texto={d.saldoAtual ? reais(d.em30.saldoFinal) : reais(d.em30.entradas - d.em30.saidas)} />
          <span>{d.saldoAtual ? "saldo previsto em 30 dias" : "resultado dos 30 dias"} <Ajuda id="financeiro.previsao.saldoFuturo" /></span>
        </div>
        <div className="kpi" {...clicavel((el) => abrir(el, d.hoje, ultimo, d.saldoAtual ? "Saldo previsto em 60 dias" : "Resultado dos 60 dias", "saldo"), "Ver o que entra e sai em 60 dias")}>
          <Valor texto={d.saldoAtual ? reais(d.em60.saldoFinal) : reais(d.em60.entradas - d.em60.saidas)} />
          <span>{d.saldoAtual ? "saldo previsto em 60 dias" : "resultado dos 60 dias"} <Ajuda id="financeiro.previsao.saldoFuturo" /></span>
        </div>
        <div
          className={`kpi ${negativo ? "destaque" : ""}`}
          {...clicavel(
            (el) =>
              semanaDoMenor
                ? abrir(el, semanaDoMenor.de, semanaDoMenor.ate, `Semana de ${dataBr(semanaDoMenor.de).slice(0, 5)} a ${dataBr(semanaDoMenor.ate).slice(0, 5)} (menor saldo em ${dataBr(d.menorSaldo.dia).slice(0, 5)})`, "periodo")
                : abrir(el, d.menorSaldo.dia, d.menorSaldo.dia, `O que entra e sai em ${dataBr(d.menorSaldo.dia)}`, "periodo"),
            "Ver a semana do menor saldo",
          )}
        >
          <Valor texto={d.saldoAtual ? reais(d.menorSaldo.saldo) : "—"} />
          <span>menor saldo · {dataBr(d.menorSaldo.dia)} <Ajuda id="financeiro.previsao.menor" /></span>
        </div>
      </div>
      {negativo && <div className="aviso erro" style={{ marginBottom: 8 }}>O saldo previsto fica negativo em {dataBr(d.menorSaldo.dia)}. Antecipe recebimentos ou adie pagamentos.</div>}
      <div className="rolagem" id="previsao-semanas">
        <table className="tabela">
          <thead>
            <tr>
              <th>Semana <Ajuda id="financeiro.previsao.tabela" /></th>
              <th className="num">A receber no MedX</th>
              <th className="num">Consultas agendadas</th>
              <th className="num">Contas a pagar</th>
              <th className="num">Contas fixas</th>
              <th className="num">{d.saldoAtual ? "Saldo no fim" : "Acumulado"}</th>
            </tr>
          </thead>
          <tbody>
            {semanas.map((s) => (
              <tr key={s.de} {...clicavel((el) => abrir(el, s.de, s.ate, `Semana de ${dataBr(s.de).slice(0, 5)} a ${dataBr(s.ate).slice(0, 5)}`, "periodo"), `Ver o que entra e sai na semana de ${dataBr(s.de).slice(0, 5)}`)}>
                <td>
                  {dataBr(s.de).slice(0, 5)} a {dataBr(s.ate).slice(0, 5)}
                </td>
                <td className="num">{s.medx ? reais(s.medx) : "—"}</td>
                <td className="num">{s.consultas ? reais(s.consultas) : "—"}</td>
                <td className="num">{s.contas ? `− ${reais(s.contas)}` : "—"}</td>
                <td className="num">{s.fixas ? `− ${reais(s.fixas)}` : "—"}</td>
                <td className={`num ${s.saldo < 0 ? "texto-vermelho" : ""}`} style={{ fontWeight: 700 }}>
                  {reais(s.saldo)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
        Entradas: o que o MedX tem a receber em aberto (parcelas de protocolos e faturas) e as {d.consultasAgendadas} consultas já agendadas pelo valor da consulta, menos o sinal já pago. Saídas: contas a pagar da clínica em aberto (as vencidas contam hoje) e as contas fixas dos meses que ainda não entraram. Contas da sócia ficam de fora.
        {d.medx.aReceberVencido ? ` Há ${reais(d.medx.aReceberVencido)} a receber já vencido no MedX (não somado).` : ""}
        {d.medx.aPagarEmAberto ? ` O MedX também tem ${reais(d.medx.aPagarEmAberto)} a pagar em aberto nesse período, lançado direto nele (não somado: confira se não são as mesmas contas do painel).` : ""}
      </div>
      {d.avisos.map((a) => (
        <div key={a} className="aviso info" style={{ marginTop: 6 }}>
          {a}
        </div>
      ))}
      <Mensagem msg={msg} />
    </div>
  );
}

// ───────────── Fechamento do mês e resumo da direção ─────────────

interface Resumo {
  hoje: string;
  frequencia: "diario" | "semanal" | "desligado";
  assunto: string;
  html: string;
  contagem: { vencidas: number; vencem: number; aprovar: number; revisar?: number; semMedx: number };
  destinatarios: string[];
  podeEnviar: boolean;
  ultimoEnvio: { em: string; ok: boolean; resumo: string } | null;
}

export function FechamentoEResumo({ pode }: { pode: (p: string) => boolean }) {
  const [mes, setMes] = useState(mesesRecentes(2)[1]!);
  const [verPrevia, setVerPrevia] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["fin-resumo"], queryFn: () => api<Resumo>("/api/financeiro/resumo") });
  const enviar = useMutation({
    mutationFn: () => api<{ para: number }>("/api/financeiro/resumo/enviar", { corpo: {} }),
    onSuccess: (r) => {
      setMsg({ tipo: "ok", texto: `Resumo enviado para ${r.para} pessoa(s).` });
      qc.invalidateQueries({ queryKey: ["fin-resumo"] });
    },
    onError: (e) => {
      setMsg({ tipo: "erro", texto: (e as Error).message });
      qc.invalidateQueries({ queryKey: ["fin-resumo"] });
    },
  });
  const r = q.data;
  return (
    <div className="grade g-objecoes fechamento-grade">
      <div className="cartao">
        <h2>Fechamento do mês para o contador <Ajuda id="financeiro.fechamento" /></h2>
        <p className="mudo" style={{ fontSize: 13 }}>
          Um arquivo ZIP com a planilha do mês (contas pagas com categoria, nota, parcela e como foram pagas; resumo por categoria; o que ficou em aberto) e os documentos: o boleto ou a nota de cada conta e o comprovante do pagamento. Anexe o comprovante na própria conta (botão “Anexar comprovante”).
        </p>
        <div className="linha-instrucao" style={{ flexWrap: "wrap" }}>
          <select aria-label="Mês do fechamento" value={mes} onChange={(e) => setMes(e.target.value)} style={{ flex: "0 0 140px" }}>
            {mesesRecentes(12).map((m) => (
              <option key={m} value={m}>
                {mesBr(m)}
              </option>
            ))}
          </select>
          <a className="botao primario" href={`/api/financeiro/fechamento?mes=${mes}`} download>
            Baixar fechamento de {mesBr(mes)}
          </a>
          <Ajuda id="financeiro.fechamento.baixar" />
        </div>
      </div>
      <div className="cartao">
        <h2>Resumo por e-mail para a direção <Ajuda id="financeiro.resumo" /></h2>
        {!r ? (
          <div className="vazio">Carregando…</div>
        ) : (
          <>
            <div className="linha-kv">
              <span>Frequência</span>
              <b>{{ diario: "diário (dias úteis, 7h10)", semanal: "semanal (segunda, 7h10)", desligado: "desligado" }[r.frequencia]}</b>
            </div>
            <div className="linha-kv">
              <span>Para</span>
              <b style={{ textAlign: "right" }}>{r.destinatarios.length ? r.destinatarios.join(", ") : "ninguém (cadastre a direção)"}</b>
            </div>
            <div className="linha-kv">
              <span>Hoje</span>
              <b>
                {r.contagem.vencidas} vencida(s) · {r.contagem.vencem} vencendo · {r.contagem.aprovar} para aprovar{r.contagem.revisar ? ` · ${r.contagem.revisar} a revisar` : ""}
              </b>
            </div>
            {r.ultimoEnvio && (
              <div className="mudo" style={{ fontSize: 12, marginTop: 6 }}>
                Último envio: {dataHora(r.ultimoEnvio.em)} · {r.ultimoEnvio.ok || /^não /.test(r.ultimoEnvio.resumo) ? "" : "não enviado: "}
                {r.ultimoEnvio.resumo}
              </div>
            )}
            {!r.podeEnviar && (
              <div className="aviso info" style={{ marginTop: 8 }}>
                O e-mail sai pela própria caixa de cobranças, seja Gmail ou Microsoft 365, assim que o acesso a ela estiver configurado com permissão de envio. Até lá, a prévia mostra o que seria enviado.
              </div>
            )}
            <div className="acoes-linha" style={{ marginTop: 8 }}>
              <button className="botao" onClick={() => setVerPrevia(!verPrevia)}>
                {verPrevia ? "Esconder prévia" : "Ver prévia do e-mail"}
              </button>
              <Ajuda id="financeiro.resumo.previa" />
              {pode("financeiro:aprovar") && r.podeEnviar && (
                <button className="botao primario" disabled={enviar.isPending} onClick={() => enviar.mutate()}>
                  Enviar agora
                </button>
              )}
              {pode("financeiro:aprovar") && r.podeEnviar && <Ajuda id="financeiro.resumo.enviar" />}
            </div>
            {verPrevia && (
              <div style={{ marginTop: 10, border: "1px solid #e6dcc8", borderRadius: 8, padding: 12, background: "#fff" }}>
                <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>Assunto: {r.assunto}</div>
                <iframe title="Prévia do resumo" sandbox="" srcDoc={r.html} style={{ width: "100%", height: 420, border: 0 }} />
              </div>
            )}
            <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>Frequência e destinatários: Regras › financeiro.resumo_frequencia e financeiro.resumo_destinatarios.</div>
          </>
        )}
        <Mensagem msg={msg} />
      </div>
    </div>
  );
}

// ───────────── Lançamento no MedX (C4) ─────────────

interface ConfigMedx {
  conectado: boolean;
  atual: { subgrupoId: number | null; contaId: number | null; categorias: Record<string, number | null> };
  categorias: { chave: string; nome: string }[];
  lidoEm?: string;
  subgrupos?: { id: number; nome: string; grupoId: number | null; usos: number }[];
  contas?: { id: number; nome: string; tipo: string | null; usos: number }[];
  despesasLidas?: number;
  sugestao?: { contaId: number | null; subgrupoId: number | null; categorias: Record<string, number> };
}

export function LancamentoMedx({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [recarregar, setRecarregar] = useState(false);
  const q = useQuery({ queryKey: ["fin-medx", recarregar], queryFn: () => api<ConfigMedx>(`/api/financeiro/medx${recarregar ? "?recarregar=1" : ""}`) });
  const [conta, setConta] = useState<string>("");
  const [subgrupo, setSubgrupo] = useState<string>("");
  const [cats, setCats] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const d = q.data;
  useEffect(() => {
    if (!d) return;
    setConta(d.atual.contaId != null ? String(d.atual.contaId) : "");
    setSubgrupo(d.atual.subgrupoId != null ? String(d.atual.subgrupoId) : "");
    setCats(Object.fromEntries(Object.entries(d.atual.categorias).map(([k, v]) => [k, v != null ? String(v) : ""])));
  }, [d?.atual.contaId, d?.atual.subgrupoId, JSON.stringify(d?.atual.categorias)]); // eslint-disable-line react-hooks/exhaustive-deps
  const podeEditar = pode("regras:editar");
  const aplicarSugestao = () => {
    if (!d?.sugestao) return;
    if (d.sugestao.contaId != null) setConta(String(d.sugestao.contaId));
    if (d.sugestao.subgrupoId != null) setSubgrupo(String(d.sugestao.subgrupoId));
    setCats((x) => ({ ...Object.fromEntries(Object.entries(d.sugestao!.categorias).map(([k, v]) => [k, String(v)])), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v)) }));
    setMsg({ tipo: "info", texto: "Sugestão aplicada nos campos vazios. Confira e salve." });
  };
  const salvar = async () => {
    try {
      await api("/api/financeiro/medx", {
        metodo: "PUT",
        corpo: {
          contaId: conta ? Number(conta) : null,
          subgrupoId: subgrupo ? Number(subgrupo) : null,
          categorias: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v ? Number(v) : null])),
        },
      });
      setMsg({ tipo: "ok", texto: "Salvo. As próximas contas pagas da clínica vão para essa conta e esses subgrupos no MedX." });
      qc.invalidateQueries({ queryKey: ["fin-medx"] });
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  if (q.isLoading) return <div className="cartao"><div className="vazio">Lendo o plano de contas do MedX…</div></div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  if (!d) return null;
  if (!d.conectado) return <div className="cartao"><div className="aviso info">MedX não configurado neste ambiente (MEDX_INTEGRATION_TOKEN).</div></div>;
  const nomeSub = (id: number | null | undefined) => d.subgrupos?.find((s) => s.id === id)?.nome;
  const nomeConta = (id: number | null | undefined) => d.contas?.find((c) => c.id === id)?.nome;
  return (
    <div className="cartao">
      <h2 style={{ flexWrap: "wrap" }}>
        Lançamento das contas pagas no MedX <Ajuda id="financeiro.medx" />
        <button className="botao" style={{ marginLeft: "auto" }} onClick={() => setRecarregar(true)}>
          Ler o MedX de novo
        </button>
        <Ajuda id="financeiro.medx.reler" />
      </h2>
      <p className="mudo" style={{ fontSize: 13 }}>
        Quando uma conta da clínica é paga, o painel cria a despesa no MedX com a data do pagamento: sai da <b>conta corrente</b> escolhida e entra no <b>subgrupo</b> do plano de contas da categoria (ou no subgrupo padrão). Listas lidas do MedX {d.lidoEm ? `em ${dataHora(d.lidoEm)}` : ""}: {d.contas?.length ?? 0} contas, {d.subgrupos?.length ?? 0} subgrupos; sugestão feita com {d.despesasLidas ?? 0} despesas pagas no MedX nos últimos 90 dias.
      </p>
      {d.sugestao && (d.sugestao.contaId != null || d.sugestao.subgrupoId != null) && (
        <div className="aviso info" style={{ marginBottom: 10 }}>
          Mais usados nas despesas do MedX: conta <b>{nomeConta(d.sugestao.contaId) ?? "—"}</b>, subgrupo <b>{nomeSub(d.sugestao.subgrupoId) ?? "—"}</b>.{" "}
          {podeEditar && (
            <button className="botao" onClick={aplicarSugestao}>
              Usar a sugestão
            </button>
          )}
          {podeEditar && <Ajuda id="financeiro.medx.sugestao" />}
        </div>
      )}
      <div className="form-conta" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <div className="campo">
          <label htmlFor="mx-conta">Conta corrente (de onde sai o pagamento) <Ajuda id="financeiro.medx.conta" /></label>
          <select id="mx-conta" value={conta} disabled={!podeEditar} onChange={(e) => setConta(e.target.value)}>
            <option value="">Padrão do MedX</option>
            {d.contas?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
                {c.tipo ? ` (${c.tipo})` : ""}
                {c.usos ? ` · ${c.usos} despesas` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="mx-sub">Subgrupo padrão (categoria sem subgrupo) <Ajuda id="financeiro.medx.subgrupo" /></label>
          <select id="mx-sub" value={subgrupo} disabled={!podeEditar} onChange={(e) => setSubgrupo(e.target.value)}>
            <option value="">Sem subgrupo</option>
            {d.subgrupos?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
                {s.usos ? ` · ${s.usos} despesas` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="rotulo-pequeno" style={{ marginTop: 12 }}>Categoria do painel → subgrupo do MedX <Ajuda id="financeiro.medx.depara" /></div>
      <table className="tabela">
        <tbody>
          {d.categorias.map((c) => (
            <tr key={c.chave}>
              <td style={{ width: "40%" }}>{c.nome}</td>
              <td>
                <select style={{ width: "100%", maxWidth: 420 }} aria-label={`Subgrupo do MedX para ${c.nome}`} value={cats[c.chave] ?? ""} disabled={!podeEditar} onChange={(e) => setCats((x) => ({ ...x, [c.chave]: e.target.value }))}>
                  <option value="">Usar o subgrupo padrão</option>
                  {d.subgrupos?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {podeEditar && (
        <div className="acoes-linha" style={{ marginTop: 10 }}>
          <button className="botao primario" onClick={salvar}>
            Salvar
          </button>
          <Ajuda id="financeiro.medx.salvar" />
        </div>
      )}
      <Mensagem msg={msg} />
    </div>
  );
}

// Valor em reais num bloco: a letra diminui conforme a quantidade de dígitos, para nunca invadir o bloco vizinho.
function Valor({ texto }: { texto: string }) {
  return <b style={{ whiteSpace: "nowrap", ["--digitos" as string]: Math.max(texto.length, 9) }}>{texto}</b>;
}
