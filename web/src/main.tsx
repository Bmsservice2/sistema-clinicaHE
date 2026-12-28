import { keepPreviousData, QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, ErroApi, NOMES_PERFIL, type Eu } from "./api";
import "./estilo.css";
import "./novo-design-preto-dourado.css";
import { Icone, Marca } from "./icones";
import { Atualizar, BuscaTopo, Novidades, Sino } from "./topo";
import { rotaLiberada } from "./acesso";
import { Avatar } from "./avatar";
import { Ajuda } from "./ajuda/Ajuda";
import { Agenda } from "./pages/Agenda";
import { Aplicacoes } from "./pages/Aplicacoes";
import { Auditoria } from "./pages/Auditoria";
import { EmBreve } from "./pages/EmBreve";
import { Entrar, TrocarSenha } from "./pages/Entrar";
import { Confirmacoes } from "./pages/Confirmacoes";
import { Conversas } from "./pages/Conversas";
import { Direcao } from "./pages/Direcao";
import { Estoque } from "./pages/Estoque";
import { Financeiro } from "./pages/Financeiro";
import { Inicio } from "./pages/Inicio";
import { Integracoes } from "./pages/Integracoes";
import { Objecoes } from "./pages/Objecoes";
import { Reabordagem } from "./pages/Reabordagem";
import { Reativacao } from "./pages/Reativacao";
import { Regras } from "./pages/Regras";
import { Roteiro } from "./pages/Roteiro";
import { Usuarios } from "./pages/Usuarios";
import { Perfil } from "./pages/Perfil";
import { Modulos } from "./pages/Modulos";
import { EmAtualizacao } from "./pages/EmAtualizacao";

interface Menu {
  contadores: Record<string, number>;
  medx: { em: string | null; ok: boolean | null } | null;
}

// placeholderData: ao trocar de dia, filtro ou aba, a tela continua mostrando o conteúdo anterior até
// chegar o novo, em vez de piscar "Carregando…" (que encolhia a página e jogava a rolagem para o topo).
const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, placeholderData: keepPreviousData } } });

function App() {
  const eu = useQuery({
    queryKey: ["eu"],
    queryFn: () => api<Eu>("/api/auth/eu"),
    staleTime: 60_000,
  });
  if (eu.isLoading) return <div className="vazio">Carregando…</div>;
  if (eu.error instanceof ErroApi && eu.error.status === 401) return <Entrar />;
  if (eu.error) return <div className="vazio">Não foi possível falar com o servidor. Tente recarregar.</div>;
  if (eu.data!.trocarSenha) return <TrocarSenha />;
  return <Painel eu={eu.data!} />;
}

const CONFIG: { chave: string; titulo: string; perm: string; icone: string; soAdmin?: boolean }[] = [
  { chave: "modulos", titulo: "Módulos", perm: "integracoes:gerir", icone: "modulos", soAdmin: true },
  { chave: "regras", titulo: "Base de regras", perm: "regras:ler", icone: "regras" },
  { chave: "usuarios", titulo: "Usuários e perfis", perm: "usuarios:gerir", icone: "usuarios" },
  { chave: "auditoria", titulo: "Auditoria", perm: "auditoria:ler", icone: "auditoria" },
];
// Rótulos curtos do menu, como no design da equipe.
const CURTO: Record<string, string> = { confirmacoes: "Confirmações", objecoes: "Objeções", estoque: "Estoque e compras", direcao: "Direção", integracoes: "Integrações" };
function Painel({ eu }: { eu: Eu }) {
  const [aberta, setAberta] = useState(false);
  // Menu lateral recolhido (só os ícones), lembrado neste computador.
  const [recolhido, setRecolhido] = useState(() => localStorage.getItem("menu-recolhido") === "1");
  const alternarMenu = () => {
    localStorage.setItem("menu-recolhido", recolhido ? "0" : "1");
    setRecolhido(!recolhido);
  };
  const [menuUsuario, setMenuUsuario] = useState(false);
  const qcl = useQueryClient();
  const loc = useLocation();
  const navegar = useNavigate();
  const pode = (p: string) => eu.permissoes.includes(p);
  const config = CONFIG.filter((c) => pode(c.perm) && eu.perfil === "admin"); // por enquanto só a conta admin BMS (28/12)
  const souAdmin = eu.perfil === "admin";
  // Módulo desligado: para a equipe, a tela mostra o aviso "Em atualização" no lugar do conteúdo.
  const emAtualizacao = souAdmin ? undefined : eu.telas.find((t) => t.desligada && (loc.pathname === `/${t.chave}` || loc.pathname.startsWith(`/${t.chave}/`)));
  const ativa = (chave: string) => loc.pathname === `/${chave}` || loc.pathname.startsWith(`/${chave}/`);
  const inicial = eu.telas[0] ? `/${eu.telas[0].chave}` : eu.perfil === "admin" ? "/regras" : "/perfil";
  // Rota de tela fora do perfil (ex.: enfermagem abrindo /financeiro pela barra de endereço) cai em "sem acesso".
  // Mesma regra (web/src/acesso.ts) esconde no sino, nas novidades e no roteiro os links que dariam "sem acesso".
  const liberada = (rota: string) => rotaLiberada(eu, rota);
  const temTela = (chave: string) => liberada(`/${chave}`);
  const temConfig = temTela;
  const menu = useQuery({ queryKey: ["menu"], queryFn: () => api<Menu>("/api/menu"), refetchInterval: 30_000 });
  const cont = menu.data?.contadores ?? {};
  const minMedx = menu.data?.medx?.em ? Math.round((Date.now() - new Date(menu.data.medx.em).getTime()) / 60_000) : null;

  const sair = async () => {
    await api("/api/auth/sair", { corpo: {} });
    qcl.clear();
    location.href = "/";
  };

  return (
    <div className={`app ${recolhido ? "menu-recolhido" : ""}`}>
      <div className="barra-movel">
        <button aria-label="Abrir menu" onClick={() => setAberta(true)}>
          <Icone nome="menu" />
        </button>
        <Marca compacta />
        CLÍNICA HE
      </div>
      <nav className={`lateral ${aberta ? "aberta" : ""}`} onClick={() => setAberta(false)}>
        <Marca />
        <div className="lateral-recolher">
          <button type="button" onClick={alternarMenu} aria-label={recolhido ? "Abrir o menu" : "Recolher o menu"} title={recolhido ? "Abrir o menu" : "Recolher o menu"}>
            <Icone nome={recolhido ? "expandir" : "recolher"} tamanho={16} />
            <span>Recolher menu</span>
          </button>
          <Ajuda id="geral.menu-recolher" claro />
        </div>
        <div className="nav-lista">
          {eu.telas.map((t) => (
            <button type="button" key={t.chave} onClick={() => navegar(`/${t.chave}`)} className={`nav-item ${ativa(t.chave) ? "ativo" : ""} ${t.desligada ? (souAdmin ? "desligado" : "atualizando") : ""}`} title={t.desligada ? (souAdmin ? "Módulo desligado: a equipe vê o aviso de atualização" : "Em atualização") : recolhido ? (CURTO[t.chave] ?? t.titulo) : undefined}>
              <Icone nome={t.chave} />
              <span>{CURTO[t.chave] ?? t.titulo}</span>
              {t.desligada ? (souAdmin ? <i className="nav-desligado">desligado</i> : <i className="nav-atualizando" aria-label="Em atualização"><Icone nome="atualizar" tamanho={14} /></i>) : cont[t.chave] ? <i className="nav-contador">{cont[t.chave]}</i> : null}
            </button>
          ))}
          {config.length > 0 && <div className="nav-sep">Configuração</div>}
          {config.map((c) => (
            <button type="button" key={c.chave} onClick={() => navegar(`/${c.chave}`)} className={`nav-item ${ativa(c.chave) ? "ativo" : ""}`} title={recolhido ? c.titulo : undefined}>
              <Icone nome={c.icone} />
              <span>{c.titulo}</span>
            </button>
          ))}
        </div>
        <div className="lateral-cartao">
          <b>{menu.data?.medx ? (menu.data.medx.ok && minMedx != null && minMedx <= 30 ? "MedX sincronizado" : "MedX desatualizado") : "MedX aguardando"}
            <Ajuda id="geral.medx" claro />
          </b>
          <span>{minMedx != null ? (minMedx < 1 ? "agora" : minMedx < 60 ? `há ${minMedx} min` : `há ${Math.round(minMedx / 60)} h`) : "1ª sincronização pendente"}</span>
          {eu.telas.some((t) => t.chave === "agenda") ? (
            <button type="button" className="botao primario" onClick={() => navegar("/agenda")}>
              Ver agenda
            </button>
          ) : (
            <button type="button" className="botao primario" onClick={() => navegar(inicial)}>
              Ver fila
            </button>
          )}
        </div>
        <div className="lateral-usuario">
          <button type="button" className="lateral-perfil" onClick={() => navegar("/perfil")} aria-label="Meu perfil">
            <Avatar eu={eu} />
            <span>
              <b>{eu.nome}</b>
              <small>{NOMES_PERFIL[eu.perfil]}</small>
            </span>
          </button>
          <button className="botao-icone" onClick={sair} aria-label="Sair">
            <Icone nome="sair" tamanho={18} />
          </button>
        </div>
      </nav>
      <main className="conteudo" key={loc.pathname}>
        <header className="barra-topo">
          <BuscaTopo podeBuscar={pode("conversas:ler")} />
          <Ajuda id="geral.busca" />
          <Atualizar rota={loc.pathname} />
          <Novidades key={eu.id} vistaDaConta={eu.novidadeVista} liberada={liberada} />
          <Ajuda id="geral.novidades" />
          <Sino contadores={cont} liberada={liberada} />
          <Ajuda id="geral.avisos" />
          <div className="usuario-topo">
            <button onClick={() => setMenuUsuario(!menuUsuario)} aria-expanded={menuUsuario}>
              <Avatar eu={eu} />
              <span className="usuario-nome">
                <b>{eu.nome.split(" ").slice(0, 2).join(" ")}</b>
                <small>{NOMES_PERFIL[eu.perfil]}</small>
              </span>
              <Icone nome="seta" tamanho={16} />
            </button>
            {menuUsuario && (
              <div className="menu-usuario" onMouseLeave={() => setMenuUsuario(false)}>
                <span className="mudo">{eu.email}</span>
                <button
                  onClick={() => {
                    setMenuUsuario(false);
                    navegar("/perfil");
                  }}
                >
                  Meu perfil
                </button>
                <Link to="/roteiro" onClick={() => setMenuUsuario(false)}>
                  Roteiro de operação
                </Link>
                <button onClick={sair}>Sair</button>
              </div>
            )}
          </div>
        </header>
        {emAtualizacao ? (
          <EmAtualizacao tela={emAtualizacao} />
        ) : (
        <Routes>
          <Route path="/" element={<Navigate to={inicial} replace />} />
          {temTela("inicio") && <Route path="/inicio" element={<Inicio pode={pode} telas={eu.telas.map((t) => t.chave)} />} />}
          {temTela("conversas") && <Route path="/conversas" element={<Conversas pode={pode} />} />}
          {temTela("objecoes") && <Route path="/objecoes" element={<Objecoes pode={pode} />} />}
          {temTela("reabordagem") && <Route path="/reabordagem" element={<Reabordagem pode={pode} />} />}
          {temTela("reativacao") && <Route path="/reativacao" element={<Reativacao />} />}
          {temTela("financeiro") && <Route path="/financeiro" element={<Financeiro pode={pode} />} />}
          {temTela("agenda") && <Route path="/agenda" element={<Agenda pode={pode} />} />}
          {temTela("confirmacoes") && <Route path="/confirmacoes" element={<Confirmacoes pode={pode} />} />}
          {temTela("estoque") && <Route path="/estoque" element={<Estoque pode={pode} />} />}
          {temTela("aplicacoes") && <Route path="/aplicacoes" element={<Aplicacoes pode={pode} />} />}
          {temTela("direcao") && <Route path="/direcao" element={<Direcao />} />}
          <Route path="/roteiro" element={<Roteiro eu={eu} pode={pode} />} />
          {temTela("integracoes") && <Route path="/integracoes" element={<Integracoes pode={pode} souAdmin={eu.perfil === "admin"} />} />}
          {temConfig("regras") && <Route path="/regras" element={<Regras pode={pode} />} />}
          {eu.perfil === "admin" && <Route path="/modulos" element={<Modulos />} />}
          {temConfig("usuarios") && <Route path="/usuarios" element={<Usuarios eu={eu} />} />}
          <Route path="/perfil" element={<Perfil eu={eu} />} />
          {temConfig("auditoria") && <Route path="/auditoria" element={<Auditoria eu={eu} />} />}
          {eu.telas
            .filter((t) => !["integracoes", "inicio", "conversas", "objecoes", "reabordagem", "reativacao", "financeiro", "agenda", "confirmacoes", "estoque", "aplicacoes", "direcao"].includes(t.chave))
            .map((t) => (
              <Route key={t.chave} path={`/${t.chave}`} element={<EmBreve tela={t} />} />
            ))}
          <Route path="*" element={<div className="vazio">Página não encontrada ou sem acesso para o seu perfil.</div>} />
        </Routes>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
