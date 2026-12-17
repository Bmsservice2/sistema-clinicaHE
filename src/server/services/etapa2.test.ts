import { describe, expect, it } from "vitest";
import { fraseDoLembrete, lerResposta, perfilDoAgendamento } from "./lembretes.js";
import { cruzarOrcamentos } from "./posvenda.js";
import { etapaDoContato, origemPelaMensagem } from "./primeiroContato.js";

describe("A1 · origem do primeiro contato", () => {
  it("anúncio clique para o WhatsApp vem do referral da Meta", () => {
    const o = origemPelaMensagem({ texto: "Oi, quero saber mais", referral: { source_type: "ad", source_id: "123", headline: "Emagrecimento com acompanhamento" } });
    expect(o?.origem).toBe("anuncio");
    expect(o?.detalhe).toMatchObject({ como: "referral", anuncio: "123", titulo: "Emagrecimento com acompanhamento" });
  });
  it("lê a origem do texto da 1ª mensagem", () => {
    expect(origemPelaMensagem({ texto: "Oi! Vi vocês no Instagram" })?.origem).toBe("instagram");
    expect(origemPelaMensagem({ texto: "Fui indicada pela Carla Souza" })?.detalhe).toMatchObject({ indicadoPor: "Carla Souza" });
    expect(origemPelaMensagem({ texto: "achei no google" })?.origem).toBe("google");
    expect(origemPelaMensagem({ texto: "Já sou paciente, queria meu retorno" })?.origem).toBe("paciente_da_casa");
  });
  it("sem pista, não chuta", () => {
    expect(origemPelaMensagem({ texto: "Quanto custa a consulta?" })).toBeNull();
    expect(origemPelaMensagem({ texto: null })).toBeNull();
  });
  it("etapa do funil", () => {
    const base = { sinal: null, veio: false, faltouOuDesmarcou: false, consultaFutura: false };
    expect(etapaDoContato(base)).toBe("conversou");
    expect(etapaDoContato({ ...base, sinal: "aguardando" })).toBe("pre_reserva");
    expect(etapaDoContato({ ...base, sinal: "paga" })).toBe("sinal_pago");
    expect(etapaDoContato({ ...base, sinal: "expirada", faltouOuDesmarcou: true })).toBe("perdeu");
    expect(etapaDoContato({ ...base, sinal: "paga", veio: true })).toBe("veio");
  });
});

describe("A3 · lembretes", () => {
  it("resposta ao lembrete", () => {
    expect(lerResposta("Sim")).toBe("confirmou");
    expect(lerResposta("sim, estarei aí")).toBe("confirmou");
    expect(lerResposta("Confirmado!")).toBe("confirmou");
    expect(lerResposta("👍")).toBe("confirmou");
    expect(lerResposta("Preciso remarcar")).toBe("remarcar");
    expect(lerResposta("sim, mas não vou conseguir nesse horário")).toBe("remarcar");
    expect(lerResposta("Qual o endereço mesmo?")).toBeNull();
  });
  it("perfil do agendamento", () => {
    expect(perfilDoAgendamento({ status: 6, tipoNome: null })).toBe("primeira");
    expect(perfilDoAgendamento({ status: 1, tipoNome: "1ª consulta" })).toBe("primeira");
    expect(perfilDoAgendamento({ status: 7, tipoNome: "Retorno" })).toBe("casa");
  });
  it("frase do lembrete cabe numa linha (regra da Meta)", () => {
    const com = fraseDoLembrete({ valor: 140, pix: "00020126PIX", expiraEm: new Date("2026-12-10T18:00:00Z") });
    expect(com).toMatch(/R\$\s140,00/);
    expect(com).toContain("00020126PIX");
    expect(com).not.toMatch(/\n/);
    expect(fraseDoLembrete({ valor: null, pix: null, expiraEm: null })).toMatch(/SIM/);
  });
});

describe("P4 · indicado × fechado", () => {
  const orc = (id: number, extra: object = {}) => ({ id, data: "2026-11-20T10:00:00-03:00", tipo: "Orçamento", status: "Aberto", valor: 3000, convertido: false, ...extra });
  it("fechado pela fatura que aponta para o orçamento ou pelo convertido", () => {
    const r = cruzarOrcamentos([
      orc(1),
      orc(2, { convertido: true }),
      orc(3, { status: "Cancelado" }),
      { id: 10, data: "2026-11-25T10:00:00-03:00", tipo: "Fatura", status: "Paga", valor: 2800, convertido: false, orcamentoOrigemId: 1 },
      orc(4),
    ]);
    const por = Object.fromEntries(r.map((x) => [x.orcamento.id, x]));
    expect(por[1]!.situacao).toBe("fechado");
    expect(por[1]!.fatura?.valor).toBe(2800);
    expect(por[2]!.situacao).toBe("fechado");
    expect(por[3]!.situacao).toBe("perdido");
    expect(por[4]!.situacao).toBe("indicado");
    expect(r).toHaveLength(4);
  });
});

describe("A4 · vaga e lista de espera", () => {
  it("resposta à oferta", async () => {
    const { respostaOferta } = await import("./vagas.js");
    expect(respostaOferta("Quero sim!")).toBe("aceitou");
    expect(respostaOferta("pode marcar")).toBe("aceitou");
    expect(respostaOferta("Não, prefiro manter o meu")).toBe("recusou");
    expect(respostaOferta("que horas mesmo?")).toBeNull();
  });
  it("candidatos: mesmo profissional, mais antigo primeiro, e só quem antecipa", async () => {
    const { candidatosDaVaga } = await import("./vagas.js");
    const vaga = { profissionalId: 1, inicio: new Date("2026-12-10T12:00:00Z") };
    const e = (id: string, prof: number | null, dia: number, atual: string | null) => ({ id, profissionalId: prof, criadoEm: new Date(2026, 11, dia), agendamentoAtualInicio: atual ? new Date(atual) : null });
    const r = candidatosDaVaga(vaga, [e("b", 1, 3, null), e("a", null, 1, null), e("c", 2, 1, null), e("d", 1, 2, "2026-12-08T12:00:00Z"), e("f", 1, 4, "2026-12-20T12:00:00Z")]);
    expect(r.map((x) => x.id)).toEqual(["a", "b", "f"]);
  });
});

describe("A5 · retorno no ciclo", () => {
  it("entra na lista X dias antes e sai 30 dias depois do vencimento", async () => {
    const { situacaoDoCiclo } = await import("./retornos.js");
    const ultima = new Date("2026-09-10T12:00:00Z");
    expect(situacaoDoCiclo(ultima, new Date("2026-12-01T12:00:00Z"), 90, 7).naJanela).toBe(false);
    expect(situacaoDoCiclo(ultima, new Date("2026-12-03T12:00:00Z"), 90, 7).naJanela).toBe(true);
    expect(situacaoDoCiclo(ultima, new Date("2027-01-08T12:00:00Z"), 90, 7).naJanela).toBe(true);
    expect(situacaoDoCiclo(ultima, new Date("2027-01-10T12:00:00Z"), 90, 7).naJanela).toBe(false);
  });
});

describe("A6 · faltas evitadas", () => {
  it("compara com a base e converte pelo ticket", async () => {
    const { calcularMedicao } = await import("./medicao.js");
    const r = calcularMedicao({ agendados: 200, faltas: 4, desmarcados: 20, vagasPreenchidas: 6 }, 21.8, 280);
    expect(r.perdidos).toBe(18);
    expect(r.perdaPct).toBe(9);
    expect(r.evitadas).toBe(26);
    expect(r.valorEvitado).toBe(26 * 280);
    expect(calcularMedicao({ agendados: 0, faltas: 0, desmarcados: 0, vagasPreenchidas: 0 }, 21.8, null).evitadas).toBe(0);
  });
});

describe("E1 · estoque", () => {
  it("consumo pela queda do saldo, ignorando entradas", async () => {
    const { consumoDiario } = await import("./estoque.js");
    const serie = [
      { dia: "2026-11-20", saldo: 50 },
      { dia: "2026-11-22", saldo: 44 },
      { dia: "2026-11-25", saldo: 35 },
      { dia: "2026-11-26", saldo: 80 }, // compra chegou
      { dia: "2026-11-30", saldo: 68 },
    ];
    const c = consumoDiario(serie);
    expect(c.dias).toBe(10);
    expect(c.saidas).toBe(27);
    expect(c.porDia).toBeCloseTo(2.7);
    expect(consumoDiario(serie.slice(0, 2)).porDia).toBeNull(); // menos de 7 dias
  });
  it("situação, cobertura e mínimo sugerido", async () => {
    const { avaliarItem } = await import("./estoque.js");
    expect(avaliarItem({ saldo: 0, minimoMedx: 5, consumoDia: 1, prazo: 7, margem: 7 }).situacao).toBe("zerado");
    expect(avaliarItem({ saldo: 3, minimoMedx: 5, consumoDia: 1, prazo: 7, margem: 7 }).situacao).toBe("abaixo");
    const r = avaliarItem({ saldo: 20, minimoMedx: 5, consumoDia: 2, prazo: 7, margem: 7 });
    expect(r).toEqual({ cobertura: 10, minimoSugerido: 28, situacao: "repor" });
    expect(avaliarItem({ saldo: 100, minimoMedx: 5, consumoDia: 2, prazo: 7, margem: 7 }).situacao).toBe("ok");
    expect(avaliarItem({ saldo: 10, minimoMedx: null, consumoDia: null, prazo: 7, margem: 7 }).situacao).toBe("sem_consumo");
  });

  it("saldo negativo e zerado parado (sem nenhuma saída no histórico)", async () => {
    const { avaliarItem, PEDEM_ACAO } = await import("./estoque.js");
    expect(avaliarItem({ saldo: -5, minimoMedx: 10, consumoDia: 0.7, prazo: 7, margem: 7, teveSaida: true }).situacao).toBe("negativo");
    expect(avaliarItem({ saldo: -2, minimoMedx: 4, consumoDia: 0, prazo: 7, margem: 7, teveSaida: false }).situacao).toBe("negativo");
    expect(avaliarItem({ saldo: 0, minimoMedx: 5, consumoDia: 0, prazo: 7, margem: 7, teveSaida: false }).situacao).toBe("parado");
    expect(avaliarItem({ saldo: 0, minimoMedx: 5, consumoDia: 0, prazo: 7, margem: 7, teveSaida: true }).situacao).toBe("zerado");
    // Sem a informação do histórico (chamada antiga), zero continua "zerado".
    expect(avaliarItem({ saldo: 0, minimoMedx: 5, consumoDia: null, prazo: 7, margem: 7 }).situacao).toBe("zerado");
    expect(PEDEM_ACAO).toContain("negativo");
    expect(PEDEM_ACAO).not.toContain("parado");
  });

  it("varredura do catálogo junta as buscas e para depois de várias buscas sem item novo", async () => {
    const { varrerCatalogo, VARREDURA_PARA_APOS } = await import("./estoque.js");
    const item = (itemId: number) => ({ itemId, saldoTotal: 1, abaixoDoMinimo: false, oculto: false, saldos: [] });
    const catalogo: Record<string, number[]> = { AMPOLA: [1, 2, 3], FRASCO: [3, 4], POTE: [5] };
    const pedidas: string[] = [];
    const medx = { itensEstoque: async (q: { query?: string }) => (pedidas.push(q.query!), (catalogo[q.query!] ?? []).map(item)) };
    const lidos = new Map([[9, item(9)]]);
    const trechos = ["AMPOLA", "FRASCO", "POTE", ...Array.from({ length: 20 }, (_, i) => `X${i}`)];
    const r = await varrerCatalogo(medx as never, lidos as never, trechos, 0);
    expect([...lidos.keys()].sort()).toEqual([1, 2, 3, 4, 5, 9]);
    expect(r).toEqual({ buscas: 3 + VARREDURA_PARA_APOS, novos: 5 });
    expect(pedidas.length).toBe(3 + VARREDURA_PARA_APOS);
  });
  it("varredura faz sempre o mínimo de buscas: item que só aparece numa busca tardia não fica de fora", async () => {
    const { varrerCatalogo, VARREDURA_MINIMO, TRECHOS_VARREDURA } = await import("./estoque.js");
    const item = (itemId: number) => ({ itemId, saldoTotal: 1, abaixoDoMinimo: false, oculto: false, saldos: [] });
    // Como em produção (16/12): as primeiras buscas acham tudo, menos um item que só a 20ª busca traz.
    const tardio = TRECHOS_VARREDURA[19]!;
    const catalogo: Record<string, number[]> = { [TRECHOS_VARREDURA[0]!]: [1, 2], [tardio]: [7] };
    const medx = { itensEstoque: async (q: { query?: string }) => (catalogo[q.query!] ?? []).map(item) };
    const lidos = new Map();
    const r = await varrerCatalogo(medx as never, lidos as never);
    expect(lidos.has(7)).toBe(true);
    expect(r.buscas).toBeGreaterThanOrEqual(VARREDURA_MINIMO);
    expect(VARREDURA_MINIMO).toBeLessThan(TRECHOS_VARREDURA.length);
  });
});

describe("E2–E3 · compras", () => {
  it("quantidade sugerida cobre mínimo + dias de consumo, descontando o que já foi pedido", async () => {
    const { quantidadeSugerida } = await import("./compras.js");
    expect(quantidadeSugerida({ saldo: 12, minimoMedx: 20, minimoSugerido: 14, consumoDia: 1, emPedido: 0, diasCobertura: 30 })).toBe(32);
    expect(quantidadeSugerida({ saldo: 12, minimoMedx: 20, minimoSugerido: 14, consumoDia: 1, emPedido: 30, diasCobertura: 30 })).toBe(2);
    expect(quantidadeSugerida({ saldo: 0, minimoMedx: 5, minimoSugerido: null, consumoDia: null, emPedido: 0, diasCobertura: 30 })).toBe(10);
    expect(quantidadeSugerida({ saldo: 0, minimoMedx: null, minimoSugerido: null, consumoDia: null, emPedido: 0, diasCobertura: 30 })).toBe(1);
  });
  it("item controlado sem receita bloqueia a aprovação", async () => {
    const { bloqueioDeAprovacao } = await import("./compras.js");
    expect(bloqueioDeAprovacao({ fornecedorId: "f", receita: null }, [{ controlado: true, quantidade: 2 }])).toMatch(/receita/);
    expect(bloqueioDeAprovacao({ fornecedorId: "f", receita: "abc" }, [{ controlado: true, quantidade: 2 }])).toBeNull();
    expect(bloqueioDeAprovacao({ fornecedorId: null, receita: null }, [{ controlado: false, quantidade: 2 }])).toMatch(/fornecedor/);
  });
  it("texto do pedido", async () => {
    const { textoDoPedido } = await import("./compras.js");
    const t = textoDoPedido({ numero: 7, observacao: null }, [{ nome: "Soro", apresentacao: "bolsa", quantidade: 32 }], { nome: "Distribuidora", contato: "Ana" });
    expect(t).toContain("Olá, Ana!");
    expect(t).toContain("pedido nº 7");
    expect(t).toContain("• 32 × Soro (bolsa)");
  });
});

describe("E1 · validade do lote vinda do MedX", () => {
  it("lê texto livre e ISO", async () => {
    const { dataDeValidade } = await import("./estoque.js");
    expect(dataDeValidade(null, "04/27")).toBe("2027-04-30");
    expect(dataDeValidade(null, "02/2028")).toBe("2028-02-29");
    expect(dataDeValidade(null, "15/04/2027")).toBe("2027-04-15");
    expect(dataDeValidade("2027-01-20T00:00:00", "01/27")).toBe("2027-01-20");
    expect(dataDeValidade(null, "sem validade")).toBeNull();
  });
});

describe("P1–P3 · aplicação", () => {
  it("sessões vendidas: vale o padrão do protocolo quando o MedX diz 1", async () => {
    const { sessoesDoItem } = await import("./aplicacao.js");
    expect(sessoesDoItem({ sessoes: 1, quantidade: 1 }, 8)).toBe(8);
    expect(sessoesDoItem({ sessoes: 10, quantidade: 1 }, 8)).toBe(10);
    expect(sessoesDoItem({ sessoes: null, quantidade: 4 }, null)).toBe(4);
    expect(sessoesDoItem({ sessoes: null, quantidade: 1 }, null)).toBe(1);
  });
  it("andamento: atraso, a programar e baixa esquecida", async () => {
    const { andamento } = await import("./aplicacao.js");
    const agora = new Date("2026-12-04T15:00:00Z");
    const t = { sessoes: 8, sessoesRealizadas: 2, data: new Date("2026-11-01T12:00:00Z") };
    const ag = [
      { inicio: new Date("2026-11-05T12:00:00Z"), status: 11 },
      { inicio: new Date("2026-11-12T12:00:00Z"), status: 11 },
      { inicio: new Date("2026-11-19T12:00:00Z"), status: 2 },
      { inicio: new Date("2026-11-26T12:00:00Z"), status: 0 },
    ];
    const a = andamento(t, 7, ag, agora);
    expect(a.feitas).toBe(3); // 3 compareceram, só 2 baixadas no MedX
    expect(a.restantes).toBe(5);
    expect(a.semBaixa).toBe(1);
    expect(a.atrasado).toBe(true); // esperada 26/11, nada marcado
    expect(a.aProgramar).toBe(5);
    const b = andamento(t, 7, [...ag, { inicio: new Date("2026-12-10T12:00:00Z"), status: 1 }], agora);
    expect(b.atrasado).toBe(false);
    expect(b.aProgramar).toBe(4);
    // MedX sem nenhuma baixa (como hoje): conta pela agenda.
    expect(andamento({ ...t, sessoesRealizadas: 0 }, 7, ag, agora).semBaixa).toBe(3);
  });
  it("sessão do protocolo pelo procedimento, pelo tipo da agenda ou pela enfermagem", async () => {
    const { ehSessaoDoProtocolo } = await import("./aplicacao.js");
    const p = { procedimentoId: 31, tiposAgenda: ["Soroterapia"] };
    const o = { enfermagemId: 9, unicoTratamento: true };
    expect(ehSessaoDoProtocolo({ procedimentoId: 31, tipoNome: null, profissionalId: 1 }, p, o)).toBe(true);
    expect(ehSessaoDoProtocolo({ procedimentoId: 30, tipoNome: "Soroterapia", profissionalId: 9 }, p, o)).toBe(false);
    expect(ehSessaoDoProtocolo({ procedimentoId: null, tipoNome: "SOROTERAPIA ", profissionalId: 1 }, p, o)).toBe(true);
    expect(ehSessaoDoProtocolo({ procedimentoId: null, tipoNome: "Retorno", profissionalId: 9 }, p, o)).toBe(true);
    expect(ehSessaoDoProtocolo({ procedimentoId: null, tipoNome: "Retorno", profissionalId: 9 }, p, { ...o, unicoTratamento: false })).toBe(false);
    expect(ehSessaoDoProtocolo({ procedimentoId: null, tipoNome: "Retorno", profissionalId: 1 }, p, o)).toBe(false);
  });
  it("datas das sessões no intervalo", async () => {
    const { datasDasSessoes } = await import("./aplicacao.js");
    const d = datasDasSessoes(new Date("2026-12-07T12:00:00Z"), 7, 3).map((x) => x.toISOString().slice(0, 10));
    expect(d).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
  });
});

describe("E4 · baixa por dose", () => {
  it("lote FEFO: vence antes, sem vencido, com saldo", async () => {
    const { loteFefo } = await import("./baixaDose.js");
    const l = (lote: string, validade: string, saldo: number, vencido = false, fefo = false) => ({ lote, validade, validadeTexto: validade.slice(5, 7) + "/" + validade.slice(2, 4), saldo, vencido, sugeridoFefo: fefo });
    expect(loteFefo([l("B", "2027-06-30", 10), l("A", "2027-01-31", 5), l("V", "2026-10-31", 9, true)], 2)?.lote).toBe("A");
    expect(loteFefo([l("B", "2027-06-30", 10), l("A", "2027-01-31", 1)], 2)?.lote).toBe("B");
    expect(loteFefo([], 1)).toBeNull();
  });
  it("divergência entre o esperado e a queda do saldo", async () => {
    const { divergencia } = await import("./baixaDose.js");
    expect(divergencia(10, 10.5).situacao).toBe("ok");
    expect(divergencia(10, 4)).toEqual({ diferenca: -6, situacao: "sem_baixa" });
    expect(divergencia(10, 18).situacao).toBe("saida_a_mais");
    expect(divergencia(10, null).situacao).toBe("sem_historico");
  });
});

describe("S11 · horas liberadas", () => {
  it("soma ações × minutos poupados", async () => {
    const { horasLiberadas } = await import("./direcao.js");
    expect(horasLiberadas({ lembrete: 100, rascunhoAprovado: 30 })).toBe(6); // 300 + 60 min
    expect(horasLiberadas({})).toBe(0);
  });
});

describe("C5 · Pix a fornecedor", () => {
  it("reconhece a chave Pix", async () => {
    const { lerChavePix } = await import("./payout.js");
    expect(lerChavePix("529.982.247-25")).toEqual({ tipo: "CPF", chave: "52998224725" });
    expect(lerChavePix("11.222.333/0001-81")).toEqual({ tipo: "CNPJ", chave: "11222333000181" });
    expect(lerChavePix("Financeiro@Distribuidora.com.br")).toEqual({ tipo: "EMAIL", chave: "financeiro@distribuidora.com.br" });
    expect(lerChavePix("(21) 98888-7777")).toEqual({ tipo: "PHONE", chave: "+5521988887777" });
    expect(lerChavePix("123e4567-e89b-12d3-a456-426614174000")?.tipo).toBe("EVP");
    expect(lerChavePix("111.111.111-11")).toBeNull();
    expect(lerChavePix("abc")).toBeNull();
  });
  it("situação pelo retorno do Mercado Pago", async () => {
    const { situacaoDoPayout } = await import("./payout.js");
    expect(situacaoDoPayout({ status: "created", transactions: [{ id: "t", status: "created" }] })).toBe("processando");
    expect(situacaoDoPayout({ status: "in_process", transactions: [{ id: "t", status: "processed", status_detail: "approved" }] })).toBe("pago");
    expect(situacaoDoPayout({ status: "completed", transactions: [{ id: "t", status: "success", status_detail: "accredited" }] })).toBe("pago");
    expect(situacaoDoPayout({ status: "completed", transactions: [{ id: "t", status: "rejected" }] })).toBe("falhou");
    expect(situacaoDoPayout({ status: "canceled", transactions: [{ id: "t", status: "canceled" }] })).toBe("cancelado");
  });
});

describe("ritmo do MedX dividido entre web e worker", () => {
  it("a soma não passa do total", async () => {
    const { ritmoMedx } = await import("./conectores.js");
    expect(ritmoMedx(60, "web") + ritmoMedx(60, "worker")).toBe(60);
    expect(ritmoMedx(60, "web")).toBe(20);
    expect(ritmoMedx(60, "all")).toBe(60);
  });
});

describe("Aplicação · folgas, falta e divisão das sessões", () => {
  it("Páscoa e feriados móveis", async () => {
    const { pascoa, feriadosNacionais } = await import("../lib/feriados.js");
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
    const f = feriadosNacionais(2027);
    expect(f.has("2027-02-08") && f.has("2027-02-09")).toBe(true); // Carnaval
    expect(f.has("2027-03-26")).toBe(true); // Sexta-feira Santa
    expect(f.has("2027-05-27")).toBe(true); // Corpus Christi
    expect(f.has("2027-11-20")).toBe(true);
  });
  it("próximo dia útil: pula Natal, fim de semana e feriado da regra", async () => {
    const { proximoDiaUtil } = await import("../lib/feriados.js");
    const o = { sabado: false, extras: ["01-20"] };
    const natal = proximoDiaUtil(new Date("2026-12-25T12:00:00Z"), o); // sexta, feriado → segunda 28
    expect(natal.data.toISOString().slice(0, 10)).toBe("2026-12-28");
    expect(natal.pulou).toBe(3);
    expect(proximoDiaUtil(new Date("2027-01-20T12:00:00Z"), o).data.toISOString().slice(0, 10)).toBe("2027-01-21");
    expect(proximoDiaUtil(new Date("2026-12-12T12:00:00Z"), { sabado: true, extras: [] }).pulou).toBe(0); // sábado atende
  });
  it("datas úteis mantêm o horário", async () => {
    const { datasUteis } = await import("./aplicacao.js");
    const d = datasUteis(new Date("2026-12-11T12:00:00Z"), 7, 3, { sabado: false, extras: [] }).map((x) => x.data.toISOString());
    expect(d).toEqual(["2026-12-11T12:00:00.000Z", "2026-12-18T12:00:00.000Z", "2026-12-28T12:00:00.000Z"]);
  });
  it("falta sem nova sessão marcada", async () => {
    const { andamento } = await import("./aplicacao.js");
    const t = { sessoes: 8, sessoesRealizadas: 0, data: new Date("2026-11-01T12:00:00Z") };
    const agora = new Date("2026-12-04T15:00:00Z");
    const ag = [
      { inicio: new Date("2026-11-20T12:00:00Z"), status: 11 },
      { inicio: new Date("2026-11-27T12:00:00Z"), status: 3 },
    ];
    expect(andamento(t, 7, ag, agora).faltouEm?.toISOString()).toBe("2026-11-27T12:00:00.000Z");
    expect(andamento(t, 7, [...ag, { inicio: new Date("2026-12-08T12:00:00Z"), status: 1 }], agora).faltouEm).toBeNull();
  });
  it("sessão que serve a dois tratamentos vai para o mais antigo, sem contar duas vezes", async () => {
    const { distribuirSessoes } = await import("./aplicacao.js");
    const prots = new Map([
      [31, { procedimentoId: 31, tiposAgenda: ["Soroterapia"] }],
      [32, { procedimentoId: 32, tiposAgenda: ["Soroterapia"] }],
    ]);
    const ts = [
      { id: "novo", pacienteMedxId: 1, procedimentoId: 32, data: new Date("2026-11-10T12:00:00Z"), sessoes: 2 },
      { id: "antigo", pacienteMedxId: 1, procedimentoId: 31, data: new Date("2026-11-01T12:00:00Z"), sessoes: 2 },
    ];
    const a = (id: number, dia: string) => ({ medxId: id, pacienteMedxId: 1, procedimentoId: null, tipoNome: "Soroterapia", profissionalId: 9, inicio: new Date(`2026-11-${dia}T12:00:00Z`), status: 11 });
    const r = distribuirSessoes(ts, [a(1, "12"), a(2, "19"), a(3, "26")], prots, 9);
    expect(r.porTratamento.get("antigo")!.map((x) => x.medxId)).toEqual([1, 2]);
    expect(r.porTratamento.get("novo")!.map((x) => x.medxId)).toEqual([3]);
    expect([...r.ambiguos].sort()).toEqual(["antigo", "novo"]);
  });
});

describe("sugestão de protocolo pelo nome do procedimento", async () => {
  const { sugestaoDeProtocolo } = await import("./aplicacao.js");
  it("intervalos do levantamento", () => {
    expect(sugestaoDeProtocolo("VITAMINA D 600.000 UI")?.intervaloDias).toBe(30);
    expect(sugestaoDeProtocolo("Vitamina B12 (Metilcobalamina) 2500Mcg")?.intervaloDias).toBe(15);
    expect(sugestaoDeProtocolo("Testo Enantato 250 mg")?.intervaloDias).toBe(15);
    expect(sugestaoDeProtocolo("TIRZEPATIDA 20MG")?.intervaloDias).toBe(7);
    expect(sugestaoDeProtocolo("Soroterapia")?.duracaoMinutos).toBe(60);
    expect(sugestaoDeProtocolo("Consulta")).toBeNull();
  });
  it("nomes reais do MedX: implante de testosterona é implante e a grafia \"tirzerpatida\" é reconhecida", () => {
    expect(sugestaoDeProtocolo("IMPLANTE TESTO 75 MG")).toEqual({ sessoes: 1, intervaloDias: 180, duracaoMinutos: 30, tipoAgenda: "Implante Hormonal" });
    expect(sugestaoDeProtocolo("TIRZERPATIDA DOSE")?.intervaloDias).toBe(7);
    expect(sugestaoDeProtocolo("ENANTATO DE TESTOSTERONA")?.intervaloDias).toBe(15);
    expect(sugestaoDeProtocolo("SORO VITAMINA C")?.tipoAgenda).toBe("Soroterapia");
  });
  it("pacotes com o número no nome", () => {
    expect(sugestaoDeProtocolo("PROTOCOLO SEMANAL EMAGRECEDOR  (8 SEMANAS)")).toMatchObject({ sessoes: 8, intervaloDias: 7 });
    expect(sugestaoDeProtocolo("PROTOCOLO QUINZENAL EMAGRECEDOR  (8 SEMANAS)")).toMatchObject({ sessoes: 4, intervaloDias: 14 });
    expect(sugestaoDeProtocolo("KIT PILL FOOD PLUS - 5 APLICAÇÕES")).toMatchObject({ sessoes: 5, intervaloDias: 7 });
    // Sem a palavra semanal/quinzenal, o número de semanas sozinho não decide.
    expect(sugestaoDeProtocolo("ACOMPANHAMENTO 12 SEMANAS")).toBeNull();
    expect(sugestaoDeProtocolo("PROTOCOLO RESTAURADOR IMUNOLOGICO")).toBeNull();
  });
});
