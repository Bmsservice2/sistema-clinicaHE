import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Ajuda } from "../ajuda/Ajuda";
import { BotaoExcel } from "./BotaoExcel";
import { api, dataHora } from "../api";
import { clicavel, MenuCaixa, MenuDetalhe, useMenu, type PedidoDetalhe } from "./FinanceiroDetalhe";

/** Visão geral do Financeiro (para o dono da clínica) e a aba "A receber". */

export type Centro = "clinica" | "socia" | "tudo";

interface InfoMedx {
  geradoEm: string;
  avisos: string[];
  periodos: { receitas: string; aReceber: string; profissionais: string; procedimentos: string };
  /** "faturas": o MedX não tem recebimentos baixados e as entradas mostram o faturado. */
  fonteEntradas?: "recebimentos" | "faturas";
}
/** Conferência com os totais do próprio MedX (feita a cada leitura): itens da Visão geral e do A receber. */
interface ConferenciaMedx {
  em: string;
  situacao: "ok" | "divergente" | "incompleta";
  itens: { chave: string; grupo?: "visao" | "aReceber"; nome: string; painel: number | null; medx: number | null; diferenca: number | null; ok: boolean | null; dinheiro: boolean }[];
  /** Não é da leitura atual do MedX (a última conferência falhou ou a foto veio sem os dados). */
  desatualizada?: boolean;
}
function ConferidoMedx({ c, grupo }: { c: ConferenciaMedx | null | undefined; grupo: "visao" | "aReceber" }) {
  if (!c) return null;
  const itens = c.itens.filter((i) => (i.grupo ?? "aReceber") === grupo);
  if (!itens.length && !c.desatualizada) return null;
  const fuso = { timeZone: "America/Sao_Paulo" } as const;
  const dia = (d: Date) => d.toLocaleDateString("pt-BR", fuso);
  // Conferência de outro dia aparece com a data, para não parecer de agora.
  const hora =
    (dia(new Date(c.em)) === dia(new Date()) ? "" : `${dia(new Date(c.em)).slice(0, 5)} `) +
    new Date(c.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", ...fuso });
  const ruins = itens.filter((i) => i.ok === false);
  const situacao = ruins.length ? "divergente" : !itens.length || itens.some((i) => i.ok == null) ? "incompleta" : "ok";
  const texto =
    situacao === "ok"
      ? "bate"
      : situacao === "incompleta"
        ? "o MedX não respondeu todos os totais"
        : ruins.map((i) => (i.dinheiro ? `diferença de ${reais(Math.abs(i.diferenca ?? 0))} em ${i.nome}` : `diferença de ${Math.abs(i.diferenca ?? 0)} em ${i.nome}`)).join("; ");
  return (
    <span className={situacao === "divergente" ? "texto-vermelho" : undefined}>
      {grupo === "visao" ? "Lançamentos pagos do MedX (vencimento no mês até hoje) conferidos" : "Conferido com o MedX"} {hora.includes("/") ? "em" : "às"} {hora}: {texto}
      {c.desatualizada ? " (desatualizada: não é da última leitura do MedX)" : ""} <Ajuda id={grupo === "visao" ? "financeiro.conferenciaMedxVisao" : "financeiro.conferenciaMedx"} />
    </span>
  );
}
interface Comparacao {
  valor: number | null;
  anterior: number | null;
  variacao: number | null;
}
interface Visao {
  hoje: string;
  centro: Centro;
  medx: InfoMedx | null;
  conferenciaMedx?: ConferenciaMedx | null;
  blocos: {
    periodo: { mes: string; ateDia: number; comparadoCom: string; ateDiaComparado: number };
    entradas: Comparacao;
    saidas: Comparacao;
    resultado: Comparacao;
    margem: Comparacao;
  };
  mesAMes: { mes: string; rotulo: string; entradas: number; saidas: number; resultado: number; parcial: boolean }[];
  categorias: { categoria: string; nome: string; atual: number; media: number; variacao: number | null; estourou: boolean }[];
  origem: {
    porTipo: { nome: string; total: number }[];
    porConta: { nome: string; total: number }[];
    porProfissional: { nome: string; total: number; faturas: number }[] | null;
    porProcedimento: { nome: string; total: number; quantidade: number }[] | null;
  } | null;
  saude: {
    base: string;
    receitaMedia: number;
    custoFixoMedio: number;
    custoVariavelMedio: number;
    contasFixasCadastradas: number;
    pontoEquilibrio: number | null;
    custoFixoPct: number | null;
    insumosPct: number | null;
    ticketMedio: number | null;
    pacientesMes: number;
    pacientesMesAnterior: number;
  } | null;
}
interface Previsao {
  hoje: string;
  saldoAtual: { valor: number; data: string } | null;
  serie: { dia: string; entradas: number; saidas: number; saldo: number }[];
  em30: { entradas: number; saidas: number; saldoFinal: number };
  menorSaldo: { dia: string; saldo: number };
}

// Paleta validada (contraste, daltonismo e separação) sobre o fundo dos cartões #fffdf9.
const COR = { entradas: "#a87a35", saidas: "#5b4fa3", resultado: "#d0457a" };

const reais = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const reaisCurto = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1_000_000 ? `${(a / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : a >= 1000 ? `${(a / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : a.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  return `${v < 0 ? "−" : ""}R$ ${s}`;
};
const pct = (v: number | null | undefined, casas = 1) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: casas })}%`);
const dataBr = (d: string) => d.split("-").reverse().join("/");
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m: string) => NOMES_MES[Number(m.slice(5, 7)) - 1] ?? m;

/** Linha "▲ 20% vs novembro": a cor diz se a mudança é boa ou ruim (despesa subindo é ruim). */
function Variacao({ v, bomSubir, sufixo, comparado }: { v: number | null; bomSubir: boolean; sufixo?: string; comparado: string }) {
  if (v == null) return <div className="variacao neutra">sem base para comparar com {comparado}</div>;
  if (v === 0) return <div className="variacao neutra">= igual a {comparado}</div>;
  const subiu = v > 0;
  const bom = subiu === bomSubir;
  return (
    <div className={`variacao ${bom ? "boa" : "ruim"}`}>
      <i className="seta" aria-hidden="true">{subiu ? "▲" : "▼"}</i>{" "}
      {`${subiu ? "+" : "−"}${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${sufixo ?? "%"} vs ${comparado}`}{" "}
      <span className="sr">({bom ? "melhor" : "pior"})</span>
    </div>
  );
}

function Rodape({ medx, children }: { medx: InfoMedx | null; children?: ReactNode }) {
  const qc = useQueryClient();
  const [aviso, setAviso] = useState<string | null>(null);
  const atualizar = useMutation({
    mutationFn: () => api("/api/financeiro/visao/atualizar", { corpo: {} }),
    onSuccess: () => {
      setAviso("Leitura do MedX iniciada. Leva de 1 a 3 minutos; a tela se atualiza sozinha.");
      setTimeout(() => qc.invalidateQueries({ queryKey: ["fin-visao"] }), 90_000);
      setTimeout(() => qc.invalidateQueries({ queryKey: ["fin-receber"] }), 90_000);
    },
    onError: (e) => setAviso((e as Error).message),
  });
  return (
    <div className="mudo" style={{ fontSize: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <span>{medx ? `Dados do MedX lidos em ${dataHora(medx.geradoEm)} (a leitura se repete a cada 3 horas).` : "Os dados do MedX ainda não foram lidos."}</span>
      <button className="botao" onClick={() => atualizar.mutate()} disabled={atualizar.isPending}>
        Atualizar agora
      </button>
      <Ajuda id="financeiro.visao.atualizar" />
      {children}
      {aviso && <span>{aviso}</span>}
    </div>
  );
}

/** Leva para outra aba do Financeiro e rola até um bloco (id do elemento). */
export type IrPara = (secao: string, ancora?: string) => void;

export function VisaoGeral({ centro, irPara, abrirConta }: { centro: Centro; irPara: IrPara; abrirConta: (id: string, paga: boolean, centro?: string) => void }) {
  const menu = useMenu<PedidoDetalhe>();
  const menuCaixa = useMenu<string>();
  const q = useQuery({ queryKey: ["fin-visao", centro], queryFn: () => api<Visao>(`/api/financeiro/visao?centro=${centro}`), refetchInterval: 5 * 60_000 });
  const p = useQuery({ queryKey: ["fin-previsao"], queryFn: () => api<Previsao>("/api/financeiro/previsao") });
  if (q.isLoading) return <div className="cartao"><div className="vazio">Montando a visão geral…</div></div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const v = q.data!;
  const b = v.blocos;
  const comparado = `${nomeMes(b.periodo.comparadoCom)} até o dia ${b.periodo.ateDiaComparado}`;
  const periodo = { mes: b.periodo.mes, ateDia: b.periodo.ateDia };
  return (
    <>
      {menu.aberto && <MenuDetalhe pedido={menu.aberto.item} ancora={menu.aberto.ancora} centro={centro} fechar={menu.fechar} abrirConta={abrirConta} />}
      {menuCaixa.aberto && (
        <MenuCaixa ancora={menuCaixa.aberto.ancora} de={menuCaixa.aberto.item} ate={menuCaixa.aberto.item} titulo={`O que entra e sai em ${dataBr(menuCaixa.aberto.item)}`} foco="periodo" fechar={menuCaixa.fechar} abrirConta={abrirConta} />
      )}
      {!v.medx && centro !== "socia" && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          As entradas vêm do MedX e ainda não foram lidas. Clique em "Atualizar agora" no fim da tela (leva de 1 a 3 minutos). Até lá, só as contas pagas aqui no painel aparecem nas saídas.
        </div>
      )}
      {centro === "socia" && (
        <div className="aviso info" style={{ marginBottom: 12 }}>
          Visão da sócia: só as contas dela pagas aqui no painel. As entradas (pacientes) são da clínica e aparecem em "Clínica" ou "Tudo".
        </div>
      )}
      {v.medx?.avisos.length ? <div className="aviso" style={{ marginBottom: 12 }}>{v.medx.avisos.join(" ")}</div> : null}

      <div className="rotulo-secao">
        {nomeMes(b.periodo.mes)} até o dia {b.periodo.ateDia}, comparado com o mesmo período de {nomeMes(b.periodo.comparadoCom)} <Ajuda id="financeiro.visao.blocos" />
      </div>
      <div className="kpis kpis-dinheiro">
        <div className="kpi" {...clicavel((el) => menu.abrir(el, { tipo: "entradas", ...periodo }), "Ver a lista das entradas")}>
          <Valor texto={reais(b.entradas.valor)} />
          <span>{v.medx?.fonteEntradas === "faturas" ? "entradas (faturado)" : "entradas (recebido)"}</span>
          <Variacao v={b.entradas.variacao} bomSubir comparado={comparado} />
        </div>
        <div className="kpi" {...clicavel((el) => menu.abrir(el, { tipo: "saidas", ...periodo }), "Ver a lista das saídas")}>
          <Valor texto={reais(b.saidas.valor)} />
          <span>saídas (pago)</span>
          <Variacao v={b.saidas.variacao} bomSubir={false} comparado={comparado} />
        </div>
        <div className={`kpi ${(b.resultado.valor ?? 0) < 0 ? "destaque" : ""}`} {...clicavel((el) => menu.abrir(el, { tipo: "resultado", ...periodo }), "Ver entradas e saídas do resultado")}>
          <Valor texto={reais(b.resultado.valor)} />
          <span>resultado (lucro)</span>
          <Variacao v={b.resultado.variacao} bomSubir comparado={comparado} />
        </div>
        <div className="kpi" {...clicavel((el) => menu.abrir(el, { tipo: "resultado", ...periodo }), "Ver a conta da margem")}>
          <Valor texto={pct(b.margem.valor)} />
          <span>margem (lucro ÷ entradas)</span>
          <Variacao v={b.margem.variacao} bomSubir sufixo=" ponto(s)" comparado={comparado} />
        </div>
        <div className={`kpi ${p.data && p.data.em30.saldoFinal < 0 ? "destaque" : ""}`} {...clicavel(() => irPara("caixa", "previsao-semanas"), "Ver a previsão por semana na aba Caixa", false, false)}>
          <Valor texto={p.data ? reais(p.data.saldoAtual ? p.data.em30.saldoFinal : p.data.em30.entradas - p.data.em30.saidas) : "…"} />
          <span>{!p.data || p.data.saldoAtual ? "saldo previsto em 30 dias" : "resultado previsto em 30 dias"}</span>
          <div className="variacao neutra">{!p.data ? "calculando…" : p.data.saldoAtual ? `a partir do saldo de ${dataBr(p.data.saldoAtual.data)}` : "informe o saldo na aba Caixa"}</div>
        </div>
      </div>

      <div className="cartao" style={{ marginBottom: 16 }}>
        <h2>
          Entradas × saídas, mês a mês <Ajuda id="financeiro.visao.meses" />
        </h2>
        <GraficoMeses dados={v.mesAMes} ateDia={b.periodo.ateDia} abrir={(el, d) => menu.abrir(el, { tipo: "mes", mes: d.mes, parcial: d.parcial, ateDia: b.periodo.ateDia })} />
      </div>

      <div className="cartao" style={{ marginBottom: 16 }}>
        <h2>
          Caixa nos próximos 60 dias <Ajuda id="financeiro.visao.caixa" />
        </h2>
        {centro !== "clinica" && <div className="mudo" style={{ fontSize: 13, marginBottom: 6 }}>A curva é sempre da conta da clínica.</div>}
        {p.isLoading ? <div className="vazio">Calculando…</div> : p.data ? <CurvaCaixa p={p.data} abrir={(el, dia) => menuCaixa.abrir(el, dia)} /> : <div className="vazio">Previsão indisponível agora.</div>}
      </div>

      <div className="grade g-2 visao-dinheiro" style={{ marginBottom: 16 }}>
        <div className="cartao visao-para-onde">
          <h2>
            Para onde foi o dinheiro <Ajuda id="financeiro.visao.categorias" />
          </h2>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 8 }}>
            {nomeMes(b.periodo.mes)} (pago e a vencer no mês) × a média dos 3 meses anteriores. A marca escura na barra é a média.
          </div>
          <Categorias itens={v.categorias} abrir={(el, c, nome) => menu.abrir(el, { tipo: "categoria", mes: b.periodo.mes, chave: c, nome })} />
        </div>
        <div className="cartao">
          <h2>
            De onde veio o dinheiro <Ajuda id="financeiro.visao.origem" />
          </h2>
          {!v.origem ? (
            <div className="vazio">{centro === "socia" ? "A sócia não tem entradas de pacientes." : "Aparece depois da primeira leitura do MedX."}</div>
          ) : (
            <Origem o={v.origem} periodos={v.medx?.periodos} abrir={(el, grupo, nome, rotulo) => menu.abrir(el, { tipo: "origem", grupo, chave: `${grupo}|${nome}`, nome: rotulo })} />
          )}
        </div>
      </div>

      {v.saude && (
        <div className="cartao" style={{ marginBottom: 16 }}>
          <h2>
            Saúde financeira <Ajuda id="financeiro.visao.saude" />
          </h2>
          <div className="mudo" style={{ fontSize: 13, marginBottom: 10 }}>Base: a média de {v.saude.base} (os 3 últimos meses completos).</div>
          <Saude s={v.saude} abrir={(el, chave, titulo) => menu.abrir(el, { tipo: "saude", chave, titulo })} />
        </div>
      )}
      <Rodape medx={v.medx}>
        {v.centro !== "socia" && <ConferidoMedx c={v.conferenciaMedx} grupo="visao" />}
      </Rodape>
    </>
  );
}

/** Mesmo componente do valor em reais da previsão: a letra diminui para caber no bloco. */
function Valor({ texto }: { texto: string }) {
  return <b style={{ whiteSpace: "nowrap", ["--digitos" as string]: Math.max(texto.length, 9) }}>{texto}</b>;
}

// ───────────── gráficos ─────────────

/** Escala "bonita" para o eixo: 0 e mais 3 ou 4 marcas redondas. */
function marcas(min: number, max: number) {
  const alcance = Math.max(max - Math.min(min, 0), 1);
  const bruto = alcance / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((x) => x >= bruto)!;
  const ini = Math.floor(Math.min(min, 0) / passo) * passo;
  const fim = Math.ceil(Math.max(max, 0) / passo) * passo;
  const out: number[] = [];
  for (let x = ini; x <= fim + passo / 2; x += passo) out.push(Math.round(x));
  return out;
}

function Dica({ x, y, largura, children }: { x: number; y: number; largura: number; children: ReactNode }) {
  const esquerda = x > largura * 0.6;
  return (
    <div className="dica-grafico" style={{ left: `${(x / largura) * 100}%`, top: y, transform: esquerda ? "translate(calc(-100% - 12px), 0)" : "translate(12px, 0)" }}>
      {children}
    </div>
  );
}

function Legenda({ itens }: { itens: { cor: string; nome: string; linha?: boolean }[] }) {
  return (
    <div className="legenda-grafico">
      {itens.map((i) => (
        <span key={i.nome}>
          <i className={i.linha ? "linha" : ""} style={{ background: i.cor }} />
          {i.nome}
        </span>
      ))}
    </div>
  );
}

function GraficoMeses({ dados, ateDia, abrir }: { dados: Visao["mesAMes"]; ateDia: number; abrir: (el: HTMLElement, d: Visao["mesAMes"][number]) => void }) {
  const [foco, setFoco] = useState<number | null>(null);
  // A dica aparece só ao passar o mouse; clicar (ou tocar, no tablet) abre o menu com a lista do mês.
  const [dica, setDica] = useState(false);
  const [tabela, setTabela] = useState(false);
  const L = 960;
  const A = 300;
  const m = { e: 64, d: 12, t: 12, b: 34 };
  const valores = dados.flatMap((d) => [d.entradas, d.saidas, d.resultado]);
  const ticks = marcas(Math.min(...valores, 0), Math.max(...valores, 1));
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const y = (v: number) => m.t + ((hi - v) / (hi - lo || 1)) * (A - m.t - m.b);
  const passo = (L - m.e - m.d) / dados.length;
  const barra = Math.min(22, (passo - 14) / 2);
  const cx = (i: number) => m.e + passo * i + passo / 2;
  const caminho = (r: (d: Visao["mesAMes"][number]) => number) => dados.map((d, i) => `${i ? "L" : "M"}${cx(i)},${y(r(d))}`).join(" ");
  const ret = (x: number, v: number, cor: string, opac: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return null;
    const topo = Math.min(y0, y1);
    const raio = Math.min(4, h);
    // Cantos arredondados só na ponta do dado (longe da linha do zero).
    const d = v >= 0
      ? `M${x},${y0} V${topo + raio} Q${x},${topo} ${x + raio},${topo} H${x + barra - raio} Q${x + barra},${topo} ${x + barra},${topo + raio} V${y0} Z`
      : `M${x},${y0} V${y1 - raio} Q${x},${y1} ${x + raio},${y1} H${x + barra - raio} Q${x + barra},${y1} ${x + barra},${y1 - raio} V${y0} Z`;
    return <path d={d} fill={cor} opacity={opac} />;
  };
  if (!dados.some((d) => d.entradas || d.saidas)) return <div className="vazio">Ainda não há entradas nem saídas registradas nos últimos 12 meses.</div>;
  return (
    <>
      <Legenda itens={[{ cor: COR.entradas, nome: "Entradas" }, { cor: COR.saidas, nome: "Saídas" }, { cor: COR.resultado, nome: "Resultado (entradas − saídas)", linha: true }]} />
      <div className="grafico" onMouseLeave={() => setFoco(null)}>
        <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Entradas, saídas e resultado de cada mês nos últimos 12 meses">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.e} x2={L - m.d} y1={y(t)} y2={y(t)} className={t === 0 ? "eixo-zero" : "grade-linha"} />
              <text x={m.e - 8} y={y(t) + 4} textAnchor="end" className="rotulo-eixo">
                {reaisCurto(t)}
              </text>
            </g>
          ))}
          {dados.map((d, i) => (
            <g key={d.mes}>
              {foco === i && <rect x={m.e + passo * i + 2} y={m.t} width={passo - 4} height={A - m.t - m.b} className="faixa-foco" rx={6} />}
              {ret(cx(i) - barra - 1, d.entradas, COR.entradas, d.parcial ? 0.55 : 1)}
              {ret(cx(i) + 1, d.saidas, COR.saidas, d.parcial ? 0.55 : 1)}
              <text x={cx(i)} y={A - 12} textAnchor="middle" className="rotulo-eixo">
                {d.rotulo}
                {d.parcial ? "*" : ""}
              </text>
            </g>
          ))}
          <path d={caminho((d) => d.resultado)} fill="none" stroke={COR.resultado} strokeWidth={2} />
          {dados.map((d, i) => (
            <circle key={d.mes} cx={cx(i)} cy={y(d.resultado)} r={foco === i ? 5.5 : 4} fill={COR.resultado} stroke="#fffdf9" strokeWidth={2} />
          ))}
        </svg>
        <div className="grafico-alvos">
          {dados.map((d, i) => (
            <button
              key={d.mes}
              type="button"
              className="grafico-alvo"
              data-clicavel=""
              aria-haspopup="dialog"
              aria-label={`Ver as entradas e saídas de ${nomeMes(d.mes)} de ${d.mes.slice(0, 4)}`}
              style={{ left: `${((m.e + passo * i) / L) * 100}%`, width: `${(passo / L) * 100}%` }}
              onMouseEnter={() => {
                setFoco(i);
                setDica(true);
              }}
              onClick={(e) => {
                setFoco(i);
                setDica(false);
                abrir(e.currentTarget, d);
              }}
            />
          ))}
        </div>
        {foco != null && dica && (
          <Dica x={cx(foco)} y={20} largura={L}>
            <b>
              {nomeMes(dados[foco]!.mes)} {dados[foco]!.mes.slice(0, 4)}
              {dados[foco]!.parcial ? ` (até o dia ${ateDia})` : ""}
            </b>
            <div><i style={{ background: COR.entradas }} />Entradas <b>{reais(dados[foco]!.entradas)}</b></div>
            <div><i style={{ background: COR.saidas }} />Saídas <b>{reais(dados[foco]!.saidas)}</b></div>
            <div><i className="linha" style={{ background: COR.resultado }} />Resultado <b>{reais(dados[foco]!.resultado)}</b></div>
          </Dica>
        )}
      </div>
      <div className="mudo" style={{ fontSize: 12, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span>* mês atual, até o dia {ateDia} (barras mais claras). Passe o mouse num mês para ver os valores; clique (ou toque) para abrir a lista do mês.</span>
        <button className="link-botao" onClick={() => setTabela(!tabela)}>{tabela ? "Esconder tabela" : "Ver em tabela"}</button>
      </div>
      {tabela && (
        <div className="rolagem" style={{ marginTop: 8 }}>
          <table className="tabela">
            <thead>
              <tr><th>Mês</th><th className="num">Entradas</th><th className="num">Saídas</th><th className="num">Resultado</th><th className="num">Margem</th></tr>
            </thead>
            <tbody>
              {dados.map((d) => (
                <tr key={d.mes} {...clicavel((el) => abrir(el, d), `Ver as entradas e saídas de ${nomeMes(d.mes)}`)}>
                  <td>{d.rotulo}{d.parcial ? ` (até o dia ${ateDia})` : ""}</td>
                  <td className="num">{reais(d.entradas)}</td>
                  <td className="num">{reais(d.saidas)}</td>
                  <td className={`num ${d.resultado < 0 ? "texto-vermelho" : ""}`}>{reais(d.resultado)}</td>
                  <td className="num">{d.entradas ? pct((d.resultado / d.entradas) * 100) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function CurvaCaixa({ p, abrir }: { p: Previsao; abrir: (el: HTMLElement, dia: string) => void }) {
  const [foco, setFoco] = useState<number | null>(null);
  const [dica, setDica] = useState(false);
  const L = 960;
  const A = 240;
  const m = { e: 64, d: 12, t: 14, b: 30 };
  const s = p.serie;
  if (!s.length) return <div className="vazio">Sem dados.</div>;
  const ticks = marcas(Math.min(...s.map((d) => d.saldo), 0), Math.max(...s.map((d) => d.saldo), 1));
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const y = (v: number) => m.t + ((hi - v) / (hi - lo || 1)) * (A - m.t - m.b);
  const x = (i: number) => m.e + (i / Math.max(s.length - 1, 1)) * (L - m.e - m.d);
  const linha = s.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.saldo)}`).join(" ");
  const area = `${linha} L${x(s.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const menor = s.findIndex((d) => d.dia === p.menorSaldo.dia);
  const negativo = lo < 0;
  const marcasX = s.map((d, i) => ({ d, i })).filter(({ i }) => i % 7 === 0);
  return (
    <>
      <div className="mudo" style={{ fontSize: 13, marginBottom: 4 }}>
        {p.saldoAtual ? `Saldo dia a dia, a partir de ${reais(p.saldoAtual.valor)} informado em ${dataBr(p.saldoAtual.data)}.` : "Sem o saldo em conta, a linha parte de zero e mostra só o acumulado de entradas menos saídas."}{" "}
        Menor ponto: <b className={p.menorSaldo.saldo < 0 ? "texto-vermelho" : ""}>{reais(p.menorSaldo.saldo)}</b> em {dataBr(p.menorSaldo.dia)}.
      </div>
      <div className="grafico" onMouseLeave={() => setFoco(null)}>
        <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Saldo previsto do caixa dia a dia nos próximos 60 dias">
          {negativo && <rect x={m.e} y={y(0)} width={L - m.e - m.d} height={y(lo) - y(0)} className="zona-negativa" />}
          {negativo && (
            <text x={L - m.d - 6} y={y(0) + 16} textAnchor="end" className="rotulo-negativo">
              ⚠ abaixo de zero: falta dinheiro
            </text>
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.e} x2={L - m.d} y1={y(t)} y2={y(t)} className={t === 0 ? "eixo-zero" : "grade-linha"} />
              <text x={m.e - 8} y={y(t) + 4} textAnchor="end" className="rotulo-eixo">
                {reaisCurto(t)}
              </text>
            </g>
          ))}
          {marcasX.map(({ d, i }) => (
            <text key={d.dia} x={x(i)} y={A - 10} textAnchor="middle" className="rotulo-eixo">
              {dataBr(d.dia).slice(0, 5)}
            </text>
          ))}
          <path d={area} fill={COR.entradas} opacity={0.12} />
          <path d={linha} fill="none" stroke={COR.entradas} strokeWidth={2} />
          {menor >= 0 && (
            <g>
              <circle cx={x(menor)} cy={y(s[menor]!.saldo)} r={5} fill={COR.entradas} stroke="#fffdf9" strokeWidth={2} />
              <text x={x(menor)} y={y(s[menor]!.saldo) - 10} textAnchor={menor > s.length * 0.7 ? "end" : "middle"} className="rotulo-dado">
                menor: {reaisCurto(s[menor]!.saldo)}
              </text>
            </g>
          )}
          {foco != null && (
            <g>
              <line x1={x(foco)} x2={x(foco)} y1={m.t} y2={A - m.b} className="mira" />
              <circle cx={x(foco)} cy={y(s[foco]!.saldo)} r={5} fill={COR.entradas} stroke="#fffdf9" strokeWidth={2} />
            </g>
          )}
        </svg>
        <div className="grafico-alvos">
          {s.map((d, i) => {
            const passo = (L - m.e - m.d) / Math.max(s.length - 1, 1);
            return (
              <button
                key={d.dia}
                type="button"
                className="grafico-alvo"
                data-clicavel=""
                aria-haspopup="dialog"
                aria-label={`Ver o que entra e sai em ${dataBr(d.dia)}`}
                style={{ left: `${((x(i) - passo / 2) / L) * 100}%`, width: `${(passo / L) * 100}%` }}
                onMouseEnter={() => {
                  setFoco(i);
                  setDica(true);
                }}
                onClick={(e) => {
                  setFoco(i);
                  setDica(false);
                  abrir(e.currentTarget, d.dia);
                }}
              />
            );
          })}
        </div>
        {foco != null && dica && (
          <Dica x={x(foco)} y={20} largura={L}>
            <b>{dataBr(s[foco]!.dia)}</b>
            <div>Entradas <b>{reais(s[foco]!.entradas)}</b></div>
            <div>Saídas <b>{reais(s[foco]!.saidas)}</b></div>
            <div>Saldo <b className={s[foco]!.saldo < 0 ? "texto-vermelho" : ""}>{reais(s[foco]!.saldo)}</b></div>
          </Dica>
        )}
      </div>
      <div className="mudo" style={{ fontSize: 12 }}>Clique (ou toque) num dia para ver o que entra e o que sai nele. A tabela por semana e o saldo em conta ficam na aba Caixa.</div>
    </>
  );
}

function Categorias({ itens, abrir }: { itens: Visao["categorias"]; abrir: (el: HTMLElement, categoria: string, nome: string) => void }) {
  if (!itens.length) return <div className="vazio">Nenhuma despesa nos últimos meses.</div>;
  const max = Math.max(...itens.flatMap((i) => [i.atual, i.media]), 1);
  return (
    <div className="barras-h">
      {itens.map((i) => (
        <div key={i.categoria} className="barra-h" title={`${i.nome}: ${reais(i.atual)} este mês · média ${reais(i.media)}`} {...clicavel((el) => abrir(el, i.categoria, i.nome), `Ver as contas de ${i.nome}`)}>
          <div className="barra-h-topo">
            <span>{i.nome}</span>
            <b>{reais(i.atual)}</b>
          </div>
          <div className="barra-h-trilho">
            <div className="barra-h-valor" style={{ width: `${(i.atual / max) * 100}%`, background: COR.entradas }} />
            {i.media > 0 && <div className="barra-h-media" style={{ left: `${(i.media / max) * 100}%` }} />}
          </div>
          <div className="barra-h-pe">
            <span>média {reais(i.media)}</span>
            {i.variacao == null ? (
              <span className="variacao neutra">novo este mês</span>
            ) : (
              <span className={`variacao ${i.estourou ? "ruim" : i.variacao < 0 ? "boa" : "neutra"}`}>
                <i className="seta" aria-hidden="true">{i.variacao > 0 ? "▲" : i.variacao < 0 ? "▼" : "="}</i> {i.variacao > 0 ? "+" : ""}
                {i.variacao.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% {i.estourou ? "· acima do normal" : ""}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ListaBarras({
  itens,
  max = 8,
  extra,
  abrir,
}: {
  itens: { nome: string; total: number }[];
  max?: number;
  extra?: (i: { nome: string; total: number }) => string;
  /** Clicar na barra abre o menu com a lista; a barra "Outros" passa "*outros*" no nome. */
  abrir?: (el: HTMLElement, nome: string, rotulo: string) => void;
}) {
  if (!itens.length) return <div className="mudo" style={{ fontSize: 13 }}>Sem dados no período.</div>;
  const mostrar = itens.slice(0, max);
  const resto = itens.slice(max).reduce((s, i) => s + i.total, 0);
  const lista: { nome: string; total: number; outros?: boolean }[] = resto > 0 ? [...mostrar, { nome: `Outros (${itens.length - max})`, total: resto, outros: true }] : mostrar;
  const topo = Math.max(...lista.map((i) => i.total), 1);
  const soma = itens.reduce((s, i) => s + i.total, 0);
  return (
    <div className="barras-h compacta">
      {lista.map((i) => (
        <div key={i.nome} className="barra-h" {...(abrir ? clicavel((el) => abrir(el, i.outros ? "*outros*" : i.nome, i.nome), `Ver as entradas de ${i.nome}`) : {})}>
          <div className="barra-h-topo">
            <span>{i.nome}</span>
            <b>
              {reais(i.total)} <span className="mudo" style={{ fontWeight: 400 }}>· {pct((i.total / (soma || 1)) * 100, 0)}{extra && extra(i) ? ` · ${extra(i)}` : ""}</span>
            </b>
          </div>
          <div className="barra-h-trilho">
            <div className="barra-h-valor" style={{ width: `${(i.total / topo) * 100}%`, background: COR.entradas }} />
          </div>
        </div>
      ))}
    </div>
  );
}

type GrupoOrigem = "tipo" | "conta" | "profissional" | "procedimento";
function Origem({ o, periodos, abrir }: { o: NonNullable<Visao["origem"]>; periodos?: InfoMedx["periodos"]; abrir: (el: HTMLElement, grupo: GrupoOrigem, nome: string, rotulo: string) => void }) {
  const [aba, setAba] = useState<"tipo" | "conta" | "profissional" | "procedimento">("tipo");
  const abas = [
    ["tipo", "Tipo de receita"],
    ["conta", "Por onde entrou"],
    ["profissional", "Profissional"],
    ["procedimento", "Procedimento"],
  ] as const;
  return (
    <>
      <div className="chips" style={{ marginBottom: 8 }}>
        {abas.map(([k, r]) => (
          <button key={k} className={`chip ${aba === k ? "ativo" : ""}`} onClick={() => setAba(k)}>
            {r}
          </button>
        ))}
      </div>
      {aba === "tipo" && (
        <>
          <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>Recebido nos 3 últimos meses e no mês atual, pelo tipo lançado no MedX.</div>
          <ListaBarras itens={o.porTipo} abrir={(el, n, r) => abrir(el, "tipo", n, r)} />
        </>
      )}
      {aba === "conta" && (
        <>
          <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>Em que conta o dinheiro entrou (Mercado Pago, banco, caixa…), nos 3 últimos meses e no mês atual. A API do MedX não informa a forma de pagamento (Pix, cartão, dinheiro); a conta de entrada é o mais próximo disso.</div>
          <ListaBarras itens={o.porConta} abrir={(el, n, r) => abrir(el, "conta", n, r)} />
        </>
      )}
      {aba === "profissional" &&
        (o.porProfissional ? (
          <>
            <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>Valor das {periodos?.profissionais ?? "faturas recentes"}, por profissional.</div>
            <ListaBarras itens={o.porProfissional} extra={(i) => { const f = (i as unknown as { faturas?: number }).faturas; return f == null ? "" : `${f} fatura(s)`; }} abrir={(el, n, r) => abrir(el, "profissional", n, r)} />
          </>
        ) : (
          <div className="mudo">As faturas do MedX não foram lidas.</div>
        ))}
      {aba === "procedimento" &&
        (o.porProcedimento ? (
          <>
            <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>Os que mais faturaram nos {periodos?.procedimentos ?? "itens das faturas recentes"}.</div>
            <ListaBarras itens={o.porProcedimento} max={10} extra={(i) => `${(i as unknown as { quantidade: number }).quantidade} vendido(s)`} abrir={(el, n, r) => abrir(el, "procedimento", n, r)} />
          </>
        ) : (
          <div className="mudo">As faturas do MedX não foram lidas.</div>
        ))}
    </>
  );
}

function Indicador({ valor, titulo, explica, alerta, verNumeros }: { valor: string; titulo: string; explica: string; alerta?: string | null; verNumeros?: (el: HTMLElement) => void }) {
  return (
    <div className="indicador">
      <b>{valor}</b>
      <span>{titulo}</span>
      {alerta && <div className="variacao ruim"><i className="seta" aria-hidden="true">⚠</i> {alerta}</div>}
      <details>
        <summary>como foi calculado</summary>
        <p>{explica}</p>
      </details>
      {verNumeros && (
        <button type="button" className="link-botao" aria-haspopup="dialog" onClick={(e) => verNumeros(e.currentTarget)}>
          ver os números
        </button>
      )}
    </div>
  );
}

type ChaveSaude = "fixos" | "variaveis" | "insumos" | "ticket" | "pacientes" | "todas";
function Saude({ s, abrir }: { s: NonNullable<Visao["saude"]>; abrir: (el: HTMLElement, chave: ChaveSaude, titulo: string) => void }) {
  const folga = s.pontoEquilibrio != null ? s.receitaMedia - s.pontoEquilibrio : null;
  return (
    <div className="indicadores">
      <Indicador
        valor={reais(s.pontoEquilibrio)}
        titulo="ponto de equilíbrio por mês"
        alerta={folga != null && folga < 0 ? `a receita média está ${reais(-folga)} abaixo` : null}
        verNumeros={(el) => abrir(el, "todas", "Despesas dos 3 meses: fixas e variáveis")}
        explica={`Quanto a clínica precisa receber por mês para pagar todas as despesas sem lucro nem prejuízo. Conta: custo fixo médio (${reais(s.custoFixoMedio)}) ÷ (1 − custo variável ÷ receita). Custo variável = insumos, impostos e tarifas (${reais(s.custoVariavelMedio)} por mês); o resto é custo fixo. Receita média: ${reais(s.receitaMedia)}.`}
      />
      <Indicador
        valor={pct(s.custoFixoPct)}
        titulo="custo fixo ÷ receita"
        alerta={s.custoFixoPct != null && s.custoFixoPct > 70 ? "custo fixo alto para a receita" : null}
        verNumeros={(el) => abrir(el, "fixos", "Custo fixo dos 3 meses")}
        explica={`Quanto da receita vai só para os custos fixos (aluguel, pessoal, contador, sistemas…). Custo fixo médio ${reais(s.custoFixoMedio)} ÷ receita média ${reais(s.receitaMedia)}. As contas fixas cadastradas no painel somam ${reais(s.contasFixasCadastradas)} por mês.`}
      />
      <Indicador
        valor={pct(s.insumosPct)}
        titulo="insumos ÷ receita"
        verNumeros={(el) => abrir(el, "insumos", "Insumos dos 3 meses")}
        explica="Quanto da receita foi gasto com insumos, medicamentos e materiais (categoria Insumos) nos 3 meses da base. Se subir de um mês para o outro sem a receita subir junto, vale olhar compras e perdas no estoque."
      />
      <Indicador
        valor={reais(s.ticketMedio)}
        titulo="ticket médio por paciente"
        verNumeros={(el) => abrir(el, "ticket", "Ticket médio: receita por paciente")}
        explica="Receita dos 3 meses ÷ número de pacientes que pagaram em cada mês (somados). É quanto, em média, cada paciente deixou na clínica por mês."
      />
      <Indicador
        valor={String(s.pacientesMes)}
        titulo="pacientes que pagaram neste mês"
        verNumeros={(el) => abrir(el, "pacientes", "Pacientes que pagaram neste mês")}
        explica={`Pacientes diferentes com pelo menos um pagamento registrado no MedX neste mês, até hoje. No mês passado inteiro foram ${s.pacientesMesAnterior}.`}
      />
    </div>
  );
}

// ───────────── aba A receber ─────────────

interface DadosReceber {
  medx: InfoMedx | null;
  aReceber: {
    totalVencido: number;
    aVencer30: number;
    faixas: { faixa: string; valor: number; pacientes: number }[];
    devedores: { id: number | null; chave?: string; nome: string; valor: number; parcelas: number; maisAntigo: string; dias: number }[];
    totalDevedores?: number;
  } | null;
  ranking: { id: number; nome: string; total: number; pagamentos: number; ultimo: string }[];
  conferenciaMedx?: ConferenciaMedx | null;
}

const FAIXAS_ATRASO = [
  ["todas", "Atraso", 0, Infinity],
  ["30", "1–30 dias", 0, 30],
  ["60", "31–60 dias", 31, 60],
  ["90", "61–90 dias", 61, 90],
  ["mais", "90+ dias", 91, Infinity],
] as const;
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function AReceber() {
  const q = useQuery({ queryKey: ["fin-receber"], queryFn: () => api<DadosReceber>("/api/financeiro/a-receber"), refetchInterval: 5 * 60_000 });
  const [busca, setBusca] = useState("");
  const [faixa, setFaixa] = useState<(typeof FAIXAS_ATRASO)[number][0]>("todas");
  const [ordem, setOrdem] = useState<"valor" | "atraso" | "nome">("valor");
  const [parcelas, setParcelas] = useState<"todas" | "1" | "2" | "3+">("todas");
  const [venc, setVenc] = useState<"todos" | "este" | "passado" | "2a3" | "mais3">("todos");
  const menu = useMenu<PedidoDetalhe>();
  const irParaQuemDeve = () => document.getElementById("quem-deve")?.scrollIntoView({ behavior: "smooth", block: "start" });
  if (q.isLoading) return <div className="cartao"><div className="vazio">Carregando…</div></div>;
  if (q.error) return <div className="aviso erro">{(q.error as Error).message}</div>;
  const d = q.data!;
  const r = d.aReceber;
  const maxFaixa = Math.max(...(r?.faixas.map((f) => f.valor) ?? [1]), 1);
  const faturado = d.medx?.fonteEntradas === "faturas";
  const [, , de, ate] = FAIXAS_ATRASO.find((f) => f[0] === faixa)!;
  const termo = semAcento(busca.trim());
  const filtrando = !!(termo || faixa !== "todas" || parcelas !== "todas" || venc !== "todos");
  const limpar = () => {
    setBusca("");
    setFaixa("todas");
    setParcelas("todas");
    setVenc("todos");
  };
  // Vencimento pelo mês da parcela mais antiga: este mês, mês passado, há 2 a 3 meses, há mais de 3 meses.
  const hoje = new Date();
  const inicioMes = (atras: number) => {
    const m = new Date(hoje.getFullYear(), hoje.getMonth() - atras, 1);
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-01`;
  };
  const [ini0, ini1, ini3] = [inicioMes(0), inicioMes(1), inicioMes(3)];
  const noVencimento = (d: string) =>
    venc === "todos" || (venc === "este" ? d >= ini0 : venc === "passado" ? d >= ini1 && d < ini0 : venc === "2a3" ? d >= ini3 && d < ini1 : d < ini3);
  const devedores = (r?.devedores ?? [])
    .filter(
      (x) =>
        x.dias >= de &&
        x.dias <= ate &&
        (!termo || semAcento(x.nome).includes(termo)) &&
        (parcelas === "todas" || (parcelas === "3+" ? x.parcelas >= 3 : x.parcelas === Number(parcelas))) &&
        noVencimento(x.maisAntigo),
    )
    .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR") : ordem === "atraso" ? b.dias - a.dias : b.valor - a.valor));
  // "Pacientes com mais faturas": sozinho embaixo quando não há o resumo do a receber; com ele, na coluna da esquerda,
  // logo abaixo de "Há quanto tempo está vencido", e "Quem deve" acompanha a altura dessa coluna (só na tela larga).
  const ranking = (sozinho: boolean) => (
    <div className={`cartao ${sozinho ? "" : "receber-ranking"}`} style={sozinho ? { marginBottom: 16 } : undefined}>
      <h2>
        {faturado ? "Pacientes com mais faturas nos últimos 12 meses" : "Pacientes que mais pagaram nos últimos 12 meses"} <Ajuda id="financeiro.receber.ranking" />
        {d.ranking.length > 0 && <span style={{ marginLeft: "auto" }} />}
        {d.ranking.length > 0 && (
          <BotaoExcel
            titulo={faturado ? "Pacientes com mais faturas nos últimos 12 meses" : "Pacientes que mais pagaram nos últimos 12 meses"}
            ajuda="financeiro.receber.ranking.excel"
            montar={() => ({
              colunas: [{ t: "Posição", num: true }, { t: "Paciente" }, { t: faturado ? "Total faturado" : "Total pago", num: true }, { t: faturado ? "Faturas" : "Pagamentos", num: true }, { t: faturado ? "Última fatura" : "Último pagamento" }],
              linhas: d.ranking.map((x, i) => [i + 1, x.nome, reais(x.total), x.pagamentos, dataBr(x.ultimo)]),
              totais: [["Total", null, reais(d.ranking.reduce((s, x) => s + x.total, 0)), d.ranking.reduce((s, x) => s + x.pagamentos, 0)]],
            })}
          />
        )}
      </h2>
      {d.ranking.length === 0 ? (
        <div className="vazio">Aparece depois da primeira leitura do MedX.</div>
      ) : (
        <div className="rolagem rolagem-fixa receber-ranking-lista" style={{ maxHeight: 520 }}>
          <table className="tabela">
            <thead>
              <tr><th className="num">#</th><th>Paciente</th><th className="num">{faturado ? "Total faturado" : "Total pago"}</th><th className="num">{faturado ? "Faturas" : "Pagamentos"}</th><th>{faturado ? "Última fatura" : "Último pagamento"}</th></tr>
            </thead>
            <tbody>
              {d.ranking.map((x, i) => (
                <tr key={x.id}>
                  <td className="num">{i + 1}</td>
                  <td>{x.nome}</td>
                  <td className="num">{reais(x.total)}</td>
                  <td className="num">{x.pagamentos}</td>
                  <td>{dataBr(x.ultimo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
  return (
    <>
      {menu.aberto && <MenuDetalhe pedido={menu.aberto.item} ancora={menu.aberto.ancora} centro="clinica" fechar={menu.fechar} />}
      {!d.medx && <div className="aviso info" style={{ marginBottom: 12 }}>Os dados vêm do MedX e ainda não foram lidos. Clique em "Atualizar agora" no fim da tela.</div>}
      {d.medx?.avisos.length ? <div className="aviso" style={{ marginBottom: 12 }}>{d.medx.avisos.join(" ")}</div> : null}
      {r && (
        <>
          <div className="kpis kpis-dinheiro">
            <div className={`kpi ${r.totalVencido ? "destaque" : ""}`} {...clicavel((el) => menu.abrir(el, { tipo: "parcelas", chave: "vencidas" }), "Ver as parcelas vencidas")}>
              <Valor texto={reais(r.totalVencido)} />
              <span>vencido e não recebido <Ajuda id="financeiro.receber.vencido" /></span>
            </div>
            <div className="kpi" {...clicavel((el) => menu.abrir(el, { tipo: "parcelas", chave: "avencer" }), "Ver as parcelas dos próximos 30 dias")}>
              <Valor texto={reais(r.aVencer30)} />
              <span>a receber nos próximos 30 dias</span>
            </div>
            <div
              className="kpi"
              {...clicavel(() => {
                limpar();
                irParaQuemDeve();
              }, "Ir para a lista de quem deve", false, false)}
            >
              <Valor texto={String(r.totalDevedores ?? r.devedores.length)} />
              <span>pacientes com parcela vencida</span>
            </div>
          </div>
          <div className="grade g-2 receber-grade" style={{ marginBottom: 16 }}>
            <div className="cartao receber-faixas">
              <h2>
                Há quanto tempo está vencido <Ajuda id="financeiro.receber.faixas" />
              </h2>
              <div className="barras-h">
                {r.faixas.map((f, i) => (
                  <div
                    className={`barra-h ${faixa === FAIXAS_ATRASO[i + 1]?.[0] ? "ativa" : ""}`}
                    key={f.faixa}
                    {...clicavel(
                      // Abre o menu com as parcelas da faixa (pela idade de cada parcela): o total é o valor da barra.
                      (el) => menu.abrir(el, { tipo: "parcelas", chave: `faixa${i + 1}` as "faixa1", faixa: f.faixa }),
                      `Ver as parcelas vencidas há ${f.faixa}`,
                    )}
                  >
                    <div className="barra-h-topo">
                      <span>{f.faixa}</span>
                      <b>
                        {reais(f.valor)} <span className="mudo" style={{ fontWeight: 400 }}>· {f.pacientes} paciente(s)</span>
                      </b>
                    </div>
                    <div className="barra-h-trilho">
                      <div className="barra-h-valor" style={{ width: `${(f.valor / maxFaixa) * 100}%`, background: COR.saidas }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mudo" style={{ fontSize: 12, marginTop: 8 }}>Quanto mais antigo, mais difícil de receber: comece a cobrança pelas faixas de baixo.</div>
            </div>
            <div className="cartao cq-filtros receber-quem-deve" id="quem-deve">
              <h2>
                Quem deve <Ajuda id="financeiro.receber.devedores" />
                {r.devedores.length > 0 && <span style={{ marginLeft: "auto" }} />}
                {r.devedores.length > 0 && (
                  <BotaoExcel
                    titulo="Quem deve"
                    sub={filtrando ? "Com os filtros da tela" : undefined}
                    ajuda="financeiro.receber.excel"
                    montar={() => ({
                      colunas: [{ t: "Paciente" }, { t: "Valor", num: true }, { t: "Parcelas", num: true }, { t: "Vencido desde" }, { t: "Dias de atraso", num: true }],
                      linhas: devedores.map((x) => [x.nome, x.valor, x.parcelas, dataBr(x.maisAntigo), x.dias]),
                      totais: [["Total", reais(devedores.reduce((s, x) => s + x.valor, 0))]],
                    })}
                  />
                )}
              </h2>
              {r.devedores.length === 0 ? (
                <div className="vazio">Nenhuma parcela vencida. 🎉</div>
              ) : (
                <>
                  <div className="filtros-linha">
                    <input type="search" aria-label="Buscar paciente" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
                    <select aria-label="Atraso" value={faixa} onChange={(e) => setFaixa(e.target.value as typeof faixa)}>
                      {FAIXAS_ATRASO.map(([k, rot]) => (
                        <option key={k} value={k}>
                          {rot}
                        </option>
                      ))}
                    </select>
                    <select aria-label="Parcelas" value={parcelas} onChange={(e) => setParcelas(e.target.value as typeof parcelas)}>
                      <option value="todas">Parcelas</option>
                      <option value="1">1 parcela</option>
                      <option value="2">2 parcelas</option>
                      <option value="3+">3 ou mais</option>
                    </select>
                    <select aria-label="Vencimento" value={venc} onChange={(e) => setVenc(e.target.value as typeof venc)}>
                      <option value="todos">Vencimento</option>
                      <option value="este">Este mês</option>
                      <option value="passado">Mês passado</option>
                      <option value="2a3">2 a 3 meses</option>
                      <option value="mais3">3+ meses</option>
                    </select>
                    <select aria-label="Ordenar por" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}>
                      <option value="valor">Por valor</option>
                      <option value="atraso">Por atraso</option>
                      <option value="nome">Por nome</option>
                    </select>
                  </div>
                  <div className="mudo" style={{ fontSize: 12, marginBottom: 6 }}>
                    {devedores.length} de {r.totalDevedores ?? r.devedores.length} paciente(s)
                    {filtrando && (
                      <>
                        {" · "}
                        <button type="button" className="link-botao" onClick={limpar}>
                          Limpar filtros
                        </button>
                      </>
                    )}{" "}
                    <Ajuda id="financeiro.receber.filtros" />
                  </div>
                  {devedores.length === 0 ? (
                    <div className="vazio">Ninguém encontrado com esse filtro.</div>
                  ) : (
                    <div className="rolagem receber-quem-deve-lista" style={{ maxHeight: 360 }}>
                      <table className="tabela">
                        <thead>
                          <tr><th>Paciente</th><th className="num">Valor</th><th className="num">Parcelas</th><th>Vencido desde</th></tr>
                        </thead>
                        <tbody>
                          {devedores.map((x) => (
                            <tr
                              key={`${x.id}-${x.nome}`}
                              className="clicavel"
                              {...clicavel((el) => menu.abrir(el, { tipo: "paciente", chave: x.chave ?? (x.id != null ? `p${x.id}` : x.nome), nome: x.nome }), `Ver as parcelas de ${x.nome}`)}
                            >
                              <td>{x.nome}</td>
                              <td className="num">{reais(x.valor)}</td>
                              <td className="num">{x.parcelas}</td>
                              <td className={x.dias > 60 ? "texto-vermelho" : ""}>{dataBr(x.maisAntigo)} · há {x.dias} dias</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
            {ranking(false)}
          </div>
        </>
      )}
      {!r && ranking(true)}
      <Rodape medx={d.medx}>
        <ConferidoMedx c={d.conferenciaMedx} grupo="aReceber" />
      </Rodape>
    </>
  );
}
