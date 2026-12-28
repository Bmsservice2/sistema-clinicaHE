import type { ReactNode } from "react";
import type { ChaveAjuda } from "../ajuda/textos";
import { Suspenso, clicavel, useMenu } from "./FinanceiroDetalhe";

/**
 * Quadrados (`.kpi`) de Aplicações e Estoque que abrem o mesmo menu suspenso do Financeiro, com a lista do que
 * forma o número. Usa só os dados que a tela já carregou (nenhuma rota nova): o total do rodapé é o número do quadrado.
 */

export { clicavel, useMenu };

export interface Coluna<T> {
  t: string;
  v: (x: T) => ReactNode;
  num?: boolean;
}

export function MenuLista<T>({
  ancora,
  titulo,
  sub,
  ajuda,
  fechar,
  linhas,
  colunas,
  chave,
  total,
  rotuloTotal,
  vazio = "Nada por aqui.",
  abrir,
  rotuloAbrir = "Ver",
  verTudo,
}: {
  ancora: HTMLElement;
  titulo: string;
  sub?: ReactNode;
  ajuda: ChaveAjuda;
  fechar: () => void;
  linhas: T[];
  colunas: Coluna<T>[];
  chave: (x: T) => string | number;
  /** O número do quadrado (quando é soma, não contagem de linhas). Sem ele, conta as linhas. */
  total?: number;
  rotuloTotal: (n: number) => string;
  vazio?: string;
  /** Botão em cada linha que leva ao item (fecha o menu antes). */
  abrir?: (x: T) => void;
  rotuloAbrir?: string;
  /** Botão do rodapé que leva à aba / ao filtro com a lista completa. */
  verTudo?: { rotulo: string; fazer: () => void };
}) {
  const n = total ?? linhas.length;
  const rodape = (
    <div className="suspenso-rodape-linha">
      <div className="suspenso-totais">
        <div className="forte">
          <span>Total</span>
          <b>{rotuloTotal(n)}</b>
        </div>
      </div>
      {verTudo && (
        <button
          type="button"
          className="botao primario"
          onClick={() => {
            fechar();
            verTudo.fazer();
          }}
        >
          {verTudo.rotulo}
        </button>
      )}
    </div>
  );
  return (
    <Suspenso ancora={ancora} titulo={titulo} sub={sub} ajuda={ajuda} fechar={fechar} rodape={rodape}>
      {linhas.length === 0 ? (
        <div className="vazio">{vazio}</div>
      ) : (
        <div className="rolagem suspenso-tabela">
          <table className="tabela">
            <thead>
              <tr>
                {colunas.map((c) => (
                  <th key={c.t} className={c.num ? "num" : ""}>
                    {c.t}
                  </th>
                ))}
                {abrir && <th />}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={chave(l)}>
                  {colunas.map((c) => (
                    <td key={c.t} className={c.num ? "num" : ""}>
                      {c.v(l)}
                    </td>
                  ))}
                  {abrir && (
                    <td className="num">
                      <button
                        type="button"
                        className="link-botao"
                        onClick={() => {
                          fechar();
                          abrir(l);
                        }}
                      >
                        {rotuloAbrir}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Suspenso>
  );
}

/** Rola a tela até o elemento (depois que a aba / o filtro renderizou). */
export function rolarAte(id: string) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (el) {
      el.style.scrollMarginTop = "88px";
      el.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, 120);
}
