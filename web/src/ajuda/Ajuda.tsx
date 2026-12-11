import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AJUDA, type ChaveAjuda, type TextoAjuda } from "./textos";

/**
 * Ícone "?" de ajuda. Um clique abre um pop-up simples: o que é, para que serve e como usar.
 * Os textos ficam em ajuda/textos (um arquivo por área). REGRA DO PROJETO: todo botão, aba ou
 * funcionalidade nova ganha o seu <Ajuda id="…" /> e o texto é atualizado junto com a mudança.
 * O id é verificado na compilação: um id sem texto não compila.
 */
export function Ajuda({ id, claro = false }: { id: ChaveAjuda; claro?: boolean }) {
  const t: TextoAjuda = AJUDA[id];
  const [aberta, setAberta] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={botao}
        type="button"
        className={`ajuda-botao ${claro ? "claro" : ""} ${aberta ? "aberta" : ""}`}
        aria-label={`Ajuda: ${t.titulo}`}
        aria-expanded={aberta}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setAberta((a) => !a);
        }}
      >
        ?
      </button>
      {aberta && createPortal(<Balao id={id} ancora={botao} fechar={() => setAberta(false)} />, document.body)}
    </>
  );
}

function Balao({ id, ancora, fechar }: { id: ChaveAjuda; ancora: React.RefObject<HTMLButtonElement | null>; fechar: () => void }) {
  const t: TextoAjuda = AJUDA[id];
  const caixa = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<CSSProperties>({ visibility: "hidden" });

  // Posição: embaixo do "?" (ou em cima, se não couber), sempre dentro da tela. No celular, vira folha no rodapé.
  useLayoutEffect(() => {
    const posicionar = () => {
      const a = ancora.current?.getBoundingClientRect();
      const c = caixa.current;
      if (!a || !c) return;
      if (window.innerWidth < 640) return setPos({});
      const larg = c.offsetWidth;
      const alt = c.offsetHeight;
      const left = Math.min(Math.max(12, a.left + a.width / 2 - larg / 2), window.innerWidth - larg - 12);
      const embaixo = a.bottom + 10 + alt < window.innerHeight - 12;
      const top = embaixo ? a.bottom + 10 : Math.max(12, a.top - 10 - alt);
      setPos({ left, top });
    };
    posicionar();
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", posicionar, true);
    return () => {
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", posicionar, true);
    };
  }, [ancora]);

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (caixa.current?.contains(e.target as Node) || ancora.current?.contains(e.target as Node)) return;
      fechar();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [ancora, fechar]);

  return (
    <div ref={caixa} className="ajuda-balao" role="dialog" aria-label={t.titulo} style={pos} onClick={(e) => e.stopPropagation()}>
      <div className="ajuda-cabeca">
        <b>{t.titulo}</b>
        <button type="button" className="ajuda-fechar" aria-label="Fechar ajuda" onClick={fechar}>
          ×
        </button>
      </div>
      <div className="ajuda-rotulo">Para que serve</div>
      <p>{t.paraQue}</p>
      <div className="ajuda-rotulo">Como usar</div>
      {t.comoUsar.length > 1 ? (
        <ol>
          {t.comoUsar.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ol>
      ) : (
        <p>{t.comoUsar[0]}</p>
      )}
      {t.dica && <div className="ajuda-dica">{t.dica}</div>}
    </div>
  );
}
