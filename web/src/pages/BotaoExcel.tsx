import { useState } from "react";
import { Ajuda } from "../ajuda/Ajuda";
import type { ChaveAjuda } from "../ajuda/textos";
import { Icone } from "../icones";
import { baixarTabela, type ColunaPlanilha, type LinhaTotal } from "./baixarExcel";

/**
 * Ícone "Excel" ao lado do título de uma tabela grande da tela (Contas a pagar, Quem deve, Estoque, Pedidos,
 * Tratamentos e, desde 30/12, as tabelas menores do Financeiro): baixa uma planilha com TODAS as linhas da lista com o filtro de agora (não só as que aparecem antes
 * do "Ver mais"). A planilha é montada no navegador (o ExcelJS só carrega no clique). O "?" vem junto.
 */
export function BotaoExcel({
  titulo,
  sub,
  ajuda,
  claro = false,
  montar,
}: {
  titulo: string;
  sub?: string;
  ajuda: ChaveAjuda;
  /** "?" claro, para os blocos de fundo escuro (ex.: Conciliação Mercado Pago). */
  claro?: boolean;
  /** Colunas e linhas (texto igual ao da tela). Sem linhas, o botão fica desligado. */
  montar: () => { colunas: ColunaPlanilha[]; linhas: (string | number | null | undefined)[][]; totais?: LinhaTotal[] };
}) {
  const [baixando, setBaixando] = useState(false);
  const { linhas } = montar();
  return (
    <span className="botao-excel-grupo">
      <button
        type="button"
        className="botao botao-excel"
        disabled={baixando || linhas.length === 0}
        aria-label={`Baixar em Excel: ${titulo}`}
        title="Baixar esta lista em Excel"
        onClick={async (e) => {
          e.stopPropagation();
          setBaixando(true);
          try {
            const m = montar();
            await baixarTabela(titulo, m.colunas, m.linhas, sub, m.totais);
          } catch (err) {
            window.alert(`Não deu para gerar a planilha: ${(err as Error).message}`);
          } finally {
            setBaixando(false);
          }
        }}
      >
        <Icone nome="baixar" tamanho={18} />
        {baixando ? "Gerando…" : "Excel"}
      </button>
      <Ajuda id={ajuda} claro={claro} />
    </span>
  );
}
