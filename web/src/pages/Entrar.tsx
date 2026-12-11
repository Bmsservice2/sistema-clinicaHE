import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api } from "../api";

type Etapa = "senha" | "configurar_2fa" | "verificar_2fa" | "pronto";

export function Entrar() {
  const qc = useQueryClient();
  const [etapa, setEtapa] = useState<Etapa>("senha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [codigo, setCodigo] = useState("");
  const [lembrar, setLembrar] = useState(true);
  const [qr, setQr] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    try {
      if (etapa === "senha") {
        const r = await api<{ etapa: Etapa }>("/api/auth/entrar", { corpo: { email, senha } });
        // "pronto": 2FA desligado na fase de testes ou navegador já lembrado.
        if (r.etapa === "pronto") return void (await qc.invalidateQueries({ queryKey: ["eu"] }));
        if (r.etapa === "configurar_2fa") setQr((await api<{ qrCode: string }>("/api/auth/2fa/configurar", { corpo: {} })).qrCode);
        setEtapa(r.etapa);
      } else {
        await api("/api/auth/2fa/verificar", { corpo: { codigo, lembrar } });
        await qc.invalidateQueries({ queryKey: ["eu"] });
      }
    } catch (x) {
      setErro((x as Error).message);
      setCodigo("");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="tela-entrada">
      <form className="caixa-entrada" onSubmit={enviar}>
        <img className="logo-entrada" src="/logo-clinica-he.png" alt="Clínica HE · Instituto de metabologia, performance humana e medicina integrativa" width="295" height="313" />
        <h1>Painel central</h1>
        {etapa === "senha" && (
          <>
            <p className="sub">Entre com seu e-mail e senha.</p>
            <div className="campo">
              <label htmlFor="email">E-mail</label>
              <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </div>
            <div className="campo">
              <label htmlFor="senha">Senha</label>
              <input id="senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
            </div>
          </>
        )}
        {etapa === "configurar_2fa" && (
          <>
            <p className="sub">Primeiro acesso: ative a verificação em duas etapas. Abra o Google Authenticator (ou similar), leia o código abaixo e digite os 6 números.</p>
            {qr && <img className="qr" src={qr} width={200} height={200} alt="QR Code para o aplicativo autenticador" />}
          </>
        )}
        {etapa === "verificar_2fa" && <p className="sub">Digite o código de 6 números do seu aplicativo autenticador.</p>}
        {etapa !== "senha" && (
          <div className="campo">
            <label htmlFor="codigo">Código</label>
            <input
              id="codigo"
              className="codigo-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              autoFocus
              required
            />
          </div>
        )}
        {etapa !== "senha" && (
          <label className="lembrar" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, fontSize: 14 }}>
            <input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />
            Lembrar este navegador por 30 dias (não use em computador compartilhado)
          </label>
        )}
        {erro && <div className="aviso erro" style={{ marginBottom: 12 }}>{erro}</div>}
        <button className="botao primario grande" disabled={ocupado}>
          {ocupado ? "Conferindo…" : etapa === "senha" ? "Entrar" : "Confirmar"}
        </button>
      </form>
    </div>
  );
}

export function TrocarSenha() {
  const qc = useQueryClient();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (nova !== conf) return setErro("As duas senhas novas não conferem.");
    try {
      await api("/api/auth/senha", { corpo: { atual, nova } });
      await qc.invalidateQueries({ queryKey: ["eu"] });
    } catch (x) {
      setErro((x as Error).message);
    }
  };

  return (
    <div className="tela-entrada">
      <form className="caixa-entrada" onSubmit={enviar}>
        <img className="logo-entrada" src="/logo-clinica-he.png" alt="Clínica HE · Instituto de metabologia, performance humana e medicina integrativa" width="295" height="313" />
        <h1>Crie sua senha</h1>
        <p className="sub">Troque a senha temporária. Use pelo menos 10 caracteres, com letras e números.</p>
        <div className="campo">
          <label htmlFor="atual">Senha temporária</label>
          <input id="atual" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} required />
        </div>
        <div className="campo">
          <label htmlFor="nova">Nova senha</label>
          <input id="nova" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} required />
        </div>
        <div className="campo">
          <label htmlFor="conf">Repita a nova senha</label>
          <input id="conf" type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} required />
        </div>
        {erro && <div className="aviso erro" style={{ marginBottom: 12 }}>{erro}</div>}
        <button className="botao primario grande">Salvar e entrar</button>
      </form>
    </div>
  );
}
