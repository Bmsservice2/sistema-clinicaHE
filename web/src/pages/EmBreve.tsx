// Telas que ainda entram no cronograma (revisão 1): o que chega e quando.
const PLANO: Record<string, { quando: string; entregas: string; resumo: string }> = {
  inicio: { quando: "03/12", entregas: "S1", resumo: "Fila única do dia ordenada por prazo: objeções, sinais, remarcações, casos clínicos, lotes e exceções." },
  conversas: { quando: "04/12", entregas: "S2", resumo: "WhatsApp com classificação da IA, rascunho na voz do Dr. João e aprovação da atendente antes de cada envio." },
  agenda: { quando: "07/12", entregas: "A2", resumo: "Horários livres do MedX, pré-reserva, Pix do sinal com prazo e confirmação automática no MedX." },
  confirmacoes: { quando: "08 e 09/12", entregas: "A3 · A4 · A5 · A6", resumo: "Lote diário de lembretes com o Pix do sinal, remarcação, vaga liberada e lista de espera." },
  objecoes: { quando: "07/12", entregas: "S5", resumo: "Banco de quebra de objeções com curadoria e aprovação do Dr. João." },
  reabordagem: { quando: "07/12", entregas: "S6", resumo: "Cadência por objeção para quem não fechou, com aprovação por envio." },
  reativacao: { quando: "04 e 07/12", entregas: "R1 a R4", resumo: "Lista sem retorno pela API, lote na voz do Dr. João, respostas classificadas e funil medido." },
  aplicacoes: { quando: "10 e 11/12", entregas: "P1 · P2 · P3", resumo: "Programação das sessões na agenda da enfermagem e fila do dia no tablet do posto." },
  estoque: { quando: "04/12", entregas: "E1 a E4", resumo: "Saldo × mínimo × consumo lido do MedX, pedido sugerido e aprovação da Dra. Renata." },
  financeiro: { quando: "09 e 10/12", entregas: "C1 a C5", resumo: "Contas lidas do e-mail, calendário de vencimentos, conciliação do Mercado Pago e lançamento no MedX." },
  direcao: { quando: "11/12", entregas: "S11", resumo: "Medições das três etapas, cada número com a base de cálculo aberta." },
};

export function EmBreve({ tela }: { tela: { chave: string; codigo: string; titulo: string } }) {
  const p = PLANO[tela.chave];
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            {tela.codigo} · {tela.titulo}
          </h1>
          <div className="sub">Em construção</div>
        </div>
      </div>
      <div className="cartao" style={{ maxWidth: 640 }}>
        <h2>
          Chega em homologação em {p?.quando ?? "breve"} <span className="pilula p-azul">{p?.entregas}</span>
        </h2>
        <p style={{ margin: 0 }}>{p?.resumo}</p>
      </div>
    </>
  );
}
