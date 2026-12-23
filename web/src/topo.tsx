import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as TeclaReact } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Icone } from "./icones";
import { api } from "./api";
import { NOVIDADES } from "./novidades";
import { Ajuda } from "./ajuda/Ajuda";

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

export function Sino({ contadores, liberada }: { contadores: Record<string, number>; liberada: (rota: string) => boolean }) {
  const [aberto, setAberto] = useState(false);
  const ref = useFecharFora(aberto, () => setAberto(false));
  // Só avisos de telas que o perfil abre (o link de cada aviso leva à tela).
  const itens = Object.entries(contadores).filter(([chave, n]) => n > 0 && liberada(`/${chave}`));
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

const dataBR = (d: string) => d.split("-").reverse().join("/");

/** O que já foi visto fica gravado na conta (no servidor): cada conta tem o seu, em qualquer aparelho. */
export function Novidades({ vistaDaConta, liberada }: { vistaDaConta: string | null; liberada: (rota: string) => boolean }) {
  const [aberto, setAberto] = useState(false);
  const [vista, setVista] = useState(vistaDaConta);
  const ultima = NOVIDADES[0]?.id;
  const naoVistas = vista ? NOVIDADES.findIndex((n) => n.id === vista) : NOVIDADES.length;
  const novas = naoVistas < 0 ? NOVIDADES.length : naoVistas;
  const abrir = () => {
    setAberto(true);
    if (ultima && ultima !== vista) {
      setVista(ultima);
      void api("/api/auth/novidades", { metodo: "PUT", corpo: { vista: ultima } }).catch(() => {});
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
                  {n.tela && liberada(n.tela) && (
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
 * Confere a cada 60 s, ao voltar para a aba/janela e ao trocar de tela; quando muda, mostra o botão
 * "Atualizar" no topo e um aviso no rodapé da tela.
 */
export function Atualizar({ rota }: { rota: string }) {
  const [nova, setNova] = useState(false);
  const [aviso, setAviso] = useState(true);
  const conferir = useRef<() => Promise<void> | void>(() => {});
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let parar = false;
    conferir.current = async () => {
      try {
        const r = await fetch(`/versao.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { versao } = (await r.json()) as { versao?: string };
        if (!parar && versao && versao !== __VERSAO__) setNova(true);
      } catch {
        /* sem rede: tenta de novo depois */
      }
    };
    void conferir.current();
    const t = setInterval(() => void conferir.current(), 60_000);
    const voltar = () => {
      if (document.visibilityState === "visible") void conferir.current();
    };
    document.addEventListener("visibilitychange", voltar);
    window.addEventListener("focus", voltar);
    window.addEventListener("online", voltar);
    return () => {
      parar = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", voltar);
      window.removeEventListener("focus", voltar);
      window.removeEventListener("online", voltar);
    };
  }, []);
  useEffect(() => {
    conferir.current();
  }, [rota]);
  if (!nova) return null;
  const recarregar = () => location.reload();
  return (
    <>
      <button className="botao primario botao-atualizar" onClick={recarregar} title="Há uma versão nova do sistema. Clique para recarregar.">
        <Icone nome="atualizar" tamanho={18} />
        Atualizar
      </button>
      {aviso && (
        <div className="aviso-versao" role="status">
          <Icone nome="novidades" tamanho={18} />
          <span>
            <b>Nova versão do sistema disponível.</b> Clique em Atualizar para receber as melhorias (nada do que foi salvo se perde).
          </span>
          <button className="botao primario" onClick={recarregar}>
            <Icone nome="atualizar" tamanho={16} />
            Atualizar
          </button>
          <Ajuda id="geral.atualizar" />
          <button className="botao-icone" onClick={() => setAviso(false)} aria-label="Fechar aviso" title="Depois">
            <Icone nome="fechar" tamanho={16} />
          </button>
        </div>
      )}
    </>
  );
}

interface Achado {
  id: string;
  nome: string;
  telefone: string;
  status: string;
  parecido: boolean;
}

/**
 * Busca de conversa do topo. Enquanto você digita, mostra a lista do que achou, sem ligar para
 * acento nem para pequenos erros de letra; os nomes parecidos vêm marcados para você escolher.
 */
export function BuscaTopo({ podeBuscar }: { podeBuscar: boolean }) {
  const navegar = useNavigate();
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const [aberto, setAberto] = useState(false);
  const [marcado, setMarcado] = useState(0);
  const ref = useFecharFora(aberto, () => setAberto(false));
  useEffect(() => {
    const t = setTimeout(() => setTermo(texto.trim()), 250);
    return () => clearTimeout(t);
  }, [texto]);
  useEffect(() => setMarcado(0), [termo]);
  const q = useQuery({
    queryKey: ["busca-topo", termo],
    queryFn: () => api<Achado[]>(`/api/conversas?estado=todas&busca=${encodeURIComponent(termo)}`),
    enabled: podeBuscar && termo.length >= 2,
    staleTime: 10_000,
  });
  const achados = (q.data ?? []).slice(0, 8);
  const exatos = achados.filter((a) => !a.parecido).length;
  const verTodos = () => {
    setAberto(false);
    if (texto.trim()) navegar(`/conversas?b=${encodeURIComponent(texto.trim())}`);
  };
  const abrir = (a: Achado) => {
    setAberto(false);
    setTexto("");
    navegar(`/conversas?c=${a.id}`);
  };
  const tecla = (e: TeclaReact<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAberto(true); setMarcado((m) => Math.min(m + 1, achados.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(m - 1, 0)); }
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (aberto && achados[marcado] && termo === texto.trim()) abrir(achados[marcado]!);
    else verTodos();
  };
  const mostrar = aberto && podeBuscar && termo.length >= 2;
  return (
    <div className="busca-topo-area" ref={ref}>
      <form className="busca-topo" onSubmit={enviar} role="search">
        <input
          placeholder="Buscar conversa (nome ou telefone)…"
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setAberto(true); }}
          onFocus={() => setAberto(true)}
          onKeyDown={tecla}
          aria-label="Buscar conversa por nome ou telefone"
          aria-expanded={mostrar}
          aria-controls="busca-topo-lista"
          autoComplete="off"
        />
        <button aria-label="Buscar">
          <Icone nome="busca" tamanho={18} />
        </button>
      </form>
      {mostrar && (
        <div className="pop-caixa busca-pop" id="busca-topo-lista" role="listbox">
          {q.isFetching && !q.data ? (
            <div className="mudo busca-pop-aviso">Procurando…</div>
          ) : q.error ? (
            <div className="mudo busca-pop-aviso">{(q.error as Error).message}</div>
          ) : achados.length === 0 ? (
            <div className="mudo busca-pop-aviso">Nenhuma conversa parecida com “{termo}”.</div>
          ) : (
            <>
              {exatos === 0 && <div className="mudo busca-pop-aviso">Não achamos “{termo}” exatamente. Veja os nomes parecidos:</div>}
              {achados.map((a, i) => (
                <Fragment key={a.id}>
                  {exatos > 0 && i === exatos && <div className="busca-pop-secao">Nomes parecidos</div>}
                  <button type="button" role="option" aria-selected={i === marcado} className={`busca-pop-item ${i === marcado ? "marcado" : ""}`} onMouseEnter={() => setMarcado(i)} onClick={() => abrir(a)}>
                    <b>{a.nome}</b>
                    <span className="mudo">
                      {a.telefone}
                      {a.status === "encerrada" ? " · encerrada" : ""}
                    </span>
                    {a.parecido && <span className="pilula p-amarelo">parecido</span>}
                  </button>
                </Fragment>
              ))}
              <button type="button" className="link busca-pop-todos" onClick={verTodos}>
                Ver todas na tela Conversas
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
