import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

/** E2 pedido de compra com aprovação · E3 envio ao fornecedor e entrega (tela S9). */

interface ItemPedido {
  id: string;
  itemId: number;
  nome: string;
  apresentacao: string | null;
  quantidadeSugerida: number | null;
  quantidade: number;
  custoUnitario: number | null;
  controlado: boolean;
  recebido: number;
  entradaNoMedx: number | null;
}
interface Fornecedor {
  id: string;
  nome: string;
  contato: string | null;
  telefone: string | null;
  email: string | null;
  prazoEntregaDias: number | null;
  observacao: string | null;
  ativo: boolean;
}
interface Pedido {
  id: string;
  numero: number;
  status: "rascunho" | "aguarda_aprovacao" | "aprovado" | "enviado" | "parcial" | "entregue" | "cancelado";
  observacao: string | null;
  temReceita: boolean;
  receitaNome: string | null;
  criador: string | null;
  criadoEm: string;
  aprovadoEm: string | null;
  motivoDevolucao: string | null;
  enviadoEm: string | null;
  enviadoComo: string | null;
  previsaoEntrega: string | null;
  entregueEm: string | null;
  canceladoMotivo: string | null;
  fornecedorId: string | null;
  fornecedor: { id: string; nome: string; telefone: string | null; email: string | null; prazoEntregaDias: number | null } | null;
  itens: ItemPedido[];
  total: number | null;
  atrasado: boolean;
  bloqueio: string | null;
  texto: string;
}
export interface DadosCompras {
  resumo: { rascunhos: number; aguardandoAprovacao: number; paraEnviar: number; aCaminho: number; atrasados: number };
  pedidos: Pedido[];
  fornecedores: Fornecedor[];
  itens: { itemId: number; nome: string; apresentacao: string | null; saldo: number; fornecedorId: string | null; controlado: boolean; custoUnitario: number | null }[];
  podeAprovar: boolean;
}

const STATUS: Record<Pedido["status"], [string, string]> = {
  rascunho: ["Rascunho", "p-cinza"],
  aguarda_aprovacao: ["Aguarda aprovação", "p-amarelo"],
  aprovado: ["Aprovado · enviar", "p-azul"],
  enviado: ["A caminho", "p-azul"],
  parcial: ["Entrega parcial", "p-laranja"],
  entregue: ["Entregue", "p-verde"],
  cancelado: ["Cancelado", "p-cinza"],
};
const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dia = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }) : "—");

export const useCompras = () => useQuery({ queryKey: ["compras"], queryFn: () => api<DadosCompras>("/api/compras"), refetchInterval: 60_000 });

function lerArquivo(f: File): Promise<string> {
  return new Promise((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => erro(r.error);
    r.readAsDataURL(f);
  });
}

export function Pedidos() {
  const qc = useQueryClient();
  const q = useCompras();
  const [filtro, setFiltro] = useState<"abertos" | "todos">("abertos");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["compras"] });
    qc.invalidateQueries({ queryKey: ["menu"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown; ok?: string }) => api<{ pedidos?: number; itens?: number; semFornecedor?: string[]; completo?: boolean }>(rota, { corpo: corpo ?? {} }),
    onSuccess: (r, v) => {
      if (r?.semFornecedor)
        setMsg({
          tipo: r.semFornecedor.length ? "info" : "ok",
          texto: `${r.itens ?? 0} itens em ${r.pedidos ?? 0} pedidos novos (rascunhos completados também).${r.semFornecedor.length ? ` Sem fornecedor cadastrado: ${r.semFornecedor.join(", ")} — defina na aba Estoque.` : ""}`,
        });
      else if (v.ok) setMsg({ tipo: "ok", texto: v.ok });
      recarregar();
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const d = q.data;
  const lista = d.pedidos.filter((p) => filtro === "todos" || !["entregue", "cancelado"].includes(p.status));

  return (
    <>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <span>
            rascunhos <Ajuda id="estoque.pedidos.kpi.rascunhos" />
          </span>
          <b>{d.resumo.rascunhos}</b>
        </div>
        <div className={`kpi ${d.resumo.aguardandoAprovacao && d.podeAprovar ? "destaque" : ""}`}>
          <span>
            aguardando aprovação <Ajuda id="estoque.pedidos.kpi.aguardando" />
          </span>
          <b>{d.resumo.aguardandoAprovacao}</b>
        </div>
        <div className={`kpi ${d.resumo.paraEnviar ? "destaque" : ""}`}>
          <span>
            aprovados para enviar <Ajuda id="estoque.pedidos.kpi.paraEnviar" />
          </span>
          <b>{d.resumo.paraEnviar}</b>
        </div>
        <div className="kpi">
          <span>
            a caminho <Ajuda id="estoque.pedidos.kpi.aCaminho" />
          </span>
          <b>{d.resumo.aCaminho}</b>
        </div>
        <div className={`kpi ${d.resumo.atrasados ? "destaque" : ""}`}>
          <span>
            entregas atrasadas <Ajuda id="estoque.pedidos.kpi.atrasados" />
          </span>
          <b>{d.resumo.atrasados}</b>
        </div>
      </div>

      <div className="barra-lote">
        <div style={{ display: "flex", gap: 6 }}>
          <button className={`chip ${filtro === "abertos" ? "ativo" : ""}`} onClick={() => setFiltro("abertos")}>
            Em andamento
          </button>
          <button className={`chip ${filtro === "todos" ? "ativo" : ""}`} onClick={() => setFiltro("todos")}>
            Todos (45 dias)
          </button>
          <Ajuda id="estoque.pedidos.filtros" />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="botao" onClick={() => acao.mutate({ rota: "/api/compras", ok: "Pedido em branco criado." })}>
            Pedido em branco
          </button>
          <Ajuda id="estoque.pedidos.branco" />
          <button className="botao primario" disabled={acao.isPending} onClick={() => acao.mutate({ rota: "/api/compras/sugerir" })}>
            Gerar pedido sugerido
          </button>
          <Ajuda id="estoque.pedidos.sugerido" />
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="cartao vazio">Nenhum pedido em andamento. “Gerar pedido sugerido” monta um rascunho por fornecedor com os itens zerados, abaixo do mínimo ou com cobertura curta.</div>
      ) : (
        lista.map((p) => <CartaoPedido key={p.id} p={p} d={d} acao={(rota, corpo, ok) => acao.mutate({ rota, corpo, ok })} erro={(t) => setMsg({ tipo: "erro", texto: t })} />)
      )}
    </>
  );
}

function CartaoPedido({ p, d, acao, erro }: { p: Pedido; d: DadosCompras; acao: (rota: string, corpo?: unknown, ok?: string) => void; erro: (t: string) => void }) {
  const [qtd, setQtd] = useState<Record<number, string>>({});
  const [rec, setRec] = useState<Record<number, string>>({});
  const [novoItem, setNovoItem] = useState("");
  const editavel = p.status === "rascunho";
  const base = `/api/compras/${p.id}`;
  const tel = p.fornecedor?.telefone;
  const copiar = () => navigator.clipboard?.writeText(p.texto);
  const anexar = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return erro("Arquivo maior que 5 MB.");
    acao(`${base}/dados`, { receita: { nome: f.name, tipo: f.type || "application/octet-stream", base64: await lerArquivo(f) } }, "Receita anexada.");
  };
  const salvarQtds = () => {
    const itens = Object.entries(qtd).map(([k, v]) => ({ itemId: Number(k), quantidade: Number(v.replace(",", ".")) || 0 }));
    if (itens.length) acao(`${base}/itens`, { itens }, "Quantidades salvas.");
    setQtd({});
  };

  return (
    <div className="cartao" style={{ marginBottom: 12 }}>
      <div className="barra-lote" style={{ marginBottom: 6 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            Pedido nº {p.numero} · {p.fornecedor?.nome ?? "sem fornecedor"} <span className={`pilula ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
            {p.atrasado && <span className="pilula p-vermelho" style={{ marginLeft: 6 }}>atrasado</span>}
            <Ajuda id="estoque.pedido" />
          </h3>
          <div className="mudo" style={{ fontSize: 12 }}>
            {[
              `criado ${dataHora(p.criadoEm)}${p.criador ? ` por ${p.criador}` : ""}`,
              p.aprovadoEm ? `aprovado ${dataHora(p.aprovadoEm)}` : null,
              p.enviadoEm ? `enviado ${dataHora(p.enviadoEm)} (${p.enviadoComo})` : null,
              p.previsaoEntrega && !p.entregueEm ? `previsão ${dia(p.previsaoEntrega)}` : null,
              p.entregueEm ? `entregue ${dataHora(p.entregueEm)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <b>{reais(p.total)}</b>
      </div>
      {p.motivoDevolucao && p.status === "rascunho" && <div className="aviso atencao" style={{ marginBottom: 8 }}>Devolvido: {p.motivoDevolucao}</div>}
      {p.canceladoMotivo && <div className="mudo" style={{ marginBottom: 8 }}>Cancelado: {p.canceladoMotivo}</div>}

      {editavel && (
        <div className="campo" style={{ maxWidth: 320 }}>
          <label htmlFor={`f-${p.id}`}>
            Fornecedor <Ajuda id="estoque.pedido.fornecedor" />
          </label>
          <select id={`f-${p.id}`} value={p.fornecedorId ?? ""} onChange={(e) => acao(`${base}/dados`, { fornecedorId: e.target.value || null })}>
            <option value="">— escolha —</option>
            {d.fornecedores.filter((f) => f.ativo).map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
          </select>
        </div>
      )}

      <table className="tabela">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">
              Sugerido <Ajuda id="estoque.pedido.sugerido" />
            </th>
            <th className="num">
              Pedir <Ajuda id="estoque.pedido.pedir" />
            </th>
            <th className="num">Custo un.</th>
            {["enviado", "parcial", "entregue"].includes(p.status) && (
              <th className="num">
                Recebido <Ajuda id="estoque.pedido.recebido" />
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {p.itens.map((i) => (
            <tr key={i.id}>
              <td>
                <b>{i.nome}</b> {i.controlado && <span className="pilula p-vermelho">controlado</span>}
                <div className="mudo" style={{ fontSize: 12 }}>
                  {i.apresentacao}
                  {i.entradaNoMedx != null && i.entradaNoMedx > 0 && p.status !== "entregue" && <> · entrada de {num(i.entradaNoMedx)} percebida no MedX</>}
                </div>
              </td>
              <td className="num">{i.quantidadeSugerida == null ? "—" : num(i.quantidadeSugerida)}</td>
              <td className="num">
                {editavel ? (
                  <input
                    aria-label={`Quantidade de ${i.nome}`}
                    style={{ width: 90, textAlign: "right" }}
                    value={qtd[i.itemId] ?? String(i.quantidade)}
                    onChange={(e) => setQtd({ ...qtd, [i.itemId]: e.target.value })}
                  />
                ) : (
                  <b>{num(i.quantidade)}</b>
                )}
              </td>
              <td className="num">{reais(i.custoUnitario)}</td>
              {["enviado", "parcial", "entregue"].includes(p.status) && (
                <td className="num">
                  {p.status === "entregue" ? (
                    num(i.recebido)
                  ) : (
                    <input
                      aria-label={`Recebido de ${i.nome}`}
                      style={{ width: 90, textAlign: "right" }}
                      value={rec[i.itemId] ?? String(p.status === "parcial" ? i.recebido : i.quantidade)}
                      onChange={(e) => setRec({ ...rec, [i.itemId]: e.target.value })}
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {editavel && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
          <select aria-label="Incluir item" value={novoItem} onChange={(e) => setNovoItem(e.target.value)} style={{ maxWidth: 320 }}>
            <option value="">+ incluir item…</option>
            {d.itens
              .filter((i) => !p.itens.some((x) => x.itemId === i.itemId))
              .map((i) => (
                <option key={i.itemId} value={i.itemId}>
                  {i.nome} (saldo {num(i.saldo)})
                </option>
              ))}
          </select>
          {novoItem && (
            <button className="botao" onClick={() => { acao(`${base}/itens`, { itens: [{ itemId: Number(novoItem), quantidade: 1 }] }); setNovoItem(""); }}>
              Incluir
            </button>
          )}
          {Object.keys(qtd).length > 0 && (
            <button className="botao" onClick={salvarQtds}>
              Salvar quantidades
            </button>
          )}
          <span className="mudo" style={{ fontSize: 12 }}>Quantidade 0 tira o item.</span>
          <Ajuda id="estoque.pedido.itens" />
        </div>
      )}

      {p.itens.some((i) => i.controlado) && (
        <div className="aviso info" style={{ marginTop: 10 }}>
          Item controlado: a aprovação exige a receita/notificação anexada.{" "}
          {p.temReceita ? (
            <>
              Anexada: {d.podeAprovar ? <a href={`${base}/receita`} target="_blank" rel="noreferrer">{p.receitaNome}</a> : <b>{p.receitaNome}</b>}.
            </>
          ) : (
            <b>Ainda sem receita.</b>
          )}{" "}
          {["rascunho", "aguarda_aprovacao"].includes(p.status) && (
            <label className="botao" style={{ display: "inline-flex", cursor: "pointer" }}>
              {p.temReceita ? "Trocar arquivo" : "Anexar receita"}
              <input type="file" accept="application/pdf,image/*" style={{ display: "none" }} onChange={(e) => anexar(e.target.files?.[0])} />
            </label>
          )}
          {["rascunho", "aguarda_aprovacao"].includes(p.status) && <Ajuda id="estoque.pedido.receita" />}
        </div>
      )}

      {["aprovado", "enviado", "parcial"].includes(p.status) && <div className="previa-modelo">{p.texto}</div>}

      <div className="acoes-linha" style={{ marginTop: 10, flexWrap: "wrap" }}>
        {p.status === "rascunho" && (
          <button className="botao primario" onClick={() => acao(`${base}/pedir_aprovacao`, {}, `Pedido nº ${p.numero} enviado para aprovação.`)}>
            Mandar para aprovação
          </button>
        )}
        {p.status === "rascunho" && <Ajuda id="estoque.pedido.mandar" />}
        {d.podeAprovar && ["aguarda_aprovacao", "rascunho"].includes(p.status) && (
          <button className="botao primario" disabled={!!p.bloqueio} title={p.bloqueio ?? ""} onClick={() => acao(`${base}/aprovar`, {}, `Pedido nº ${p.numero} aprovado.`)}>
            Aprovar
          </button>
        )}
        {d.podeAprovar && ["aguarda_aprovacao", "rascunho"].includes(p.status) && <Ajuda id="estoque.pedido.aprovar" />}
        {d.podeAprovar && p.status === "aguarda_aprovacao" && (
          <button
            className="botao"
            onClick={() => {
              const motivo = prompt("O que ajustar?");
              if (motivo) acao(`${base}/devolver`, { motivo }, "Pedido devolvido para ajuste.");
            }}
          >
            Devolver
          </button>
        )}
        {d.podeAprovar && p.status === "aguarda_aprovacao" && <Ajuda id="estoque.pedido.devolver" />}
        {p.bloqueio && ["aguarda_aprovacao", "rascunho"].includes(p.status) && <span className="texto-vermelho" style={{ fontSize: 13 }}>{p.bloqueio}</span>}
        {p.status === "aprovado" && (
          <>
            <button className="botao" onClick={copiar}>
              Copiar texto
            </button>
            <Ajuda id="estoque.pedido.copiar" />
            {tel && (
              <a className="botao" href={`https://wa.me/${tel}?text=${encodeURIComponent(p.texto)}`} target="_blank" rel="noreferrer">
                Abrir no WhatsApp
              </a>
            )}
            {tel && <Ajuda id="estoque.pedido.whatsapp" />}
            {p.fornecedor?.email && (
              <a className="botao" href={`mailto:${p.fornecedor.email}?subject=${encodeURIComponent(`Pedido nº ${p.numero} · Clínica HE`)}&body=${encodeURIComponent(p.texto)}`}>
                Abrir e-mail
              </a>
            )}
            {p.fornecedor?.email && <Ajuda id="estoque.pedido.email" />}
            <button className="botao primario" onClick={() => acao(`${base}/enviado`, { como: tel ? "whatsapp" : p.fornecedor?.email ? "email" : "outro" }, `Pedido nº ${p.numero} marcado como enviado.`)}>
              Marcar como enviado
            </button>
            <Ajuda id="estoque.pedido.enviado" />
          </>
        )}
        {["enviado", "parcial"].includes(p.status) && (
          <button
            className="botao primario"
            onClick={() =>
              acao(
                `${base}/receber`,
                { itens: p.itens.map((i) => ({ itemId: i.itemId, quantidade: Number((rec[i.itemId] ?? String(p.status === "parcial" ? i.recebido : i.quantidade)).replace(",", ".")) || 0 })) },
                "Recebimento registrado. Lance a entrada no estoque do MedX (nota fiscal e lote).",
              )
            }
          >
            Registrar recebimento
          </button>
        )}
        {["enviado", "parcial"].includes(p.status) && <Ajuda id="estoque.pedido.receber" />}
        {(["rascunho", "aguarda_aprovacao"].includes(p.status) || (d.podeAprovar && ["aprovado", "enviado", "parcial"].includes(p.status))) && (
          <button
            className="botao perigo"
            onClick={() => {
              const motivo = prompt("Motivo do cancelamento?");
              if (motivo) acao(`${base}/cancelar`, { motivo }, `Pedido nº ${p.numero} cancelado.`);
            }}
          >
            Cancelar
          </button>
        )}
        {(["rascunho", "aguarda_aprovacao"].includes(p.status) || (d.podeAprovar && ["aprovado", "enviado", "parcial"].includes(p.status))) && <Ajuda id="estoque.pedido.cancelar" />}
      </div>
    </div>
  );
}

export function Fornecedores() {
  const qc = useQueryClient();
  const q = useCompras();
  const vazio = { id: null as string | null, nome: "", contato: "", telefone: "", email: "", prazoEntregaDias: "", observacao: "" };
  const [form, setForm] = useState<typeof vazio | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const salvar = useMutation({
    mutationFn: (f: typeof vazio) =>
      api("/api/fornecedores", {
        corpo: { id: f.id, nome: f.nome, contato: f.contato || null, telefone: f.telefone || null, email: f.email || null, prazoEntregaDias: f.prazoEntregaDias ? Number(f.prazoEntregaDias) : null, observacao: f.observacao || null },
      }),
    onSuccess: () => {
      setMsg({ tipo: "ok", texto: "Fornecedor salvo." });
      setForm(null);
      qc.invalidateQueries({ queryKey: ["compras"] });
    },
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });
  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error || !q.data) return <div className="aviso erro">{(q.error as Error)?.message}</div>;
  const podeEditar = q.data.podeAprovar;
  const usados = (id: string) => q.data!.itens.filter((i) => i.fornecedorId === id).length;
  return (
    <>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      {form && (
        <div className="cartao" style={{ marginBottom: 14 }}>
          <h3>
            {form.id ? "Editar fornecedor" : "Novo fornecedor"} <Ajuda id="estoque.fornecedor.form" />
          </h3>
          <div className="form-conta">
            {(
              [
                ["nome", "Nome"],
                ["contato", "Contato (vendedor)"],
                ["telefone", "WhatsApp (com DDD)"],
                ["email", "E-mail"],
                ["prazoEntregaDias", "Prazo de entrega (dias)"],
                ["observacao", "Observação"],
              ] as const
            ).map(([k, rot]) => (
              <div className="campo" key={k}>
                <label htmlFor={`fo-${k}`}>
                  {rot}
                  {k === "telefone" && <Ajuda id="estoque.fornecedor.whatsapp" />}
                  {k === "prazoEntregaDias" && <Ajuda id="estoque.fornecedor.prazo" />}
                </label>
                <input id={`fo-${k}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} type={k === "prazoEntregaDias" ? "number" : "text"} />
              </div>
            ))}
          </div>
          <div className="acoes-linha">
            <button className="botao primario" disabled={form.nome.trim().length < 2 || salvar.isPending} onClick={() => salvar.mutate({ ...form, telefone: form.telefone && !form.telefone.replace(/\D/g, "").startsWith("55") ? `55${form.telefone}` : form.telefone })}>
              Salvar
            </button>
            <button className="botao" onClick={() => setForm(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <div className="cartao">
        <div className="barra-lote">
          <h3 style={{ margin: 0 }}>
            Fornecedores <Ajuda id="estoque.fornecedores" />
          </h3>
          {podeEditar && !form && (
            <button className="botao primario" onClick={() => setForm(vazio)}>
              + Fornecedor
            </button>
          )}
        </div>
        {q.data.fornecedores.length === 0 ? (
          <div className="vazio">Nenhum fornecedor cadastrado. A lista com prazos vem da Dra. Renata (09/12).</div>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Fornecedor</th>
                <th>Contato</th>
                <th className="num">Prazo</th>
                <th className="num">
                  Itens <Ajuda id="estoque.fornecedores.itens" />
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {q.data.fornecedores.map((f) => (
                <tr key={f.id}>
                  <td>
                    <b>{f.nome}</b>
                    {f.observacao && <div className="mudo" style={{ fontSize: 12 }}>{f.observacao}</div>}
                  </td>
                  <td style={{ fontSize: 13 }}>{[f.contato, f.telefone, f.email].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="num">{f.prazoEntregaDias ? `${f.prazoEntregaDias} dias` : "padrão"}</td>
                  <td className="num">{usados(f.id)}</td>
                  <td>
                    {podeEditar && (
                      <button
                        className="botao"
                        onClick={() =>
                          setForm({ id: f.id, nome: f.nome, contato: f.contato ?? "", telefone: f.telefone ?? "", email: f.email ?? "", prazoEntregaDias: f.prazoEntregaDias ? String(f.prazoEntregaDias) : "", observacao: f.observacao ?? "" })
                        }
                      >
                        Editar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

/** Cadastro de compra do item (fornecedor, controlado, custo) dentro da linha do estoque. */
export function CompraDoItem({ itemId }: { itemId: number }) {
  const qc = useQueryClient();
  const q = useCompras();
  const salvar = useMutation({
    mutationFn: (corpo: { fornecedorId?: string | null; controlado?: boolean; custoUnitario?: number | null }) => api(`/api/estoque/itens/${itemId}/compra`, { corpo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["compras"] }),
  });
  const it = q.data?.itens.find((i) => i.itemId === itemId);
  if (!q.data || !it) return null;
  return (
    <div style={{ marginTop: 10 }}>
      <div className="rotulo-pequeno">
        Compra <Ajuda id="estoque.compraDoItem" />
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <select aria-label="Fornecedor do item" value={it.fornecedorId ?? ""} onChange={(e) => salvar.mutate({ fornecedorId: e.target.value || null })} style={{ maxWidth: 220 }}>
          <option value="">sem fornecedor</option>
          {q.data.fornecedores.filter((f) => f.ativo).map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
          <input type="checkbox" checked={it.controlado} onChange={(e) => salvar.mutate({ controlado: e.target.checked })} /> controlado (exige receita)
          <Ajuda id="estoque.controlado" />
        </label>
        <input
          aria-label="Custo unitário"
          type="number"
          step="0.01"
          min={0}
          placeholder="custo un. (R$)"
          defaultValue={it.custoUnitario ?? ""}
          style={{ width: 130 }}
          onBlur={(e) => {
            const v = e.target.value ? Number(e.target.value) : null;
            if (v !== it.custoUnitario) salvar.mutate({ custoUnitario: v });
          }}
        />
      </div>
      {salvar.error && <div className="texto-vermelho" style={{ fontSize: 12 }}>{(salvar.error as Error).message}</div>}
    </div>
  );
}
