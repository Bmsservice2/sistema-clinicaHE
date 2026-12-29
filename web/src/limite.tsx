import { useEffect, useState } from "react";
import { Ajuda } from "./ajuda/Ajuda";

/**
 * Lista longa: mostra só os primeiros `n` e um botão "Ver tudo". Volta ao resumo quando `chave` muda (ex.: o filtro).
 * `expandido` é verdadeiro quando a lista inteira está à vista: quem usa põe a lista numa área com altura máxima e
 * barra de rolagem (classe `rolagem-lista`), para a página não crescer sem fim (pedido do diretor, 29/12).
 */
export function useLimite<T>(lista: T[], n: number, chave?: unknown) {
  const [tudo, setTudo] = useState(false);
  useEffect(() => setTudo(false), [chave]);
  const visiveis = tudo ? lista : lista.slice(0, n);
  const botao =
    lista.length > n ? (
      <div className="ver-tudo">
        <button type="button" className="botao" onClick={() => setTudo(!tudo)}>
          {tudo ? "Mostrar menos" : `Ver tudo (${lista.length})`}
        </button>
        <Ajuda id="geral.ver-tudo" />
      </div>
    ) : null;
  return { visiveis, botao, expandido: tudo && lista.length > n };
}
