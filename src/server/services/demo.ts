/**
 * Dados de demonstração para apresentar e treinar (sem MedX, WhatsApp nem Mercado Pago).
 * Tudo é fictício e marcado: pacientes com origem "demo" e ID na faixa de lib/demo.ts (longe dos IDs
 * do MedX), telefones 21 90000-xxxx e profissional/itens/fornecedores/contas com "(demo)".
 * Nada é enviado a ninguém. A limpeza só apaga o que tem a marca — nunca por faixa de ID sozinha.
 * Carregar e remover: tela Integrações (admin) ou npm run demo -- carregar | limpar.
 */
import { eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import {
  agendamentos,
  cobrancas,
  contasFixas,
  contasPagar,
  conversas,
  estoqueItens,
  estoqueLotes,
  estoqueSaldos,
  fornecedores,
  listaEspera,
  mensagens,
  mpMovimentos,
  objecoes,
  pacientes,
  pedidoItens,
  pedidosCompra,
  posvenda,
  protocolos,
  rascunhos,
  reabordagens,
  reativacaoContatos,
  retornos,
  tratamentos,
} from "../db/schema.js";
import { diaNaClinica } from "../lib/datas.js";
import { DEMO_ID0, DEMO_NOMES, DEMO_TEL0, DEMO_TEL_PREFIXO } from "../lib/demo.js";
import { montarLote } from "../services/lembretes.js";
import { rotinaVagas } from "../services/vagas.js";


const ID0 = DEMO_ID0;
const TEL0 = DEMO_TEL0;
const DIA = 86400_000;
let agora = Date.now();
const em = (dias: number, hora = 9, min = 0) => {
  const d = new Date(`${diaNaClinica(new Date(agora + dias * DIA))}T00:00:00-03:00`);
  return new Date(d.getTime() + (hora * 60 + min) * 60_000);
};

const NOMES = DEMO_NOMES;

/**
 * Apaga só a demonstração: pacientes com origem "demo" e nome da lista, os agendamentos do
 * profissional "(demo)", e itens/protocolos/fornecedores/contas com "(demo)" no nome. Vale também
 * para a demonstração carregada na versão antiga (IDs 9.900.000+, que colidiam com pacientes reais).
 */
export async function limparDemo(db: Db) {
  const nomes = sql.join(NOMES.map((n) => sql`${n}`), sql`, `);
  const pacs = sql`(select medx_id from pacientes where origem = 'demo' and nome in (${nomes}))`;
  const pacIds = sql`(select id from pacientes where origem = 'demo' and nome in (${nomes}))`;
  const ags = sql`(select medx_id from agendamentos where profissional like '%(demo)%')`;
  const convs = sql`(select id from conversas where paciente_id in ${pacIds} or telefone like ${DEMO_TEL_PREFIXO + "%"})`;
  await db.execute(sql`delete from mensagens where conversa_id in ${convs}`);
  await db.execute(sql`delete from rascunhos where conversa_id in ${convs}`);
  await db.execute(sql`delete from consentimentos where telefone in (select telefone from conversas where id in ${convs})`);
  for (const t of ["lembretes", "retornos", "reativacao_contatos", "posvenda", "baixas_dose", "lista_espera", "cobrancas"])
    await db.execute(sql`delete from ${sql.identifier(t)} where paciente_medx_id in ${pacs}`);
  await db.execute(sql`delete from tratamentos where procedimento like '%(demo)%' or paciente_medx_id in ${pacs}`);
  await db.execute(sql`delete from vagas where agendamento_medx_id in ${ags}`);
  await db.execute(sql`delete from agendamentos where profissional like '%(demo)%'`);
  await db.execute(sql`delete from conversas where id in ${convs}`);
  await db.execute(sql`delete from pacientes where id in ${pacIds}`);
  // Pedidos da demonstração e os de fornecedores "(demo)" (itens saem em cascata; ocorrências saem com o fornecedor).
  await db.execute(sql`delete from pedido_itens where pedido_id in (select id from pedidos_compra where observacao = '(demo)' or fornecedor_id in (select id from fornecedores where nome like '(demo)%'))`);
  await db.execute(sql`delete from pedidos_compra where observacao = '(demo)' or fornecedor_id in (select id from fornecedores where nome like '(demo)%')`);
  await db.execute(sql`delete from fornecedor_ocorrencias where fornecedor_id in (select id from fornecedores where nome like '(demo)%')`);
  const itens = sql`(select item_id from estoque_itens where nome like '%(demo)%')`;
  await db.execute(sql`delete from estoque_lotes where item_id in ${itens}`);
  await db.execute(sql`delete from estoque_saldos where item_id in ${itens}`);
  await db.execute(sql`delete from estoque_itens where nome like '%(demo)%'`);
  const procs = sql`(select procedimento_id from protocolos where nome like '%(demo)%')`;
  await db.execute(sql`delete from protocolo_insumos where procedimento_id in ${procs}`);
  await db.execute(sql`delete from protocolos where nome like '%(demo)%'`);
  await db.execute(sql`delete from mp_movimentos where chave like 'demo-%'`);
  await db.execute(sql`delete from contas_pagar where fornecedor like '(demo)%'`);
  await db.execute(sql`delete from contas_fixas where fornecedor like '(demo)%'`);
  await db.execute(sql`delete from fornecedores where nome like '(demo)%'`);
  await db.execute(sql`delete from objecoes where origem = 'demo'`);
}

/**
 * Remove só os fornecedores "(demo)": os pedidos deles, as ocorrências e a ligação com os itens
 * (principal e alternativo). O resto da demonstração continua. Devolve quantos fornecedores e pedidos saíram.
 */
export async function limparFornecedoresDemo(db: Db) {
  const forn = sql`(select id from fornecedores where nome like '(demo)%')`;
  const peds = (await db.execute(sql`select count(*)::int as n from pedidos_compra where fornecedor_id in ${forn}`)) as unknown as { n: number }[];
  await db.execute(sql`delete from pedido_itens where pedido_id in (select id from pedidos_compra where fornecedor_id in ${forn})`);
  await db.execute(sql`delete from pedidos_compra where fornecedor_id in ${forn}`);
  await db.execute(sql`delete from fornecedor_ocorrencias where fornecedor_id in ${forn}`);
  await db.execute(sql`update estoque_itens set fornecedor_id = null where fornecedor_id in ${forn}`);
  await db.execute(sql`update estoque_itens set fornecedor_alternativo_id = null where fornecedor_alternativo_id in ${forn}`);
  const apagados = (await db.execute(sql`delete from fornecedores where nome like '(demo)%' returning id`)) as unknown as unknown[];
  return { fornecedores: apagados.length, pedidos: peds[0]?.n ?? 0 };
}

/**
 * Remove só as contas fixas "(demo)" e as contas a pagar que elas geraram (ainda não pagas). O resto da
 * demonstração continua. Devolve quantas fixas e contas saíram.
 */
export async function limparFixasDemo(db: Db) {
  const fixas = sql`(select id from contas_fixas where fornecedor like '(demo)%')`;
  const contas = (await db.execute(sql`delete from contas_pagar where fixa_id in ${fixas} and status <> 'paga' returning id`)) as unknown as unknown[];
  await db.execute(sql`update contas_pagar set fixa_id = null where fixa_id in ${fixas}`);
  const apagadas = (await db.execute(sql`delete from contas_fixas where fornecedor like '(demo)%' returning id`)) as unknown as unknown[];
  return { fixas: apagadas.length, contas: contas.length };
}

export async function carregarDemo(db: Db) {
  agora = Date.now();
  await limparDemo(db);
  // Pacientes e conversas
  const pacs = await db
    .insert(pacientes)
    .values(NOMES.map((nome, i) => ({ medxId: ID0 + i, nome, numeroFicha: 5000 + i, telefones: [String(TEL0 + i)], email: `demo${i}@exemplo.com`, origem: "demo", sincronizadoEm: new Date() })))
    .returning();
  const conv = async (i: number, d: { classificacao: string; fila?: "recepcao" | "comercial" | "clinico"; origem?: string; texto: string; rascunho?: string; minutos?: number; antes?: [("entrada" | "saida"), string][]; detalhe?: object }) => {
    const quando = new Date(agora - (d.minutos ?? 20) * 60_000);
    const [c] = await db
      .insert(conversas)
      .values({ telefone: String(TEL0 + i), nomeWhatsapp: NOMES[i]!.split(" ")[0], pacienteId: pacs[i]!.id, fila: d.fila ?? "recepcao", classificacao: d.classificacao, ultimaEntradaEm: quando, ultimaMensagemEm: quando, primeiroContatoEm: quando, janelaAte: new Date(quando.getTime() + DIA), naoLidas: 1, origem: d.origem ?? null })
      .returning();
    // Conversa anterior (para a tela mostrar um histórico), espaçada de 3 em 3 minutos antes da última mensagem.
    const antes = d.antes ?? [];
    for (const [k, [direcao, texto]] of antes.entries())
      await db.insert(mensagens).values({ conversaId: c!.id, direcao, tipo: "text", texto, status: direcao === "entrada" ? "recebida" : "lida", em: new Date(quando.getTime() - (antes.length - k) * 3 * 60_000) });
    await db.insert(mensagens).values({ conversaId: c!.id, direcao: "entrada", tipo: "text", texto: d.texto, status: "recebida", em: quando });
    if (d.detalhe) await db.update(conversas).set({ classificacaoDetalhe: d.detalhe }).where(eq(conversas.id, c!.id));
    if (d.rascunho) await db.insert(rascunhos).values({ conversaId: c!.id, modelo: "demo", textoIa: d.rascunho, baseUsada: { trechos: ["regra:voz"], encaminharDrJoao: false } });
    return c!;
  };
  const c0 = await conv(0, { classificacao: "contato_novo", origem: "anuncio", texto: "Oi! Vi o anúncio, como funciona a consulta?", rascunho: "Oi, Mariana! A consulta é conjunta: endocrinologia e nutrição no mesmo dia, e você já recebe o pedido de exames antes para chegar com tudo pronto. Quer que eu veja os próximos horários?", minutos: 35 });
  const c1 = await conv(1, {
    classificacao: "objecao", fila: "comercial", origem: "indicacao", texto: "Achei um pouco caro, vou pensar.", minutos: 12, detalhe: { objecao: "preco" },
    rascunho: "Entendo, Rafael. Vale saber que é uma consulta só com dois especialistas: você sai com o plano do Dr. João e o da nutrição no mesmo dia. Se ajudar, seguro um horário na próxima semana com o sinal de 50% e o restante só no dia. Quer que eu veja terça ou quinta?",
    antes: [["entrada", "Oi! Uma amiga indicou o Dr. João. Quanto é a consulta?"], ["saida", "Oi, Rafael! A consulta é conjunta, com o Dr. João e a nutricionista, e você já recebe o pedido de exames antes. O valor é R$ 1.200 e o agendamento se confirma com 50% de sinal."]],
  });
  await conv(2, { classificacao: "agendamento", origem: "instagram", texto: "Quero marcar para a semana que vem, de manhã.", minutos: 5, antes: [["entrada", "Bom dia! Vocês atendem online?"], ["saida", "Bom dia, Patrícia! Atendemos sim, online ou presencial. Prefere qual?"]] });
  await conv(3, { classificacao: "caso_clinico", fila: "clinico", texto: "Posso tomar a vitamina junto com o remédio da pressão?", minutos: 50 });
  await conv(5, { classificacao: "pagamento", texto: "Mandei o comprovante do Pix agora.", minutos: 8, antes: [["saida", "Bruno, segue o Pix do sinal (R$ 140,00), válido até amanhã às 14h. Assim que cair, sua consulta fica confirmada."]] });
  const c6 = await conv(6, { classificacao: "remarcacao", texto: "Dá para passar minha consulta para quinta?", rascunho: "Claro, Camila! Na quinta tenho 9h30 ou 14h. Qual fica melhor?", minutos: 25 });
  await conv(8, { classificacao: "outro", texto: "Obrigada! Até amanhã.", minutos: 90 });

  // Agenda: hoje, amanhã, D+2 (lote de lembretes), passado (medição) e enfermagem
  const ag = (k: number, i: number, inicio: Date, status: number, tipo: string, prof = { id: ID0, nome: "Dr. João (demo)" }, extra: object = {}) => ({
    medxId: ID0 + k,
    pacienteMedxId: ID0 + i,
    pacienteNome: NOMES[i],
    profissionalId: prof.id,
    profissional: prof.nome,
    tipoNome: tipo,
    inicio,
    fim: new Date(inicio.getTime() + 60 * 60_000),
    status,
    statusNome: status === 0 ? "Desmarcado" : status === 11 ? "Finalizado" : status === 3 ? "Faltou" : "Agendado",
    ...extra,
  });
  const enf = { id: ID0 + 1, nome: "Enfermagem (demo)" };
  await db.insert(agendamentos).values([
    ag(1, 4, em(0, 10), 2, "Retorno"),
    ag(2, 5, em(0, 14), 1, "Consulta"),
    ag(3, 6, em(1, 9), 1, "Retorno"),
    ag(4, 7, em(2, 9), 7, "Retorno"),
    ag(5, 8, em(2, 10), 6, "Consulta"),
    ag(6, 9, em(2, 15), 0, "Retorno"), // desmarcado → vaga
    ag(7, 4, em(-14, 9), 11, "Soroterapia", enf),
    ag(8, 4, em(-7, 9), 11, "Soroterapia", enf),
    ag(9, 4, em(0, 9), 1, "Soroterapia", enf),
    ag(10, 6, em(-10, 10), 3, "Retorno"),
    ag(11, 7, em(-20, 10), 11, "Retorno"),
  ]);
  await db.execute(sql`update agendamentos set atualizado_em_medx = now() where medx_id = ${ID0 + 6}`);

  // Sinal: um aguardando, um pago
  await db.insert(cobrancas).values([
    { finalidade: "sinal_consulta", pacienteId: pacs[5]!.id, pacienteMedxId: ID0 + 5, pacienteNome: NOMES[5], agendamentoMedxId: ID0 + 2, valor: "140.00", status: "aguardando", expiraEm: new Date(agora + 6 * 3600_000), agendaInicio: em(0, 14), medxSituacao: "pre_reserva" },
    { finalidade: "sinal_consulta", pacienteId: pacs[8]!.id, pacienteMedxId: ID0 + 8, pacienteNome: NOMES[8], agendamentoMedxId: ID0 + 5, valor: "140.00", status: "paga", pagaEm: new Date(agora - DIA), agendaInicio: em(2, 10), medxSituacao: "confirmada", confirmadaEm: new Date(agora - DIA) },
  ]);

  // Protocolo e tratamento
  await db.insert(protocolos).values({ procedimentoId: ID0, nome: "Protocolo Soroterapia (demo)", sessoesPadrao: 8, intervaloDias: 7, duracaoMinutos: 40, tiposAgenda: ["Soroterapia"] });
  await db.insert(tratamentos).values({ faturaMedxId: ID0, faturaItemId: 1, pacienteMedxId: ID0 + 4, pacienteNome: NOMES[4], procedimentoId: ID0, procedimento: "Protocolo Soroterapia (demo)", data: em(-15, 9), sessoes: 8, sessoesRealizadas: 1, valor: "4800.00" });

  // Estoque: itens, histórico de saldo (consumo), lotes
  const itens = [
    { itemId: ID0, nome: "Soro fisiológico 500 ml (demo)", apresentacao: "bolsa", minimoMedx: "20", saldo: "12", abaixoDoMinimo: true, custoUnitario: "7.50" },
    { itemId: ID0 + 1, nome: "Vitamina D 600.000 UI (demo)", apresentacao: "ampola", minimoMedx: "5", saldo: "0", abaixoDoMinimo: true, custoUnitario: "38.00", controlado: false },
    { itemId: ID0 + 2, nome: "Seringa 3 ml (demo)", apresentacao: "unidade", minimoMedx: "50", saldo: "400", abaixoDoMinimo: false, custoUnitario: "0.45" },
    { itemId: ID0 + 3, nome: "Metilcobalamina 1 ml (demo)", apresentacao: "ampola", minimoMedx: "15", saldo: "22", abaixoDoMinimo: false, custoUnitario: "12.00" },
    { itemId: ID0 + 4, nome: "Testosterona 250 mg (demo)", apresentacao: "ampola", minimoMedx: "8", saldo: "6", abaixoDoMinimo: true, custoUnitario: "54.00", controlado: true },
    { itemId: ID0 + 5, nome: "Vitamina C 5 ml (demo)", apresentacao: "ampola", minimoMedx: "20", saldo: "45", abaixoDoMinimo: false, custoUnitario: "4.20" },
  ];
  const [forn] = await db.insert(fornecedores).values({ nome: "(demo) Distribuidora Rio Med", contato: "Ana", telefone: "5521999990000", prazoEntregaDias: 5 }).returning();
  await db.insert(estoqueItens).values(itens.map((i) => ({ ...i, fornecedorId: forn!.id, lidoEm: new Date() })));
  const saldos = [];
  for (let g = 1; g <= 14; g++) {
    saldos.push({ itemId: ID0, dia: diaNaClinica(new Date(agora - g * DIA)), saldo: String(12 + g) });
    saldos.push({ itemId: ID0 + 2, dia: diaNaClinica(new Date(agora - g * DIA)), saldo: String(400 + g * 10) });
  }
  await db.insert(estoqueSaldos).values(saldos).onConflictDoNothing();
  await db.insert(estoqueLotes).values([
    { itemId: ID0, lote: "SF88", validade: diaNaClinica(new Date(agora + 25 * DIA)), validadeTexto: "12/26", saldo: "10", sugeridoFefo: true },
    { itemId: ID0, lote: "SF71", validade: diaNaClinica(new Date(agora - 5 * DIA)), validadeTexto: "11/26", saldo: "2", vencido: true },
  ]);

  // Financeiro: contas e relatório do Mercado Pago
  await db.insert(contasPagar).values([
    { origem: "manual", fornecedor: "(demo) Light Energia", valor: "612.40", vencimento: diaNaClinica(new Date(agora + 3 * DIA)), centro: "clinica", leitura: "manual", status: "a_pagar" },
    { origem: "manual", fornecedor: "(demo) Distribuidora Rio Med", valor: "348.90", vencimento: diaNaClinica(new Date(agora + 6 * DIA)), centro: "clinica", leitura: "manual", status: "aprovada", aprovadaEm: new Date(), pixChaveTipo: "CNPJ", pixChave: "11222333000181" },
    { origem: "manual", fornecedor: "(demo) Aluguel sala", valor: "4500.00", vencimento: diaNaClinica(new Date(agora - 2 * DIA)), centro: "socia", leitura: "manual", status: "paga", pagaEm: diaNaClinica(new Date(agora - 2 * DIA)), pagaComo: "manual", medxStatus: "nao_aplica" },
  ]);
  // Contas pagas no mês, já com categoria (aba "Categorias do mês" e fechamento para o contador)
  const pagaHa = (d: number) => diaNaClinica(new Date(agora - Math.min(d, new Date().getDate() - 1) * DIA));
  const paga = (fornecedor: string, valor: string, categoria: string, d: number) => ({ origem: "manual", fornecedor, valor, categoria, vencimento: pagaHa(d), centro: "clinica", leitura: "manual", status: "paga", pagaEm: pagaHa(d), pagaComo: "manual", medxStatus: "pendente" });
  await db.insert(contasPagar).values([
    paga("(demo) Agência de anúncios", "1200.00", "marketing", 1),
    paga("(demo) Distribuidora Rio Med", "2350.00", "insumos", 2),
    paga("(demo) DAS Simples Nacional", "1870.35", "impostos", 3),
    paga("(demo) Sistema MedX", "489.00", "sistemas", 4),
    paga("(demo) Escritório de contabilidade", "890.00", "servicos", 5),
    paga("(demo) Tarifa bancária", "39.90", "tarifas", 6),
  ]);
  await db.execute(sql`update contas_pagar set categoria = 'consumo' where fornecedor = '(demo) Light Energia'`);
  await db.execute(sql`update contas_pagar set categoria = 'insumos' where fornecedor = '(demo) Distribuidora Rio Med' and categoria is null`);
  await db.execute(sql`update contas_pagar set categoria = 'aluguel' where fornecedor = '(demo) Aluguel sala'`);
  // Contas fixas (geradas todo mês pela rotina das 6h20)
  await db.insert(contasFixas).values([
    { fornecedor: "(demo) Aluguel da sala", valor: "4500.00", diaVencimento: 10, categoria: "aluguel" },
    { fornecedor: "(demo) Internet e telefone", valor: "199.90", diaVencimento: 15, categoria: "consumo" },
    { fornecedor: "(demo) Energia elétrica", valor: "650.00", valorVariavel: true, diaVencimento: 20, categoria: "consumo" },
    { fornecedor: "(demo) Contabilidade", valor: "890.00", diaVencimento: 5, categoria: "servicos" },
  ]);
  await db.insert(mpMovimentos).values([
    { chave: "demo-1", data: new Date(agora - DIA), tipo: "pix_recebido", descricao: "Pix recebido (demo)", valor: "140.00", situacao: "conciliado" },
    { chave: "demo-2", data: new Date(agora - DIA), tipo: "point", descricao: "Venda Point (demo)", valor: "980.00", situacao: "conciliado" },
    { chave: "demo-3", data: new Date(agora - 2 * DIA), tipo: "outro", descricao: "Transferência sem identificação (demo)", valor: "-75.00", situacao: "divergente" },
  ]);

  // Reativação, retorno, pós-venda e objeções
  await db.insert(reativacaoContatos).values([
    { pacienteMedxId: ID0 + 9, pacienteId: pacs[9]!.id, nome: NOMES[9]!, telefone: String(TEL0 + 9), segmento: "A", prioridade: 120, ultimaConsultaEm: em(-150, 9) },
    { pacienteMedxId: ID0 + 3, pacienteId: pacs[3]!.id, nome: NOMES[3]!, telefone: String(TEL0 + 3), segmento: "B", prioridade: 100_300, ultimaConsultaEm: em(-300, 9) },
    { pacienteMedxId: ID0 + 1, pacienteId: pacs[1]!.id, nome: NOMES[1]!, telefone: String(TEL0 + 1), segmento: "A", prioridade: 130, ultimaConsultaEm: em(-120, 9) },
    { pacienteMedxId: ID0 + 2, pacienteId: pacs[2]!.id, nome: NOMES[2]!, telefone: String(TEL0 + 2), segmento: "B", prioridade: 100_200, ultimaConsultaEm: em(-210, 9) },
  ]);
  await db.insert(retornos).values({ pacienteMedxId: ID0 + 7, ultimaConsultaEm: em(-20, 10), pacienteId: pacs[7]!.id, nome: NOMES[7]!, telefone: String(TEL0 + 7), devidoEm: diaNaClinica(new Date(agora + 5 * DIA)) });
  await db.insert(posvenda).values([
    { orcamentoMedxId: ID0, data: em(-10, 11), pacienteMedxId: ID0 + 4, pacienteNome: NOMES[4], profissional: "Dr. João (demo)", valor: "4800.00", situacao: "fechado", valorFechado: "4800.00", fechadoEm: em(-8, 11), itens: [{ procedimento: "Protocolo Soroterapia (demo)", quantidade: 1, valorTotal: 4800, sessoes: 8 }] },
    { orcamentoMedxId: ID0 + 1, data: em(-6, 11), pacienteMedxId: ID0 + 7, pacienteNome: NOMES[7], profissional: "Dr. João (demo)", valor: "3600.00", situacao: "indicado", itens: [{ procedimento: "Protocolo Tirzepatida (demo)", quantidade: 1, valorTotal: 3600, sessoes: 12 }] },
  ]);
  const aprovada = (categoria: string, gatilho: string, resposta: string) => ({ categoria, gatilho, resposta, versao: 1, status: "aprovada", regra: "sem conteúdo clínico", origem: "demo", aprovadaEm: new Date(agora - 5 * DIA) });
  await db.insert(objecoes).values([
    { categoria: "preco", gatilho: "Achei caro (demo)", proposta: "Entendo! A consulta já inclui endocrinologia e nutrição no mesmo dia e o plano completo. (texto de demonstração)", status: "aguarda_aprovacao", origem: "demo" },
    aprovada("decisao", "Vou pensar (demo)", "Claro! Posso segurar o horário sem compromisso até amanhã, assim você decide com calma. (texto de demonstração)"),
    aprovada("agenda", "Não tenho tempo de ir (demo)", "A consulta pode ser online, e os exames você faz perto de casa. (texto de demonstração)"),
    aprovada("distancia", "É longe para mim (demo)", "Fazemos a consulta online com os exames pedidos antes. (texto de demonstração)"),
    aprovada("convenio", "Meu convênio cobre? (demo)", "Emitimos recibo para você pedir o reembolso ao convênio. (texto de demonstração)"),
    { categoria: "decisao", gatilho: "Preciso ver com meu marido (demo)", status: "curadoria", origem: "demo" },
  ]);

  // Reabordagem: cadência em andamento para quem não fechou
  await db.insert(reabordagens).values([
    { conversaId: c1.id, pacienteId: pacs[1]!.id, origem: "primeira_consulta", objecaoCategoria: "preco", passo: 1, totalPassos: 3, cadenciaDias: [2, 5, 15], proximoEnvioEm: new Date(agora + 2 * DIA), ultimoEnvioEm: new Date(agora - DIA), status: "ativa" },
    { conversaId: c0.id, pacienteId: pacs[0]!.id, origem: "primeira_consulta", passo: 0, totalPassos: 3, cadenciaDias: [2, 5, 15], proximoEnvioEm: new Date(agora - 3600_000), status: "aguarda_aprovacao" },
    { conversaId: c6.id, pacienteId: pacs[6]!.id, origem: "sinal_expirado", passo: 2, totalPassos: 3, cadenciaDias: [2, 5, 15], ultimoEnvioEm: new Date(agora - 2 * DIA), status: "respondeu" },
  ]);

  // Lista de espera para a vaga liberada
  await db.insert(listaEspera).values([
    { pacienteMedxId: ID0 + 1, pacienteId: pacs[1]!.id, nome: NOMES[1]!, telefone: String(TEL0 + 1), profissionalId: ID0, profissionalNome: "Dr. João (demo)", preferencia: "manhã", situacao: "aguardando", criadoEm: new Date(agora - 6 * DIA) },
    { pacienteMedxId: ID0 + 2, pacienteId: pacs[2]!.id, nome: NOMES[2]!, telefone: String(TEL0 + 2), profissionalId: ID0, profissionalNome: "Dr. João (demo)", preferencia: "tarde", situacao: "aguardando", criadoEm: new Date(agora - 3 * DIA) },
  ]);

  // Compras: um pedido aguardando aprovação (com item controlado) e um a caminho
  const [ped1] = await db.insert(pedidosCompra).values({ fornecedorId: forn!.id, status: "aguarda_aprovacao", observacao: "(demo)", enviadoParaAprovacaoEm: new Date(agora - 3600_000) }).returning();
  await db.insert(pedidoItens).values([
    { pedidoId: ped1!.id, itemId: ID0 + 1, nome: "Vitamina D 600.000 UI (demo)", apresentacao: "ampola", quantidadeSugerida: "30", quantidade: "30", custoUnitario: "38.00" },
    { pedidoId: ped1!.id, itemId: ID0 + 4, nome: "Testosterona 250 mg (demo)", apresentacao: "ampola", quantidadeSugerida: "12", quantidade: "12", custoUnitario: "54.00", controlado: true },
  ]);
  const [ped2] = await db.insert(pedidosCompra).values({ fornecedorId: forn!.id, status: "enviado", observacao: "(demo)", aprovadoEm: new Date(agora - 3 * DIA), enviadoEm: new Date(agora - 2 * DIA), enviadoComo: "whatsapp", previsaoEntrega: diaNaClinica(new Date(agora + 3 * DIA)) }).returning();
  await db.insert(pedidoItens).values({ pedidoId: ped2!.id, itemId: ID0, nome: "Soro fisiológico 500 ml (demo)", apresentacao: "bolsa", quantidadeSugerida: "40", quantidade: "40", custoUnitario: "7.50" });

  // Derivados pelas próprias rotinas do painel
  const lote = await montarLote(db, null, diaNaClinica(new Date(agora + 2 * DIA)));
  const vagas = await rotinaVagas(db);
  return `Demonstração carregada: ${NOMES.length} pacientes, 7 conversas, 11 agendamentos, lote de lembretes (${lote.novos}), ${vagas.novas} vaga, estoque, contas, pós-venda.`;
}

