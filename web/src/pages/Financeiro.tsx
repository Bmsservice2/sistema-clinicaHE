import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Fragment, useEffect, useRef, useState } from "react";
import { Ajuda } from "../ajuda/Ajuda";
import { BotaoExcel } from "./BotaoExcel";
import { api, dataHora } from "../api";
import { AReceber, VisaoGeral, type Centro } from "./FinanceiroVisao";
import { clicavel, MenuContasFiltro, MenuMovimentos, NOME_FILTRO, useMenu, type FiltroCartao, type FiltroDia } from "./FinanceiroDetalhe";
import { CATEGORIAS, ContasFixas, FechamentoEResumo, GastosPorCategoria, LancamentoMedx, PrevisaoCaixa, SeletorCategoria } from "./FinanceiroGestao";

interface Conta {
  id: string;
  origem: string;
  fornecedor: string;
  descricao: string | null;
  valor: number | null;
  vencimento: string | null;
  linhaDigitavel: string | null;
  pixCopiaECola: string | null;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  parcela: string | null;
  categoria: string | null;
  competencia: string | null;
  centro: "clinica" | "socia";
  leitura: "conferida" | "revisar" | "manual";
  leituraDetalhe: { avisos?: string[]; duplicadaDe?: string; duplicadaCriterio?: string } | null;
  status: "a_pagar" | "aprovada" | "paga" | "cancelada" | "duplicada";
  /** Duplicada: a conta original e o critério em palavras. */
  duplicada?: { original: { id: string; fornecedor: string; valor: number | null; vencimento: string | null; status: string; centro: string } | null; criterio: string | null } | null;
  aprovadaEm: string | null;
  pagaEm: string | null;
  pagaComo: string | null;
  medxStatus: string | null;
  medxErro: string | null;
  assunto: string | null;
  remetente: string | null;
  temArquivo: boolean;
  temComprovante: boolean;
  pixChaveTipo: string | null;
  pixChave: string | null;
  payoutStatus: "enviado" | "processando" | "pago" | "falhou" | "cancelado" | null;
  payoutDetalhe: string | null;
  payoutEnviadoEm: string | null;
  chaveSugerida: string | null;
}
interface Painel {
  hoje: string;
  filtro: FiltroCartao | null;
  dia?: string | null;
  kpis: { vencem7: number; valor7: number; vencidas: number; revisar: number; pagasSemBaixa: number; aprovar: number; divergencias: number; conciliadoMesPct: number | null };
  contas: Conta[];
  calendario: { dia: string; centro: string; total: number; n: number }[];
  conciliacao: { tipo: string; situacao: string; n: number; total: number }[];
  divergencias: { id: string; data: string; tipo: string; descricao: string | null; valor: number }[];
  sincronizacao: { email: { em: string; resumo: string } | null; mercadoPago: { em: string; resumo: string } | null };
  conectores: { email: boolean; ia: boolean; mercadoPago: boolean; medx: boolean };
  modoPayout: "desligado" | "somente_teste" | "liberado";
}

const reais = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");
const STATUS: Record<Conta["status"], [string, string]> = {
  a_pagar: ["A pagar", "p-amarelo"],
  aprovada: ["Pagamento aprovado", "p-azul"],
  paga: ["Paga", "p-verde"],
  cancelada: ["Cancelada", "p-cinza"],
  duplicada: ["Possível duplicada", "p-laranja"],
};
const LEITURA: Record<Conta["leitura"], [string, string]> = {
  conferida: ["conferida", "p-verde"],
  revisar: ["revisar", "p-laranja"],
  manual: ["conferida à mão", "p-cinza"],
};
const MEDX: Record<string, string> = { pendente: "MedX: aguardando lançamento", lancada: "MedX: lançada", bloqueada: "MedX: gravação bloqueada neste ambiente", falhou: "MedX: falhou", nao_aplica: "sócia: fora do MedX" };
/** Quantos itens as listas mostram antes do botão "Ver mais" (e quantos cada clique acrescenta). */
const POR_VEZ = 6;

/** "E-mail lido às 14:30 · 2 contas novas": quando a caixa de cobranças foi lida pela última vez. */
function EmailLido({ em, resumo }: { em: string; resumo: string | null }) {
  const d = new Date(em);
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const dia = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
  const contas = Number(/(\d+) contas?\b/.exec(resumo ?? "")?.[1] ?? 0);
  return (
    <span className="mudo email-lido" style={{ fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
      E-mail lido {dia === hoje ? "às" : `em ${dia} às`} {hora}
      {contas > 0 ? ` · ${contas} ${contas === 1 ? "conta nova" : "contas novas"}` : ""}
      <Ajuda id="financeiro.emailLido" />
    </span>
  );
}

/** Botões "Ver mais" / "Ver menos" no pé de uma lista limitada. */
function VerMais({ mostrando, total, setLimite, ajuda }: { mostrando: number; total: number; setLimite: (n: number) => void; ajuda: "financeiro.contas.verMais" | "financeiro.caixa.verMais" }) {
  if (total <= POR_VEZ) return null;
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
      <span className="mudo" style={{ fontSize: 12 }}>
        Mostrando {mostrando} de {total}
      </span>
      {mostrando < total && (
        <button className="botao" onClick={() => setLimite(mostrando + POR_VEZ)}>
          Ver mais
        </button>
      )}
      {mostrando > POR_VEZ && (
        <button className="botao" onClick={() => setLimite(POR_VEZ)}>
          Ver menos
        </button>
      )}
      <Ajuda id={ajuda} />
    </div>
  );
}

const TIPOS_MP: Record<string, string> = { pix_recebido: "Pix recebidos", point: "Cartão · Point", conta_paga: "Contas pagas", tarifa: "Tarifas", saque: "Saques e transferências", outro: "Outros" };

const lerArquivo = (f: File, como: "base64" | "texto") =>
  new Promise<string>((ok, erro) => {
    const r = new FileReader();
    r.onerror = () => erro(r.error);
    r.onload = () => ok(como === "texto" ? String(r.result) : String(r.result).split(",")[1] ?? "");
    if (como === "texto") r.readAsText(f);
    else r.readAsDataURL(f);
  });

export function Financeiro({ pode }: { pode: (p: string) => boolean }) {
  const qc = useQueryClient();
  const [secao, setSecaoBruta] = useState("visao");
  const [status, setStatusBruto] = useState("abertas");
  const [filtroCartao, setFiltroCartao] = useState<FiltroCartao | null>(null);
  // Um dia do calendário "Próximos 30 dias" escolhido em "Ver na lista" (filtra a lista como um cartão).
  const [filtroDia, setFiltroDia] = useState<string | null>(null);
  const filtro = filtroCartao;
  const setFiltro = (f: FiltroCartao | null) => {
    setFiltroDia(null);
    setFiltroCartao(f);
  };
  // Depois de trocar de aba, rola até este bloco (id do elemento) quando ele aparecer na tela.
  const [ancora, setAncora] = useState<string | null>(null);
  const [centroTela, setCentroTela] = useState<Centro>("clinica");
  const centro = centroTela === "tudo" ? "" : centroTela;
  const [aberta, setAberta] = useState<string | null>(null);
  const [nova, setNova] = useState(false);
  const [limite, setLimite] = useState(POR_VEZ);
  useEffect(() => setLimite(POR_VEZ), [status, centro, filtro, filtroDia]);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  // A mensagem de uma ação (ex.: "Leitura do e-mail iniciada…") é da aba onde foi feita: some ao trocar de aba.
  const setSecao = (s: string) => {
    if (s !== secao) setMsg(null);
    setSecaoBruta(s);
  };
  const setStatus = (s: string) => {
    setFiltro(null);
    setStatusBruto(s);
  };
  const irPara = (s: string, alvo?: string) => {
    setSecao(s);
    setAncora(alvo ?? null);
  };
  /** Abre uma conta em Contas a pagar (vinda de uma lista da Visão geral ou dos Relatórios). */
  const abrirConta = (id: string, paga: boolean, centroConta?: string) => {
    // A lista de Contas a pagar respeita Clínica/Sócia: troca para o centro da conta (ou Tudo, se não se sabe) para achá-la.
    if (centroTela !== "tudo" && centroConta !== centroTela) setCentroTela(centroConta === "clinica" || centroConta === "socia" ? centroConta : "tudo");
    setFiltro(null);
    setStatusBruto(paga ? "pagas" : "abertas");
    setAberta(id);
    irPara("contas", `conta-${id}`);
  };
  /** "Ver na lista" do menu de um cartão de Contas a pagar: filtra a lista de baixo e leva a lista para o topo. */
  const filtrarPor = (f: FiltroCartao | FiltroDia) => {
    if (typeof f === "object") {
      setFiltroCartao(null);
      setFiltroDia(f.dia);
    } else setFiltro(f);
    setAberta(null);
    setAncora("lista-contas");
  };
  const menuCartao = useMenu<FiltroCartao | FiltroDia>();
  const menuMovimentos = useMenu<{ tipo: string; nome: string }>();
  useEffect(() => {
    if (!ancora) return;
    let tentativas = 0;
    const t = setInterval(() => {
      const el = document.getElementById(ancora);
      if (el || ++tentativas > 40) {
        clearInterval(t);
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
        setAncora(null);
      }
    }, 100);
    return () => clearInterval(t);
  }, [ancora, secao]);
  const pdfRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  const q = useQuery({
    queryKey: ["financeiro", status, centro, filtro, filtroDia],
    queryFn: () => api<Painel>(`/api/financeiro?status=${status}${centro ? `&centro=${centro}` : ""}${filtro ? `&filtro=${filtro}` : ""}${filtroDia ? `&dia=${filtroDia}` : ""}`),
    placeholderData: (anterior) => anterior,
    refetchInterval: 30_000,
  });
  // Conta aberta além do limite (ex.: vinda da Caixa de cobranças ou recém-criada): aumenta a lista uma vez até ela
  // (em múltiplos de 6). Fechar a conta não encolhe a lista.
  const indiceAberta = aberta ? (q.data?.contas.findIndex((c) => c.id === aberta) ?? -1) : -1;
  useEffect(() => {
    if (indiceAberta >= limite) setLimite(Math.ceil((indiceAberta + 1) / POR_VEZ) * POR_VEZ);
  }, [indiceAberta, limite]);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["financeiro"] });
    qc.invalidateQueries({ queryKey: ["inicio"] });
  };
  const acao = useMutation({
    mutationFn: ({ rota, corpo }: { rota: string; corpo?: unknown }) => api<Record<string, unknown>>(rota, { corpo: corpo ?? {} }),
    onError: (e) => setMsg({ tipo: "erro", texto: (e as Error).message }),
  });

  const enviarArquivo = async (f: File) => {
    setMsg({ tipo: "info", texto: "Lendo o arquivo…" });
    try {
      const r = await acao.mutateAsync({ rota: "/api/financeiro/contas/arquivo", corpo: { nome: f.name, tipo: f.type, base64: await lerArquivo(f, "base64") } });
      setMsg({ tipo: "ok", texto: r.lidoPorIa ? `Conta lida pela IA (${r.leitura === "conferida" ? "conferida com a linha digitável" : "confira os dados"}).` : "Arquivo salvo. Preencha os dados da conta." });
      if (r.id) setAberta(String(r.id));
      recarregar();
    } catch {
      /* mensagem já exibida */
    }
  };
  const importarCsv = async (f: File) => {
    setMsg({ tipo: "info", texto: "Importando o relatório…" });
    try {
      const r = (await acao.mutateAsync({ rota: "/api/financeiro/relatorio", corpo: { csv: await lerArquivo(f, "texto") } })) as { linhas: number; novos: number; conciliados: number; contasPagas: string[] };
      setMsg({ tipo: "ok", texto: `${r.linhas} movimentos lidos, ${r.novos} novos, ${r.conciliados} conciliados${r.contasPagas.length ? `, ${r.contasPagas.length} contas baixadas como pagas` : ""}.` });
      recarregar();
    } catch {
      /* idem */
    }
  };

  if (q.isLoading) return <div className="vazio">Carregando…</div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const k = d.kpis;
  const mostrarContas = Math.min(limite, d.contas.length);

  const porTipoMp = Object.entries(
    d.conciliacao.reduce<Record<string, { n: number; total: number; conc: number }>>((a, c) => {
      const x = (a[c.tipo] ??= { n: 0, total: 0, conc: 0 });
      x.n += c.n;
      x.total += c.total;
      if (c.situacao === "conciliado") x.conc += c.n;
      return a;
    }, {}),
  );
  const cartaoConciliacao = (
    <div className="cartao escuro" id="conciliacao">
      <h2>
        Conciliação Mercado Pago <small className="mudo" style={{ fontWeight: 500 }}>este mês</small> <Ajuda id="financeiro.conciliacao" claro />
        {porTipoMp.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {porTipoMp.length > 0 && (
          <BotaoExcel
            titulo="Conciliação Mercado Pago deste mês"
            ajuda="financeiro.conciliacao.excel"
            claro
            montar={() => ({
              colunas: [{ t: "Tipo" }, { t: "Movimentos", num: true }, { t: "Conciliados", num: true }, { t: "Total", num: true }],
              linhas: porTipoMp.map(([tipo, x]) => [TIPOS_MP[tipo] ?? tipo, x.n, x.conc, reais(x.total)]),
              totais: [["Total", porTipoMp.reduce((s, [, x]) => s + x.n, 0), porTipoMp.reduce((s, [, x]) => s + x.conc, 0), reais(porTipoMp.reduce((s, [, x]) => s + x.total, 0))]],
            })}
          />
        )}
      </h2>
      {d.conciliacao.length === 0 ? (
        <div className="mudo">Nenhum relatório importado neste mês. {d.conectores.mercadoPago ? "A importação roda 3 vezes por dia." : "Importe o CSV do relatório de liberações."}</div>
      ) : (
        porTipoMp.map(([tipo, x]) => (
          <div className="linha-kv" key={tipo} {...clicavel((el) => menuMovimentos.abrir(el, { tipo, nome: TIPOS_MP[tipo] ?? tipo }), `Ver os movimentos de ${TIPOS_MP[tipo] ?? tipo}`)}>
            <span>
              {TIPOS_MP[tipo] ?? tipo} · {x.n}
              {x.conc ? <span className="mudo"> ({x.conc} conciliados)</span> : null}
            </span>
            <b>{reais(x.total)}</b>
          </div>
        ))
      )}
      {menuMovimentos.aberto && (
        <MenuMovimentos ancora={menuMovimentos.aberto.ancora} tipo={menuMovimentos.aberto.item.tipo} nome={menuMovimentos.aberto.item.nome} fechar={menuMovimentos.fechar} abrirConta={abrirConta} />
      )}
      {d.divergencias.length > 0 && (
        <>
          {/* O botão "Excel" fica fora do rótulo (que é em letras maiúsculas), na mesma linha. */}
          <div style={{ marginTop: 10, marginBottom: 4, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <div className="rotulo-pequeno" id="divergencias" style={{ margin: 0 }}>
              Divergências para conferir <Ajuda id="financeiro.divergencias" claro />
            </div>
            <span style={{ marginLeft: "auto" }} />
            <BotaoExcel
              titulo="Divergências da conciliação Mercado Pago"
              ajuda="financeiro.divergencias.excel"
              claro
              montar={() => ({
                colunas: [{ t: "Data" }, { t: "Hora" }, { t: "Movimento" }, { t: "Tipo" }, { t: "O que falta" }, { t: "Valor", num: true }],
                linhas: d.divergencias.map((v) => {
                  const [dia, hora] = dataHora(v.data).split(", ");
                  return [dia, hora ?? "", v.descricao ?? TIPOS_MP[v.tipo] ?? v.tipo, TIPOS_MP[v.tipo] ?? v.tipo, v.valor > 0 ? "entrada sem cobrança do painel ligada" : "saída sem conta a pagar com o mesmo valor", reais(v.valor)];
                }),
                totais: [["Total", null, null, null, null, reais(d.divergencias.reduce((s, v) => s + v.valor, 0))]],
              })}
            />
          </div>
          {d.divergencias.map((v) => (
            <div className="linha-kv" key={v.id}>
              <span>
                {dataHora(v.data)} · {v.descricao ?? TIPOS_MP[v.tipo]}
                <div className="mudo" style={{ fontSize: 11 }}>{v.valor > 0 ? "entrada sem cobrança do painel ligada" : "saída sem conta a pagar com o mesmo valor"}</div>
              </span>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <b>{reais(v.valor)}</b>
                <button className="botao" onClick={() => acao.mutateAsync({ rota: `/api/financeiro/movimentos/${v.id}/ignorar` }).then(recarregar)}>
                  Ignorar
                </button>
              </span>
            </div>
          ))}
        </>
      )}
      <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>
        {d.sincronizacao.mercadoPago ? `Última importação automática: ${dataHora(d.sincronizacao.mercadoPago.em)} · ${d.sincronizacao.mercadoPago.resumo}` : ""}
        {d.sincronizacao.email ? ` · E-mail: ${dataHora(d.sincronizacao.email.em)} · ${d.sincronizacao.email.resumo}` : ""}
      </div>
    </div>
  );

  return (
    <>
      <div className="topo">
        <div>
          <h1>Financeiro <Ajuda id="financeiro.tela" /></h1>
          <div className="sub">Quanto entra, quanto sai e o que sobra; as contas a pagar e a receber; o caixa dos próximos dias.</div>
        </div>
        {secao === "contas" && (
        <div className="acoes" style={{ flexWrap: "wrap" }}>
          <input ref={pdfRef} type="file" accept="application/pdf,image/png,image/jpeg" hidden onChange={(e) => e.target.files?.[0] && enviarArquivo(e.target.files[0]).finally(() => (e.target.value = ""))} />
          <input ref={csvRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importarCsv(e.target.files[0]).finally(() => (e.target.value = ""))} />
          {d.conectores.email && (
            <button className="botao" onClick={() => acao.mutateAsync({ rota: "/api/financeiro/ler-email" }).then(() => setMsg({ tipo: "info", texto: "Leitura do e-mail iniciada; as contas aparecem em instantes." }))}>
              Ler e-mail agora
            </button>
          )}
          {d.conectores.email && <Ajuda id="financeiro.lerEmail" />}
          {d.conectores.email && d.sincronizacao.email && <EmailLido em={d.sincronizacao.email.em} resumo={d.sincronizacao.email.resumo} />}
          <button className="botao" onClick={() => csvRef.current?.click()}>
            Importar relatório do Mercado Pago
          </button>
          <Ajuda id="financeiro.importarMp" />
          <button className="botao" onClick={() => pdfRef.current?.click()}>
            Enviar boleto (PDF ou foto)
          </button>
          <Ajuda id="financeiro.enviarBoleto" />
          <button className="botao primario" onClick={() => setNova(true)}>
            + Conta
          </button>
          <Ajuda id="financeiro.novaConta" />
        </div>
        )}
      </div>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginBottom: 12 }}>{msg.texto}</div>}
      <div className="abas" role="tablist" style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {[
          ["visao", "Visão geral"],
          ["contas", "Contas a pagar"],
          ["receber", "A receber"],
          ["caixa", "Caixa"],
          ["relatorios", "Relatórios"],
          ["ajustes", "Ajustes"],
        ].map(([k, r]) => (
          <button key={k} role="tab" aria-selected={secao === k} className={`aba ${secao === k ? "ativa" : ""}`} onClick={() => setSecao(k!)}>
            {r}
          </button>
        ))}
        <Ajuda id="financeiro.abas" />
        <span className="chips" style={{ marginLeft: "auto" }}>
          {(
            [
              ["clinica", "Clínica"],
              ["socia", "Sócia"],
              ["tudo", "Tudo"],
            ] as const
          ).map(([c, r]) => (
            <button key={c} className={`chip ${centroTela === c ? "ativo" : ""}`} onClick={() => setCentroTela(c)}>
              {r}
            </button>
          ))}
          <Ajuda id="financeiro.filtroCentro" />
        </span>
      </div>
      {secao === "visao" && <VisaoGeral centro={centroTela} irPara={irPara} abrirConta={abrirConta} />}
      {secao === "receber" && <AReceber />}
      {secao === "caixa" && (
        <div style={{ display: "grid", gap: 16 }}>
          <PrevisaoCaixa pode={pode} abrirConta={abrirConta} />
          {cartaoConciliacao}
        </div>
      )}
      {secao === "relatorios" && (
        <div style={{ display: "grid", gap: 16 }}>
          <GastosPorCategoria abrirConta={abrirConta} />
          <FechamentoEResumo pode={pode} />
        </div>
      )}
      {secao === "ajustes" && (
        <div style={{ display: "grid", gap: 16 }}>
          <ContasFixas pode={pode} recarregarContas={recarregar} abrirConta={abrirConta} />
          <LancamentoMedx pode={pode} />
        </div>
      )}
      {secao === "contas" && (
      <>
      {!d.conectores.email && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          A leitura automática do e-mail de cobranças liga quando o acesso ao Gmail for configurado (D7): todo e-mail de cobrança aparece na lista “Caixa de cobranças” e vira conta sozinho. Até lá, envie o boleto ou cadastre a conta.
        </div>
      )}

      <div className="kpis">
        <div className={`kpi ${k.vencem7 ? "destaque" : ""} ${filtro === "vencem7" ? "kpi-ativo" : ""}`} {...clicavel((el) => menuCartao.abrir(el, "vencem7"), "Mostrar as contas que vencem em 7 dias", filtro === "vencem7")}>
          <b>{k.vencem7}</b>
          <span>vencem em 7 dias · {reais(k.valor7)} <Ajuda id="financeiro.kpi.vencem7" /></span>
        </div>
        <div className={`kpi ${k.vencidas ? "destaque" : ""} ${filtro === "vencidas" ? "kpi-ativo" : ""}`} {...clicavel((el) => menuCartao.abrir(el, "vencidas"), "Mostrar as contas vencidas", filtro === "vencidas")}>
          <b>{k.vencidas}</b>
          <span>vencidas <Ajuda id="financeiro.kpi.vencidas" /></span>
        </div>
        <div className={`kpi ${filtro === "revisar" ? "kpi-ativo" : ""}`} {...clicavel((el) => menuCartao.abrir(el, "revisar"), "Mostrar as contas para revisar a leitura", filtro === "revisar")}>
          <b>{k.revisar}</b>
          <span>para revisar a leitura <Ajuda id="financeiro.kpi.revisar" /></span>
        </div>
        <div className={`kpi ${filtro === "semMedx" ? "kpi-ativo" : ""}`} {...clicavel((el) => menuCartao.abrir(el, "semMedx"), "Mostrar as contas pagas sem lançamento no MedX", filtro === "semMedx")}>
          <b>{k.pagasSemBaixa}</b>
          <span>pagas sem lançamento no MedX <Ajuda id="financeiro.kpi.semMedx" /></span>
        </div>
        <div className="kpi" {...clicavel(() => irPara("caixa", "conciliacao"), "Ver a conciliação na aba Caixa", false, false)}>
          <b>{k.conciliadoMesPct != null ? `${k.conciliadoMesPct}%` : "—"}</b>
          <span>do mês conciliado <Ajuda id="financeiro.kpi.conciliado" /></span>
        </div>
        <div className={`kpi ${k.divergencias ? "destaque" : ""}`} {...clicavel(() => irPara("caixa", k.divergencias ? "divergencias" : "conciliacao"), "Ver as divergências na aba Caixa", false, false)}>
          <b>{k.divergencias}</b>
          <span>{k.divergencias === 1 ? "divergência" : "divergências"} na conciliação <Ajuda id="financeiro.kpi.divergencias" /></span>
        </div>
      </div>

      {menuCartao.aberto && (
        <MenuContasFiltro
          ancora={menuCartao.aberto.ancora}
          filtro={menuCartao.aberto.item}
          centro={centro}
          fechar={menuCartao.fechar}
          verNaLista={() => filtrarPor(menuCartao.aberto!.item)}
          abrirConta={abrirConta}
        />
      )}

      {nova && <NovaConta fechar={() => setNova(false)} criada={(id) => { setNova(false); setAberta(id); recarregar(); }} />}

      <div className="grade g-objecoes">
        <div className="cartao" id="lista-contas">
          <h2 style={{ flexWrap: "wrap" }}>
            Contas a pagar <Ajuda id="financeiro.contas" />
            <span style={{ marginLeft: "auto" }} />
            <BotaoExcel
              titulo={`Contas a pagar ${filtro ? NOME_FILTRO[filtro] : filtroDia ? `que vencem em ${dataBr(filtroDia)}` : status === "abertas" ? "abertas" : status === "pagas" ? "pagas" : "todas"}`}
              sub={centro === "socia" ? "Sócia" : centro === "clinica" ? "Clínica" : "Clínica e sócia"}
              ajuda="financeiro.contas.excel"
              montar={() => ({
                colunas: [{ t: "Conta" }, { t: "Centro" }, { t: "Categoria" }, { t: "Nota / parcela" }, { t: "Descrição" }, { t: "Vencimento" }, { t: "Valor", num: true }, { t: "Leitura" }, { t: "Situação" }, { t: "MedX" }],
                linhas: d.contas.map((c) => [
                  c.fornecedor,
                  c.centro === "socia" ? "sócia" : "clínica",
                  c.categoria ? (CATEGORIAS[c.categoria] ?? c.categoria) : "",
                  [c.numeroDocumento && `NF ${c.numeroDocumento}`, c.parcela && `parcela ${c.parcela}`].filter(Boolean).join(" · "),
                  c.descricao ?? (c.origem === "email" ? c.assunto : c.origem === "upload" ? "enviada em arquivo" : "cadastro manual"),
                  dataBr(c.vencimento),
                  c.valor,
                  LEITURA[c.leitura][0],
                  STATUS[c.status][0],
                  c.status === "paga" && c.medxStatus ? (MEDX[c.medxStatus] ?? c.medxStatus) : "",
                ]),
              })}
            />
          </h2>
          <div className="abas" role="tablist" style={{ marginTop: 0 }}>
            {[["abertas", "Abertas"], ["pagas", "Pagas"], ["todas", "Todas"]].map(([s, r]) => (
              <button key={s} role="tab" aria-selected={!filtro && !filtroDia && status === s} className={`aba ${!filtro && !filtroDia && status === s ? "ativa" : ""}`} onClick={() => setStatus(s!)}>
                {r}
              </button>
            ))}
            <Ajuda id="financeiro.filtroStatus" />
          </div>
          {filtroDia && (
            <div className="aviso info filtro-cartao" style={{ marginBottom: 8 }}>
              Filtrando: <b>vencem em {dataBr(filtroDia)}</b> (clínica e sócia) · {d.dia === filtroDia ? `${d.contas.length} conta(s)` : "carregando…"} ·{" "}
              <button type="button" className="link-botao" onClick={() => setFiltroDia(null)}>
                Limpar
              </button>{" "}
              <Ajuda id="financeiro.detalhe.contasDia" />
            </div>
          )}
          {filtro && (
            <div className="aviso info filtro-cartao" style={{ marginBottom: 8 }}>
              Filtrando: <b>{NOME_FILTRO[filtro]}</b> · {d.filtro === filtro ? `${d.contas.length} conta(s)` : "carregando…"} ·{" "}
              <button type="button" className="link-botao" onClick={() => setFiltro(null)}>
                Limpar
              </button>{" "}
              <Ajuda id="financeiro.contas.filtroCartao" />
            </div>
          )}
          {d.contas.length === 0 ? (
            <div className="vazio">Nenhuma conta aqui.</div>
          ) : (
            // Depois do "Ver mais", a lista fica numa caixa com barra de rolagem e os títulos das colunas fixos (diretor, 29/12);
            // com uma conta aberta, a caixa se solta para o formulário não ficar espremido.
            <div className={`rolagem ${mostrarContas > POR_VEZ && !aberta ? "rolagem-lista" : ""}`}>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Conta</th>
                    <th>Vencimento</th>
                    <th className="num">Valor</th>
                    <th>Leitura <Ajuda id="financeiro.colLeitura" /></th>
                    <th>Situação <Ajuda id="financeiro.colSituacao" /></th>
                  </tr>
                </thead>
                <tbody>
                  {d.contas.slice(0, mostrarContas).map((c) => {
                    const vencida = c.vencimento && c.vencimento < d.hoje && ["a_pagar", "aprovada"].includes(c.status);
                    return (
                      <Fragment key={c.id}>
                        <tr
                          id={`conta-${c.id}`}
                          className={`clicavel ${aberta === c.id ? "sel" : ""}`}
                          onClick={(e) => {
                            // Na caixa com barra de rolagem (depois do "Ver mais"), a conta aberta solta a caixa (o formulário
                            // não fica espremido); a linha volta para o alto da tela.
                            const naCaixa = !!e.currentTarget.closest(".rolagem-lista");
                            setAberta(aberta === c.id ? null : c.id);
                            if (naCaixa && aberta !== c.id) requestAnimationFrame(() => document.getElementById(`conta-${c.id}`)?.scrollIntoView({ block: "start" }));
                          }}
                        >
                          <td>
                            <b>{c.fornecedor}</b> {c.centro === "socia" && <span className="pilula p-roxo">sócia</span>}{" "}
                            {c.origem === "fixa" && <span className="pilula p-azul">fixa</span>}{" "}
                            {c.categoria && <span className="pilula p-cinza">{CATEGORIAS[c.categoria] ?? c.categoria}</span>}
                            <div className="mudo" style={{ fontSize: 12 }}>
                              {[c.numeroDocumento && `NF ${c.numeroDocumento}`, c.parcela && `parcela ${c.parcela}`].filter(Boolean).join(" · ")}
                              {(c.numeroDocumento || c.parcela) && " · "}
                              {c.descricao ?? (c.origem === "email" ? c.assunto : c.origem === "upload" ? "enviada em arquivo" : "cadastro manual")}
                            </div>
                            {c.status === "duplicada" && c.duplicada?.original && (
                              <div className="mudo" style={{ fontSize: 12 }}>
                                Duplicada de: {c.duplicada.original.fornecedor} · {reais(c.duplicada.original.valor)} · {dataBr(c.duplicada.original.vencimento)}
                              </div>
                            )}
                          </td>
                          <td className={vencida ? "texto-vermelho" : ""}>{dataBr(c.vencimento)}{vencida ? " · vencida" : ""}</td>
                          <td className="num">{reais(c.valor)}</td>
                          <td>
                            <span className={`pilula ${LEITURA[c.leitura][1]}`} title={c.leituraDetalhe?.avisos?.join("; ")}>
                              {LEITURA[c.leitura][0]}
                            </span>
                          </td>
                          <td>
                            <span className={`pilula ${STATUS[c.status][1]}`}>{STATUS[c.status][0]}</span>
                            {c.status === "paga" && c.medxStatus && <div className="mudo" style={{ fontSize: 11 }}>{MEDX[c.medxStatus] ?? c.medxStatus}</div>}
                          </td>
                        </tr>
                        {aberta === c.id && (
                          <tr>
                            <td colSpan={5} style={{ background: "#fbf4e6" }}>
                              <EditorConta conta={c} pode={pode} hoje={d.hoje} recarregar={recarregar} modoPayout={d.modoPayout} abrirOriginal={(o) => abrirConta(o.id, o.status === "paga", o.centro)} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <VerMais
            mostrando={mostrarContas}
            total={d.contas.length}
            setLimite={(n) => {
              if (n < mostrarContas && d.contas.findIndex((c) => c.id === aberta) >= n) setAberta(null);
              setLimite(n);
            }}
            ajuda="financeiro.contas.verMais"
          />
        </div>

        <div className="contas-lado" style={{ display: "grid", gap: 14 }}>
          <Calendario painel={d} abrir={(el, dia) => menuCartao.abrir(el, { dia })} />
        </div>
      </div>
      <CaixaCobrancas abrirConta={(id) => { setStatus("todas"); setAberta(id); window.scrollTo({ top: 0, behavior: "smooth" }); }} recarregarContas={recarregar} />
      </>
      )}
    </>
  );
}

interface EmailLido {
  emailId: string;
  assunto: string | null;
  remetente: string | null;
  recebidoEm: string | null;
  lidoEm: string;
  situacao: "conta" | "nao_cobranca" | "comprovante" | "erro" | "ignorado" | null;
  leitura: "ia" | "texto" | null;
  erro: string | null;
  contaId: string | null;
  fornecedor: string | null;
  valor: string | null;
  vencimento: string | null;
  statusConta: string | null;
}

const SITUACAO_EMAIL: Record<string, [string, string]> = {
  conta: ["virou conta", "p-verde"],
  nao_cobranca: ["não é cobrança", "p-cinza"],
  comprovante: ["comprovante (já pago)", "p-azul"],
  erro: ["erro na leitura", "p-vermelho"],
  ignorado: ["ignorado", "p-cinza"],
};

/** C1 · Todos os e-mails lidos da caixa de cobranças, com o que a leitura decidiu. */
function CaixaCobrancas({ abrirConta, recarregarContas }: { abrirConta: (id: string) => void; recarregarContas: () => void }) {
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState<"todos" | "conta" | "outros">("todos");
  const [limite, setLimite] = useState(POR_VEZ);
  useEffect(() => setLimite(POR_VEZ), [filtro]);
  const [erro, setErro] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["financeiro-emails"],
    queryFn: () => api<{ emails: EmailLido[]; resumo: { total: number; contas: number; naoCobranca: number; erros: number; ignorados: number }; conectado: boolean; caixa: string }>("/api/financeiro/emails"),
    refetchInterval: 60_000,
  });
  const acao = useMutation({
    mutationFn: (rota: string) => api<{ id?: string }>(rota, { corpo: {} }),
    onSuccess: (r) => {
      setErro(null);
      qc.invalidateQueries({ queryKey: ["financeiro-emails"] });
      recarregarContas();
      if (r.id) abrirConta(r.id);
    },
    onError: (e) => setErro((e as Error).message),
  });
  if (!q.data) return null;
  const { emails, resumo, conectado, caixa } = q.data;
  const lista = emails.filter((e) => filtro === "todos" || (filtro === "conta" ? e.situacao === "conta" : e.situacao !== "conta"));
  return (
    <div className="cartao" style={{ marginTop: 16 }}>
      <h3>
        Caixa de cobranças <span className="mudo" style={{ fontWeight: 400, fontSize: 13 }}>últimos 60 dias · lida a cada 30 min (7h–20h)</span> <Ajuda id="financeiro.caixa" />
        {emails.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {emails.length > 0 && (
          <BotaoExcel
            titulo={`Caixa de cobranças ${filtro === "conta" ? "que viraram conta" : filtro === "outros" ? "que não viraram conta" : "todos"}`}
            sub={`Caixa lida: ${caixa} · últimos 60 dias`}
            ajuda="financeiro.caixa.excel"
            montar={() => ({
              colunas: [{ t: "Recebido em" }, { t: "Hora" }, { t: "Assunto" }, { t: "Remetente" }, { t: "Situação" }, { t: "Observação" }, { t: "Conta" }, { t: "Valor", num: true }, { t: "Vencimento" }],
              linhas: lista.map((e) => {
                const [dia, hora] = dataHora(e.recebidoEm ?? e.lidoEm).split(", ");
                return [
                  dia,
                  hora ?? "",
                  e.assunto || "(sem assunto)",
                  e.remetente ?? "",
                  (SITUACAO_EMAIL[e.situacao ?? "nao_cobranca"] ?? ["—"])[0],
                  e.erro ?? (e.leitura === "texto" && e.situacao === "conta" ? "lida sem IA · confira" : ""),
                  e.fornecedor ?? "",
                  e.contaId && e.valor != null ? reais(Number(e.valor)) : "",
                  e.contaId && e.vencimento ? dataBr(e.vencimento) : "",
                ];
              }),
            })}
          />
        )}
      </h3>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
        Lendo <b>{caixa}</b>
        {!conectado && " (acesso ainda não configurado)"} · muda em <Link to="/regras">Regras → e-mail da caixa de cobranças</Link>.
      </div>
      {!conectado && emails.length === 0 ? (
        <div className="vazio">Os e-mails de cobrança aparecem aqui quando o acesso à caixa (Microsoft 365 ou Gmail) for configurado.</div>
      ) : (
        <>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            {resumo.total} e-mails · {resumo.contas} viraram conta · {resumo.naoCobranca} não eram cobrança{resumo.erros ? ` · ${resumo.erros} com erro` : ""}
            {resumo.ignorados ? ` · ${resumo.ignorados} ignorados` : ""}. Se um e-mail de cobrança ficou de fora, use “Virar conta”.
          </div>
          <div className="abas" role="tablist" style={{ marginTop: 0 }}>
            {(
              [
                ["todos", "Todos"],
                ["conta", "Viraram conta"],
                ["outros", "Não viraram conta"],
              ] as const
            ).map(([f, r]) => (
              <button key={f} role="tab" aria-selected={filtro === f} className={`aba ${filtro === f ? "ativa" : ""}`} onClick={() => setFiltro(f)}>
                {r}
              </button>
            ))}
            <Ajuda id="financeiro.caixa.filtros" />
          </div>
          {erro && <div className="aviso erro" style={{ marginBottom: 8 }}>{erro}</div>}
          {lista.length === 0 ? (
            <div className="vazio">Nenhum e-mail aqui.</div>
          ) : (
            // Depois do "Ver mais", caixa com barra de rolagem e títulos das colunas fixos (diretor, 29/12).
            <div className={`rolagem ${limite > POR_VEZ && lista.length > POR_VEZ ? "rolagem-lista" : ""}`}>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Recebido</th>
                    <th>E-mail</th>
                    <th>Situação</th>
                    <th>Conta</th>
                    <th><Ajuda id="financeiro.caixa.acoes" /></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.slice(0, Math.min(limite, lista.length)).map((e) => {
                    const [rotulo, cor] = SITUACAO_EMAIL[e.situacao ?? "nao_cobranca"] ?? ["—", "p-cinza"];
                    return (
                      <tr key={e.emailId}>
                        <td className="mudo" style={{ whiteSpace: "nowrap" }}>{dataHora(e.recebidoEm ?? e.lidoEm)}</td>
                        <td style={{ maxWidth: 360 }}>
                          <div className="duas-linhas">{e.assunto || "(sem assunto)"}</div>
                          <div className="mudo" style={{ fontSize: 12 }}>{e.remetente ?? "—"}</div>
                        </td>
                        <td>
                          <span className={`pilula ${cor}`}>{rotulo}</span>
                          {e.leitura === "texto" && e.situacao === "conta" && <div className="mudo" style={{ fontSize: 11 }}>lida sem IA · confira</div>}
                          {e.erro && <div className="mudo" style={{ fontSize: 11 }} title={e.erro}>{e.erro.slice(0, 60)}</div>}
                        </td>
                        <td>
                          {e.contaId ? (
                            <button className="link" onClick={() => abrirConta(e.contaId!)}>
                              {e.fornecedor} · {reais(e.valor != null ? Number(e.valor) : null)}
                              {e.vencimento ? ` · vence ${e.vencimento.split("-").reverse().join("/")}` : ""}
                            </button>
                          ) : (
                            <span className="mudo">—</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {!e.contaId && conectado && (
                            <button className="botao" disabled={acao.isPending} onClick={() => acao.mutate(`/api/financeiro/emails/${encodeURIComponent(e.emailId)}/conta`)}>
                              Virar conta
                            </button>
                          )}
                          {!e.contaId && e.situacao !== "ignorado" && (
                            <button className="botao" style={{ marginLeft: 6 }} disabled={acao.isPending} onClick={() => acao.mutate(`/api/financeiro/emails/${encodeURIComponent(e.emailId)}/ignorar`)}>
                              Ignorar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <VerMais mostrando={Math.min(limite, lista.length)} total={lista.length} setLimite={setLimite} ajuda="financeiro.caixa.verMais" />
        </>
      )}
    </div>
  );
}

function Calendario({ painel: d, abrir }: { painel: Painel; abrir: (el: HTMLElement, dia: string) => void }) {
  const dias = Array.from({ length: 30 }, (_, i) => {
    const dt = new Date(`${d.hoje}T12:00:00-03:00`);
    dt.setDate(dt.getDate() + i);
    return dt.toISOString().slice(0, 10);
  });
  const por = (dia: string, centro: string) => d.calendario.find((c) => c.dia === dia && c.centro === centro)?.total ?? 0;
  const max = Math.max(1, ...dias.map((x) => por(x, "clinica") + por(x, "socia")));
  const comConta = dias.filter((x) => por(x, "clinica") + por(x, "socia") > 0);
  return (
    <div className="cartao calendario-cartao">
      <h2>
        Próximos 30 dias <Ajuda id="financeiro.calendario" />
        {comConta.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {comConta.length > 0 && (
          <BotaoExcel
            titulo="Vencimentos dos próximos 30 dias"
            sub="Contas abertas da clínica e da sócia, por dia de vencimento"
            ajuda="financeiro.calendario.excel"
            montar={() => ({
              colunas: [{ t: "Vencimento" }, { t: "Clínica", num: true }, { t: "Sócia", num: true }, { t: "Total", num: true }],
              linhas: comConta.map((x) => [dataBr(x), reais(por(x, "clinica")), reais(por(x, "socia")), reais(por(x, "clinica") + por(x, "socia"))]),
              totais: [["Total", ...(["clinica", "socia"] as const).map((c) => reais(comConta.reduce((s, x) => s + por(x, c), 0))), reais(comConta.reduce((s, x) => s + por(x, "clinica") + por(x, "socia"), 0))]],
            })}
          />
        )}
      </h2>
      <div className="calendario-barras">
        {dias.map((x) => {
          const cl = por(x, "clinica");
          const so = por(x, "socia");
          // Só os dias com vencimento abrem o menu (os outros não têm conta para listar).
          return (
            <div key={x} title={`${dataBr(x)} · clínica ${reais(cl)} · sócia ${reais(so)}`} {...(cl + so > 0 ? clicavel((el) => abrir(el, x), `Ver as contas que vencem em ${dataBr(x)}`) : { "aria-hidden": true })}>
              <i className="socia" style={{ height: `${(so / max) * 100}%` }} />
              <i style={{ height: `${(cl / max) * 100}%` }} />
            </div>
          );
        })}
      </div>
      <div className="mudo" style={{ fontSize: 11, display: "flex", gap: 12, margin: "4px 0 8px" }}>
        <span><span className="ponto" style={{ background: "var(--cafe)" }} /> clínica</span>
        <span><span className="ponto" style={{ background: "var(--ouro)" }} /> sócia</span>
      </div>
      {comConta.length === 0 ? (
        <div className="mudo">Nenhum vencimento nos próximos 30 dias.</div>
      ) : (
        comConta.slice(0, 8).map((x) => (
          <div className="linha-kv" key={x} {...clicavel((el) => abrir(el, x), `Ver as contas que vencem em ${dataBr(x)}`)}>
            <span>{dataBr(x)}</span>
            <b>{reais(por(x, "clinica") + por(x, "socia"))}</b>
          </div>
        ))
      )}
    </div>
  );
}

function CamposConta({ v, set }: { v: Record<string, string>; set: (k: string, val: string) => void }) {
  const [linhaInfo, setLinhaInfo] = useState<string | null>(null);
  const conferirLinha = async () => {
    if (!v.linhaDigitavel?.replace(/\D/g, "")) return setLinhaInfo(null);
    const r = await api<{ valido: boolean; valor?: number | null; vencimento?: string | null; erro?: string }>("/api/financeiro/linha", { corpo: { linha: v.linhaDigitavel } });
    if (!r.valido) return setLinhaInfo(`Linha inválida: ${r.erro ?? "confira os números"}`);
    if (r.valor != null && !v.valor) set("valor", String(r.valor));
    if (r.vencimento && !v.vencimento) set("vencimento", r.vencimento);
    setLinhaInfo(`Linha válida · ${reais(r.valor ?? null)}${r.vencimento ? ` · vence ${dataBr(r.vencimento)}` : ""}`);
  };
  return (
    <div className="form-conta">
      <div className="campo">
        <label>Fornecedor</label>
        <input value={v.fornecedor ?? ""} onChange={(e) => set("fornecedor", e.target.value)} />
      </div>
      <div className="campo">
        <label>Descrição</label>
        <input value={v.descricao ?? ""} onChange={(e) => set("descricao", e.target.value)} />
      </div>
      <div className="campo">
        <label>Valor (R$)</label>
        <input type="number" step="0.01" min="0" value={v.valor ?? ""} onChange={(e) => set("valor", e.target.value)} />
      </div>
      <div className="campo">
        <label>Vencimento</label>
        <input type="date" value={v.vencimento ?? ""} onChange={(e) => set("vencimento", e.target.value)} />
      </div>
      <div className="campo">
        <label>Nº da nota / documento <Ajuda id="financeiro.campo.documento" /></label>
        <input value={v.numeroDocumento ?? ""} onChange={(e) => set("numeroDocumento", e.target.value)} />
      </div>
      <div className="campo">
        <label>Parcela <Ajuda id="financeiro.campo.parcela" /></label>
        <input value={v.parcela ?? ""} placeholder="1/3" onChange={(e) => set("parcela", e.target.value)} />
      </div>
      <div className="campo">
        <label>Categoria <Ajuda id="financeiro.campo.categoria" /></label>
        <SeletorCategoria valor={v.categoria ?? ""} mudar={(x) => set("categoria", x)} />
      </div>
      <div className="campo">
        <label>Centro <Ajuda id="financeiro.campo.centro" /></label>
        <select value={v.centro ?? "clinica"} onChange={(e) => set("centro", e.target.value)}>
          <option value="clinica">Clínica</option>
          <option value="socia">Sócia</option>
        </select>
      </div>
      <div className="campo" style={{ gridColumn: "1 / -1" }}>
        <label>Linha digitável <Ajuda id="financeiro.campo.linha" /></label>
        <input value={v.linhaDigitavel ?? ""} onChange={(e) => set("linhaDigitavel", e.target.value)} onBlur={conferirLinha} placeholder="Cole os números do boleto" />
        {linhaInfo && <span className="ajuda">{linhaInfo}</span>}
      </div>
      <div className="campo" style={{ gridColumn: "1 / -1" }}>
        <label>Pix copia e cola <Ajuda id="financeiro.campo.pix" /></label>
        <input value={v.pixCopiaECola ?? ""} onChange={(e) => set("pixCopiaECola", e.target.value)} />
      </div>
    </div>
  );
}

const corpoConta = (v: Record<string, string>) => ({
  fornecedor: v.fornecedor?.trim() || "Fornecedor",
  descricao: v.descricao?.trim() || null,
  valor: v.valor ? Number(v.valor) : null,
  vencimento: v.vencimento || null,
  linhaDigitavel: v.linhaDigitavel?.trim() || null,
  pixCopiaECola: v.pixCopiaECola?.trim() || null,
  numeroDocumento: v.numeroDocumento?.trim() || null,
  parcela: v.parcela?.replace(/\s*de\s*/i, "/").replace(/\s/g, "") || null,
  centro: (v.centro as "clinica" | "socia") || "clinica",
  ...(v.categoria ? { categoria: v.categoria } : {}),
});

function NovaConta({ fechar, criada }: { fechar: () => void; criada: (id: string) => void }) {
  const [v, setV] = useState<Record<string, string>>({ centro: "clinica" });
  const [erro, setErro] = useState<string | null>(null);
  const salvar = async () => {
    try {
      const r = await api<{ id: string }>("/api/financeiro/contas", { corpo: corpoConta(v) });
      criada(r.id);
    } catch (e) {
      setErro((e as Error).message);
    }
  };
  return (
    <div className="cartao" style={{ marginBottom: 14 }}>
      <h2>Nova conta <Ajuda id="financeiro.formConta" /></h2>
      <CamposConta v={v} set={(k, val) => setV((x) => ({ ...x, [k]: val }))} />
      {erro && <div className="aviso erro">{erro}</div>}
      <div className="acoes-linha">
        <button className="botao primario" disabled={!v.fornecedor?.trim()} onClick={salvar}>
          Salvar
        </button>
        <button className="botao" onClick={fechar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function EditorConta({
  conta: c,
  pode,
  hoje,
  recarregar,
  modoPayout,
  abrirOriginal,
}: {
  conta: Conta;
  pode: (p: string) => boolean;
  hoje: string;
  recarregar: () => void;
  modoPayout: Painel["modoPayout"];
  abrirOriginal: (o: { id: string; status: string; centro: string }) => void;
}) {
  const [chave, setChave] = useState(c.pixChave ?? c.chaveSugerida ?? "");
  const [v, setV] = useState<Record<string, string>>({
    fornecedor: c.fornecedor,
    descricao: c.descricao ?? "",
    valor: c.valor != null ? String(c.valor) : "",
    vencimento: c.vencimento ?? "",
    linhaDigitavel: c.linhaDigitavel ?? "",
    pixCopiaECola: c.pixCopiaECola ?? "",
    numeroDocumento: c.numeroDocumento ?? "",
    parcela: c.parcela ?? "",
    centro: c.centro,
    categoria: c.categoria ?? "",
  });
  const [categoria, setCategoria] = useState(c.categoria ?? "");
  const comprovanteRef = useRef<HTMLInputElement>(null);
  const anexarComprovante = async (f: File) => {
    try {
      await api(`/api/financeiro/contas/${c.id}/comprovante`, { corpo: { nome: f.name, tipo: f.type, base64: await lerArquivo(f, "base64") } });
      setMsg({ tipo: "ok", texto: "Comprovante anexado. Ele vai no fechamento do mês." });
      recarregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  const [pagaEm, setPagaEm] = useState(hoje);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const fazer = async (rota: string, corpo: unknown, texto: string, metodo?: string) => {
    try {
      await api(rota, { corpo, metodo });
      setMsg({ tipo: "ok", texto });
      recarregar();
    } catch (e) {
      setMsg({ tipo: "erro", texto: (e as Error).message });
    }
  };
  const copiar = (t: string) => navigator.clipboard?.writeText(t).then(() => setMsg({ tipo: "ok", texto: "Copiado." }));
  const editavel = c.status !== "paga" && c.status !== "cancelada";

  return (
    <div style={{ padding: "4px 2px" }}>
      {c.leituraDetalhe?.avisos?.length ? (
        <div className="aviso atencao" style={{ marginBottom: 8 }}>
          Conferir: {c.leituraDetalhe.avisos.join(" · ")}
        </div>
      ) : null}
      {c.status === "duplicada" && (
        <div className="aviso atencao" style={{ marginBottom: 8 }}>
          {c.duplicada?.original ? (
            <>
              Duplicada de:{" "}
              <a href={`#conta-${c.duplicada.original.id}`} onClick={(e) => { e.preventDefault(); abrirOriginal(c.duplicada!.original!); }}>
                {c.duplicada.original.fornecedor} · {reais(c.duplicada.original.valor)} · {dataBr(c.duplicada.original.vencimento)}
              </a>
              {c.duplicada.original.status === "paga" ? " (já paga)" : ""}
            </>
          ) : (
            "Parece repetida de outra conta da lista."
          )}
          {c.duplicada?.criterio && <div style={{ fontSize: 12 }}>Por quê: {c.duplicada.criterio}.</div>}
          <div style={{ fontSize: 12 }}>Ela não entra nos totais e não pode ser aprovada nem paga. Se for repetida, cancele. Se não for, clique em “Não é duplicada”.</div>
          <div className="acoes-linha" style={{ marginTop: 6 }}>
            <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}/nao-duplicada`, {}, "Pronto: a conta voltou para a lista como a pagar.")}>
              Não é duplicada
            </button>
            <Ajuda id="financeiro.naoDuplicada" />
          </div>
        </div>
      )}
      {c.origem === "email" && (
        <div className="mudo" style={{ fontSize: 12, marginBottom: 8 }}>
          E-mail de {c.remetente} · “{c.assunto}”
        </div>
      )}
      {editavel ? (
        <CamposConta v={v} set={(k, val) => setV((x) => ({ ...x, [k]: val }))} />
      ) : (
        <div className="mudo" style={{ marginBottom: 8 }}>
          {c.status === "paga" ? `Paga em ${dataBr(c.pagaEm)} (${c.pagaComo === "conciliacao_mp" ? "baixada pelo relatório do Mercado Pago" : c.pagaComo === "payout" ? "Pix enviado pelo painel" : "marcada à mão"}).` : "Conta cancelada."}{" "}
          {c.medxStatus && (MEDX[c.medxStatus] ?? c.medxStatus)}
          {c.medxErro && <div style={{ fontSize: 12 }}>{c.medxErro}</div>}
          <div className="linha-instrucao" style={{ marginTop: 6 }}>
            <label style={{ fontWeight: 600 }}>Categoria <Ajuda id="financeiro.campo.categoria" /></label>
            <span style={{ flex: "0 0 260px" }}>
              <SeletorCategoria valor={categoria} mudar={setCategoria} vazio="Sem categoria" />
            </span>
            {categoria && categoria !== (c.categoria ?? "") && (
              <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}`, { categoria }, "Categoria salva.", "PATCH")}>
                Salvar categoria
              </button>
            )}
          </div>
        </div>
      )}
      {c.payoutStatus && c.status !== "paga" && (
        <div className={`aviso ${c.payoutStatus === "falhou" || c.payoutStatus === "cancelado" ? "erro" : "info"}`} style={{ marginBottom: 8 }}>
          Pix ao fornecedor: <b>{{ enviado: "enviado, aguardando o Mercado Pago", processando: "em processamento", pago: "pago", falhou: "não saiu", cancelado: "cancelado" }[c.payoutStatus]}</b>
          {c.payoutDetalhe ? ` · ${c.payoutDetalhe}` : ""}
          {(c.payoutStatus === "falhou" || c.payoutStatus === "cancelado") && " · confira a chave e tente de novo, ou pague pelo app."}
        </div>
      )}
      <div className="acoes-linha" style={{ marginTop: 6 }}>
        {editavel && (
          <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}`, corpoConta(v), "Salvo.", "PATCH")}>
            Salvar
          </button>
        )}
        {c.status === "a_pagar" && pode("financeiro:aprovar") && (
          <button className="botao primario" onClick={() => fazer(`/api/financeiro/contas/${c.id}/aprovar`, {}, "Pagamento aprovado. Pague pelo botão Pagar via Pix (quando ligado) ou pelo app do Mercado Pago; a baixa vem sozinha.")}>
            Aprovar pagamento
          </button>
        )}
        {c.status === "a_pagar" && pode("financeiro:aprovar") && <Ajuda id="financeiro.aprovar" />}
        {c.status === "aprovada" && pode("financeiro:aprovar") && modoPayout !== "desligado" && !["enviado", "processando", "pago"].includes(c.payoutStatus ?? "") && (
          <span className="linha-instrucao" style={{ marginTop: 0 }}>
            <input aria-label="Chave Pix do fornecedor" placeholder="chave Pix do fornecedor" value={chave} onChange={(e) => setChave(e.target.value)} style={{ flex: "0 0 230px" }} />
            <Ajuda id="financeiro.chavePix" />
            {chave.trim() && chave.trim() !== c.pixChave && (
              <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}/chave-pix`, { chave }, "Chave Pix salva.")}>
                Salvar chave
              </button>
            )}
            {c.pixChave && chave.trim() === c.pixChave && (
              <button
                className="botao primario"
                onClick={() =>
                  confirm(`Enviar Pix de ${reais(c.valor)} para ${c.fornecedor} (chave ${c.pixChaveTipo} ${c.pixChave})?${modoPayout === "somente_teste" ? "\n\nAmbiente de teste do Mercado Pago: nenhum dinheiro sai." : ""}`) &&
                  fazer(`/api/financeiro/contas/${c.id}/pagar-pix`, {}, "Pix enviado ao Mercado Pago. A baixa vem sozinha quando ele confirmar.")
                }
              >
                Pagar via Pix
              </button>
            )}
            {c.pixChave && chave.trim() === c.pixChave && <Ajuda id="financeiro.pagarPix" />}
          </span>
        )}
        {(c.status === "a_pagar" || c.status === "aprovada") && pode("financeiro:aprovar") && (
          <span className="linha-instrucao" style={{ marginTop: 0 }}>
            <input type="date" value={pagaEm} onChange={(e) => setPagaEm(e.target.value)} aria-label="Data do pagamento" style={{ flex: "0 0 150px" }} />
            <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}/paga`, { pagaEm }, "Marcada como paga.")}>
              Marcar paga
            </button>
            <Ajuda id="financeiro.marcarPaga" />
          </span>
        )}
        {c.status === "paga" && c.centro === "clinica" && c.medxStatus !== "lancada" && pode("financeiro:aprovar") && (
          <button className="botao" onClick={() => fazer(`/api/financeiro/contas/${c.id}/lancar-medx`, {}, "Lançamento no MedX enfileirado.")}>
            Lançar no MedX
          </button>
        )}
        {c.status === "paga" && c.centro === "clinica" && c.medxStatus !== "lancada" && pode("financeiro:aprovar") && <Ajuda id="financeiro.lancarMedx" />}
        {c.linhaDigitavel && (
          <button className="botao" onClick={() => copiar(c.linhaDigitavel!)}>
            Copiar linha digitável
          </button>
        )}
        {c.linhaDigitavel && <Ajuda id="financeiro.copiarLinha" />}
        {c.pixCopiaECola && (
          <button className="botao" onClick={() => copiar(c.pixCopiaECola!)}>
            Copiar Pix
          </button>
        )}
        {c.pixCopiaECola && <Ajuda id="financeiro.copiarPix" />}
        {c.temArquivo && (
          <a className="botao" href={`/api/financeiro/contas/${c.id}/arquivo`} target="_blank" rel="noreferrer">
            Ver arquivo
          </a>
        )}
        {c.temArquivo && <Ajuda id="financeiro.verArquivo" />}
        <input ref={comprovanteRef} type="file" accept="application/pdf,image/png,image/jpeg" hidden onChange={(e) => e.target.files?.[0] && anexarComprovante(e.target.files[0]).finally(() => (e.target.value = ""))} />
        {c.temComprovante ? (
          <a className="botao" href={`/api/financeiro/contas/${c.id}/comprovante`} target="_blank" rel="noreferrer">
            Ver comprovante
          </a>
        ) : (
          c.status !== "cancelada" && (
            <button className="botao" onClick={() => comprovanteRef.current?.click()}>
              Anexar comprovante
            </button>
          )
        )}
        {(c.temComprovante || c.status !== "cancelada") && <Ajuda id="financeiro.comprovante" />}
        {editavel && (
          <button className="botao perigo" onClick={() => fazer(`/api/financeiro/contas/${c.id}/cancelar`, {}, "Conta cancelada.")}>
            Cancelar conta
          </button>
        )}
        {editavel && <Ajuda id="financeiro.cancelarConta" />}
      </div>
      {msg && <div className={`aviso ${msg.tipo}`} style={{ marginTop: 8 }}>{msg.texto}</div>}
    </div>
  );
}
