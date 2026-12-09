import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { StrictMode, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { api, ErroApi, NOMES_PERFIL, type Eu } from "./api";
import "./estilo.css";
import { Icone, Marca } from "./icones";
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

interface Menu {
  contadores: Record<string, number>;
  medx: { em: string | null; ok: boolean | null } | null;
}

const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } } });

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

const CONFIG: { chave: string; titulo: string; perm: string; icone: string }[] = [
  { chave: "regras", titulo: "Base de regras", perm: "regras:ler", icone: "regras" },
  { chave: "usuarios", titulo: "Usuários e perfis", perm: "usuarios:gerir", icone: "usuarios" },
  { chave: "auditoria", titulo: "Auditoria", perm: "auditoria:ler", icone: "auditoria" },
];
// Rótulos curtos do menu, como no design da equipe.
const CURTO: Record<string, string> = { confirmacoes: "Confirmações", objecoes: "Objeções", estoque: "Estoque e compras", direcao: "Direção", integracoes: "Integrações" };
const iniciais = (n: string) =>
  n
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p) && !/^(dr|dra)\.?$/i.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

function Painel({ eu }: { eu: Eu }) {
  const [aberta, setAberta] = useState(false);
  const [menuUsuario, setMenuUsuario] = useState(false);
  const [busca, setBusca] = useState("");
  const qcl = useQueryClient();
  const loc = useLocation();
  const navegar = useNavigate();
  const pode = (p: string) => eu.permissoes.includes(p);
  const inicial = eu.telas[0] ? `/${eu.telas[0].chave}` : "/regras";
  const menu = useQuery({ queryKey: ["menu"], queryFn: () => api<Menu>("/api/menu"), refetchInterval: 30_000 });
  const cont = menu.data?.contadores ?? {};
  const totalAvisos = Object.values(cont).reduce((a, b) => a + b, 0);
  const minMedx = menu.data?.medx?.em ? Math.round((Date.now() - new Date(menu.data.medx.em).getTime()) / 60_000) : null;

  const sair = async () => {
    await api("/api/auth/sair", { corpo: {} });
    qcl.clear();
    location.href = "/";
  };
  const buscar = (e: FormEvent) => {
    e.preventDefault();
    if (busca.trim()) navegar(`/conversas?b=${encodeURIComponent(busca.trim())}`);
  };

  return (
    <div className="app">
      <div className="barra-movel">
        <button aria-label="Abrir menu" onClick={() => setAberta(true)}>
          <Icone nome="menu" />
        </button>
        <Marca compacta />
        Clínica HE
      </div>
      <nav className={`lateral ${aberta ? "aberta" : ""}`} onClick={() => setAberta(false)}>
        <Marca />
        <div className="nav-lista">
          {eu.telas.map((t) => (
            <NavLink key={t.chave} to={`/${t.chave}`} className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`} title={`${t.codigo} · ${t.titulo}`}>
              <Icone nome={t.chave} />
              <span>{CURTO[t.chave] ?? t.titulo}</span>
              {cont[t.chave] ? <i className="nav-contador">{cont[t.chave]}</i> : null}
            </NavLink>
          ))}
          {CONFIG.some((c) => pode(c.perm)) && <div className="nav-sep">Configuração</div>}
          {CONFIG.filter((c) => pode(c.perm)).map((c) => (
            <NavLink key={c.chave} to={`/${c.chave}`} className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`}>
              <Icone nome={c.icone} />
              <span>{c.titulo}</span>
            </NavLink>
          ))}
        </div>
        <div className="lateral-cartao">
          <b>{menu.data?.medx ? (menu.data.medx.ok && minMedx != null && minMedx <= 30 ? "MedX sincronizado" : "MedX desatualizado") : "MedX aguardando"}</b>
          <span>{minMedx != null ? (minMedx < 1 ? "agora" : minMedx < 60 ? `há ${minMedx} min` : `há ${Math.round(minMedx / 60)} h`) : "1ª sincronização pendente"}</span>
          {eu.telas.some((t) => t.chave === "agenda") ? (
            <Link className="botao primario" to="/agenda">
              Ver agenda
            </Link>
          ) : (
            <Link className="botao primario" to={inicial}>
              Ver fila
            </Link>
          )}
        </div>
        <div className="lateral-usuario">
          <span className="avatar">{iniciais(eu.nome)}</span>
          <span>
            <b>{eu.nome}</b>
            <small>{NOMES_PERFIL[eu.perfil]}</small>
          </span>
          <button className="botao-icone" onClick={sair} aria-label="Sair" title="Sair">
            <Icone nome="sair" tamanho={18} />
          </button>
        </div>
      </nav>
      <main className="conteudo" key={loc.pathname}>
        <header className="barra-topo">
          <form className="busca-topo" onSubmit={buscar} role="search">
            <input placeholder="Buscar conversa (nome ou telefone)…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar conversa por nome ou telefone" />
            <button aria-label="Buscar">
              <Icone nome="busca" tamanho={18} />
            </button>
          </form>
          <Link className="sino" to={inicial} aria-label={`${totalAvisos} itens pedindo ação`}>
            <Icone nome="sino" />
            {totalAvisos > 0 && <i>{totalAvisos > 99 ? "99+" : totalAvisos}</i>}
          </Link>
          <div className="usuario-topo">
            <button onClick={() => setMenuUsuario(!menuUsuario)} aria-expanded={menuUsuario}>
              <span className="avatar">{iniciais(eu.nome)}</span>
              <span className="usuario-nome">
                <b>{eu.nome.split(" ").slice(0, 2).join(" ")}</b>
                <small>{NOMES_PERFIL[eu.perfil]}</small>
              </span>
              <Icone nome="seta" tamanho={16} />
            </button>
            {menuUsuario && (
              <div className="menu-usuario" onMouseLeave={() => setMenuUsuario(false)}>
                <span className="mudo">{eu.email}</span>
                <Link to="/roteiro" onClick={() => setMenuUsuario(false)}>
                  Roteiro de operação
                </Link>
                <button onClick={sair}>Sair</button>
              </div>
            )}
          </div>
        </header>
        <Routes>
          <Route path="/" element={<Navigate to={inicial} replace />} />
          <Route path="/inicio" element={<Inicio pode={pode} telas={eu.telas.map((t) => t.chave)} />} />
          <Route path="/conversas" element={<Conversas pode={pode} />} />
          <Route path="/objecoes" element={<Objecoes pode={pode} />} />
          <Route path="/reabordagem" element={<Reabordagem pode={pode} />} />
          <Route path="/reativacao" element={<Reativacao />} />
          <Route path="/financeiro" element={<Financeiro pode={pode} />} />
          <Route path="/agenda" element={<Agenda pode={pode} />} />
          <Route path="/confirmacoes" element={<Confirmacoes pode={pode} />} />
          <Route path="/estoque" element={<Estoque pode={pode} />} />
          <Route path="/aplicacoes" element={<Aplicacoes pode={pode} />} />
          <Route path="/direcao" element={<Direcao />} />
          <Route path="/roteiro" element={<Roteiro eu={eu} pode={pode} />} />
          <Route path="/integracoes" element={<Integracoes pode={pode} />} />
          <Route path="/regras" element={<Regras pode={pode} />} />
          <Route path="/usuarios" element={<Usuarios eu={eu} />} />
          <Route path="/auditoria" element={<Auditoria />} />
          {eu.telas
            .filter((t) => !["integracoes", "inicio", "conversas", "objecoes", "reabordagem", "reativacao", "financeiro", "agenda", "confirmacoes", "estoque", "aplicacoes", "direcao"].includes(t.chave))
            .map((t) => (
              <Route key={t.chave} path={`/${t.chave}`} element={<EmBreve tela={t} />} />
            ))}
          <Route path="*" element={<div className="vazio">Página não encontrada ou sem acesso para o seu perfil.</div>} />
        </Routes>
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
