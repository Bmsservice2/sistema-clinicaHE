import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { api, ErroApi, NOMES_PERFIL, type Eu } from "./api";
import "./estilo.css";
import { Agenda } from "./pages/Agenda";
import { Auditoria } from "./pages/Auditoria";
import { EmBreve } from "./pages/EmBreve";
import { Entrar, TrocarSenha } from "./pages/Entrar";
import { Conversas } from "./pages/Conversas";
import { Financeiro } from "./pages/Financeiro";
import { Inicio } from "./pages/Inicio";
import { Integracoes } from "./pages/Integracoes";
import { Objecoes } from "./pages/Objecoes";
import { Reabordagem } from "./pages/Reabordagem";
import { Reativacao } from "./pages/Reativacao";
import { Regras } from "./pages/Regras";
import { Usuarios } from "./pages/Usuarios";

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

function Painel({ eu }: { eu: Eu }) {
  const [aberta, setAberta] = useState(false);
  const qcl = useQueryClient();
  const loc = useLocation();
  const pode = (p: string) => eu.permissoes.includes(p);
  const inicial = eu.telas[0] ? `/${eu.telas[0].chave}` : "/regras";

  const sair = async () => {
    await api("/api/auth/sair", { corpo: {} });
    qcl.clear();
    location.href = "/";
  };

  return (
    <div className="app">
      <div className="barra-movel">
        <button aria-label="Abrir menu" onClick={() => setAberta(true)}>☰</button>
        Painel Clínica HE
      </div>
      <nav className={`lateral ${aberta ? "aberta" : ""}`} onClick={() => setAberta(false)}>
        <div className="marca">
          <div>
            Clínica HE<span>Painel central</span>
          </div>
        </div>
        {eu.telas.map((t) => (
          <NavLink key={t.chave} to={`/${t.chave}`} className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`}>
            <small>{t.codigo}</small>
            {t.titulo}
          </NavLink>
        ))}
        {(pode("regras:ler") || pode("usuarios:gerir") || pode("auditoria:ler")) && <div className="nav-sep">Configuração</div>}
        {pode("regras:ler") && (
          <NavLink to="/regras" className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`}>
            <small>B10</small>Base de regras
          </NavLink>
        )}
        {pode("usuarios:gerir") && (
          <NavLink to="/usuarios" className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`}>
            <small>B3</small>Usuários e perfis
          </NavLink>
        )}
        {pode("auditoria:ler") && (
          <NavLink to="/auditoria" className={({ isActive }) => `nav-item ${isActive ? "ativo" : ""}`}>
            <small>B4</small>Auditoria
          </NavLink>
        )}
        <div className="rodape">
          <div style={{ color: "#fff", fontWeight: 600 }}>{eu.nome}</div>
          <div>{NOMES_PERFIL[eu.perfil]}</div>
          <button className="botao" style={{ marginTop: 10, width: "100%" }} onClick={sair}>
            Sair
          </button>
        </div>
      </nav>
      <main className="conteudo" key={loc.pathname}>
        <Routes>
          <Route path="/" element={<Navigate to={inicial} replace />} />
          <Route path="/inicio" element={<Inicio pode={pode} telas={eu.telas.map((t) => t.chave)} />} />
          <Route path="/conversas" element={<Conversas pode={pode} />} />
          <Route path="/objecoes" element={<Objecoes pode={pode} />} />
          <Route path="/reabordagem" element={<Reabordagem pode={pode} />} />
          <Route path="/reativacao" element={<Reativacao />} />
          <Route path="/financeiro" element={<Financeiro pode={pode} />} />
          <Route path="/agenda" element={<Agenda pode={pode} />} />
          <Route path="/integracoes" element={<Integracoes pode={pode} />} />
          <Route path="/regras" element={<Regras pode={pode} />} />
          <Route path="/usuarios" element={<Usuarios eu={eu} />} />
          <Route path="/auditoria" element={<Auditoria />} />
          {eu.telas
            .filter((t) => !["integracoes", "inicio", "conversas", "objecoes", "reabordagem", "reativacao", "financeiro", "agenda"].includes(t.chave))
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
