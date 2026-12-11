import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icone } from "./icones";
import { NOVIDADES } from "./novidades";

/** Fecha o popover ao clicar fora ou apertar Esc. */
function useFecharFora(aberto: boolean, fechar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const clique = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && fechar();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    document.addEventListener("mousedown", clique);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", clique);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto, fechar]);
  return ref;
}

/** O que cada contador do menu significa, para o sino explicar em uma linha. */
const AVISOS: Record<string, { texto: (n: number) => string; tela: string }> = {
  conversas: { texto: (n) => `${n} ${n === 1 ? "conversa aguardando" : "conversas aguardando"} resposta`, tela: "Conversas" },
  agenda: { texto: (n) => `${n} ${n === 1 ? "sinal aguardando" : "sinais aguardando"} pagamento`, tela: "Agenda e sinal" },
  confirmacoes: { texto: (n) => `${n} ${n === 1 ? "item" : "itens"} de confirmação, vaga ou retorno para tratar`, tela: "Confirmações" },
  objecoes: { texto: (n) => `${n} ${n === 1 ? "resposta" : "respostas"} de objeção para aprovar ou revisar`, tela: "Objeções" },
  reabordagem: { texto: (n) => `${n} ${n === 1 ? "envio" : "envios"} de reabordagem para aprovar`, tela: "Reabordagem" },
  aplicacoes: { texto: (n) => `${n} ${n === 1 ? "sessão" : "sessões"} de hoje ou atrasada${n === 1 ? "" : "s"}`, tela: "Aplicações" },
  estoque: { texto: (n) => `${n} ${n === 1 ? "item para repor ou pedido" : "itens para repor ou pedidos"} para aprovar`, tela: "Estoque e compras" },
  financeiro: { texto: (n) => `${n} ${n === 1 ? "conta vence" : "contas vencem"} em até 7 dias`, tela: "Financeiro" },
};

export function Sino({ contadores }: { contadores: Record<string, number> }) {
  const [aberto, setAberto] = useState(false);
  const ref = useFecharFora(aberto, () => setAberto(false));
  const itens = Object.entries(contadores).filter(([, n]) => n > 0);
  const total = itens.reduce((a, [, n]) => a + n, 0);
  return (
    <div className="pop" ref={ref}>
      <button className="sino" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={`Avisos: ${total} itens pedindo ação`} title="Avisos">
        <Icone nome="sino" />
        {total > 0 && <i>{total > 99 ? "99+" : total}</i>}
      </button>
      {aberto && (
        <div className="pop-caixa pop-avisos" role="dialog" aria-label="Avisos">
          <div className="pop-titulo">
            <b>Avisos</b>
            <span className="mudo">atualiza a cada 30 s</span>
          </div>
          {itens.length === 0 ? (
            <div className="vazio">Nada pendente agora. 🎉</div>
          ) : (
            <ul className="pop-lista">
              {itens.map(([chave, n]) => (
                <li key={chave}>
                  <Link to={`/${chave}`} onClick={() => setAberto(false)}>
                    <Icone nome={chave} tamanho={18} />
                    <span>
                      <b>{AVISOS[chave]?.texto(n) ?? `${n} pendente(s)`}</b>
                      <small>{AVISOS[chave]?.tela ?? chave}</small>
                    </span>
                    <i className="nav-contador">{n}</i>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const CHAVE_VISTAS = "he_novidades_vista";
const dataBR = (d: string) => d.split("-").reverse().join("/");

export function Novidades() {
  const [aberto, setAberto] = useState(false);
  const [vista, setVista] = useState(() => localStorage.getItem(CHAVE_VISTAS));
  const ultima = NOVIDADES[0]?.id;
  const naoVistas = vista ? NOVIDADES.findIndex((n) => n.id === vista) : NOVIDADES.length;
  const novas = naoVistas < 0 ? NOVIDADES.length : naoVistas;
  const abrir = () => {
    setAberto(true);
    if (ultima) {
      localStorage.setItem(CHAVE_VISTAS, ultima);
      setVista(ultima);
    }
  };
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aberto]);
  const destaque = new Set(NOVIDADES.slice(0, novas).map((n) => n.id));
  const [primeiraVista] = useState(() => destaque);

  return (
    <>
      <button className="sino" onClick={abrir} aria-label={`Novidades do sistema${novas ? `: ${novas} novas` : ""}`} title="Novidades do sistema">
        <Icone nome="novidades" />
        {novas > 0 && <i>{novas > 9 ? "9+" : novas}</i>}
      </button>
      {aberto && (
        <div className="gaveta-fundo" onClick={() => setAberto(false)}>
          <aside className="gaveta" role="dialog" aria-label="Novidades do sistema" onClick={(e) => e.stopPropagation()}>
            <div className="gaveta-topo">
              <div>
                <h2>Novidades</h2>
                <div className="mudo">O que foi implementado, quando, para que serve e como funciona.</div>
              </div>
              <button className="botao-icone escuro-ic" onClick={() => setAberto(false)} aria-label="Fechar">
                <Icone nome="fechar" />
              </button>
            </div>
            <div className="gaveta-lista">
              {NOVIDADES.map((n) => (
                <article key={n.id} className={`novidade ${primeiraVista.has(n.id) ? "nova" : ""}`}>
                  <div className="novidade-topo">
                    <span className="pilula p-azul">{dataBR(n.data)}</span>
                    {primeiraVista.has(n.id) && <span className="pilula p-laranja">nova</span>}
                  </div>
                  <h3>{n.titulo}</h3>
                  <p>
                    <b>Para que serve:</b> {n.paraQue}
                  </p>
                  <p>
                    <b>Como funciona:</b> {n.comoFunciona}
                  </p>
                  {n.tela && (
                    <Link to={n.tela} onClick={() => setAberto(false)}>
                      Abrir a tela ›
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

/**
 * Atualização disponível: compara a versão deste navegador com /versao.json (gerado a cada build).
 * Confere a cada 2 minutos e ao voltar para a aba; quando muda, mostra o botão "Atualizar".
 */
export function Atualizar() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let parar = false;
    const conferir = async () => {
      try {
        const r = await fetch(`/versao.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { versao } = (await r.json()) as { versao?: string };
        if (!parar && versao && versao !== __VERSAO__) setNova(true);
      } catch {
        /* sem rede: tenta de novo depois */
      }
    };
    conferir();
    const t = setInterval(conferir, 120_000);
    const visivel = () => document.visibilityState === "visible" && conferir();
    document.addEventListener("visibilitychange", visivel);
    return () => {
      parar = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", visivel);
    };
  }, []);
  if (!nova) return null;
  return (
    <button className="botao primario botao-atualizar" onClick={() => location.reload()} title="Há uma versão nova do sistema. Clique para recarregar.">
      <Icone nome="atualizar" tamanho={18} />
      Atualizar
    </button>
  );
}
