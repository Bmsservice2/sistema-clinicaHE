import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { api, dataHora, NOMES_PERFIL, type Eu } from "../api";
import { Avatar } from "../avatar";
import { Ajuda } from "../ajuda/Ajuda";

/** Reduz a imagem escolhida para um quadrado de 256 px (recorte central), em JPEG. */
async function reduzir(arquivo: File): Promise<string> {
  // Lido como data: (a política de segurança do painel não aceita blob: em imagens).
  const url = await new Promise<string>((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => falha(new Error("Não consegui ler o arquivo."));
    r.readAsDataURL(arquivo);
  });
  {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error("Não consegui abrir esta imagem."));
      i.src = url;
    });
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    c.getContext("2d")!.drawImage(
      img,
      (img.naturalWidth - lado) / 2,
      (img.naturalHeight - lado) / 2,
      lado,
      lado,
      0,
      0,
      256,
      256,
    );
    return c.toDataURL("image/jpeg", 0.86);
  }
}

function TrocarSenha() {
  const [f, setF] = useState({ atual: "", nova: "", repetir: "" });
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (f.nova !== f.repetir)
      return setMsg({
        ok: false,
        texto: "A nova senha e a repetição não são iguais.",
      });
    setEnviando(true);
    try {
      await api("/api/auth/senha", { corpo: { atual: f.atual, nova: f.nova } });
      setF({ atual: "", nova: "", repetir: "" });
      setMsg({
        ok: true,
        texto:
          "Senha trocada. Os outros aparelhos em que você estava conectado foram desconectados.",
      });
    } catch (er) {
      setMsg({ ok: false, texto: (er as Error).message });
    } finally {
      setEnviando(false);
    }
  };
  return (
    <form className="cartao" onSubmit={enviar}>
      <h2>
        Trocar senha <Ajuda id="geral.perfil.senha" />
      </h2>
      {msg && (
        <div
          className={`aviso ${msg.ok ? "ok" : "erro"}`}
          style={{ marginBottom: 12 }}
        >
          {msg.texto}
        </div>
      )}
      <div className="campo">
        <label htmlFor="s-atual">Senha atual</label>
        <input
          id="s-atual"
          type="password"
          autoComplete="current-password"
          value={f.atual}
          onChange={(e) => setF({ ...f, atual: e.target.value })}
          required
        />
      </div>
      <div className="campo">
        <label htmlFor="s-nova">Nova senha</label>
        <input
          id="s-nova"
          type="password"
          autoComplete="new-password"
          minLength={10}
          value={f.nova}
          onChange={(e) => setF({ ...f, nova: e.target.value })}
          required
        />
      </div>
      <div className="campo">
        <label htmlFor="s-repetir">Repita a nova senha</label>
        <input
          id="s-repetir"
          type="password"
          autoComplete="new-password"
          minLength={10}
          value={f.repetir}
          onChange={(e) => setF({ ...f, repetir: e.target.value })}
          required
        />
      </div>
      <p className="mudo" style={{ fontSize: 13, marginTop: 0 }}>
        Pelo menos 10 caracteres, com letras e números.
      </p>
      <button className="botao primario" disabled={enviando}>
        {enviando ? "Trocando…" : "Trocar senha"}
      </button>
    </form>
  );
}

export function Perfil({ eu }: { eu: Eu }) {
  const qc = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const gravar = async (foto: string | null) => {
    setSalvando(true);
    setErro(null);
    try {
      await api("/api/auth/foto", { metodo: "PUT", corpo: { foto } });
      await qc.invalidateQueries({ queryKey: ["eu"] });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };
  const escolher = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/"))
      return setErro("Escolha um arquivo de imagem (JPG, PNG ou WebP).");
    try {
      await gravar(await reduzir(f));
    } catch (er) {
      setErro((er as Error).message);
    }
  };

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Meu <span className="sem-quebra">perfil <Ajuda id="geral.perfil" /></span>
          </h1>
          <div className="sub">Sua foto e as informações da sua conta.</div>
        </div>
      </div>
      {erro && (
        <div className="aviso erro" style={{ marginBottom: 14 }}>
          {erro}
        </div>
      )}

      <div className="grade g-larga">
        <div className="cartao">
          <h2>
            Informações da conta <Ajuda id="geral.perfil.info" />
          </h2>
          <dl className="perfil-dados">
            <dt>Nome</dt>
            <dd>{eu.nome}</dd>
            <dt>E-mail</dt>
            <dd>{eu.email}</dd>
            <dt>Perfil</dt>
            <dd>{NOMES_PERFIL[eu.perfil]}</dd>
            <dt>Verificação em 2 etapas</dt>
            <dd>{eu.totpAtivo ? "Ativa" : "Não ativada"}</dd>
            <dt>Último acesso</dt>
            <dd>{dataHora(eu.ultimoAcesso)}</dd>
            <dt>Conta criada em</dt>
            <dd>{dataHora(eu.criadoEm)}</dd>
            {eu.recebeCasosClinicos && (
              <>
                <dt>Casos clínicos</dt>
                <dd>Recebe os casos encaminhados pela IA</dd>
              </>
            )}
            <dt>Telas que você acessa</dt>
            <dd>{eu.telas.map((t) => t.titulo).join(", ")}</dd>
          </dl>
          <p className="mudo" style={{ marginBottom: 0, fontSize: 13 }}>
            Nome, e-mail e perfil são alterados pela direção ou pelo
            administrador em Usuários e perfis.
          </p>
        </div>

        <div className="cartao perfil-foto">
          <h2 style={{ alignSelf: "stretch", textAlign: "left" }}>
            Foto do perfil <Ajuda id="geral.perfil.foto" />
          </h2>
          <Avatar eu={eu} tamanho={128} />
          <input
            ref={entrada}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={escolher}
          />
          <div className="acoes">
            <button
              className="botao primario"
              disabled={salvando}
              onClick={() => entrada.current?.click()}
            >
              {salvando
                ? "Salvando…"
                : eu.foto
                  ? "Trocar foto"
                  : "Escolher foto"}
            </button>
            {eu.foto && (
              <button
                className="botao perigo"
                disabled={salvando}
                onClick={() =>
                  confirm("Remover a foto do perfil?") && gravar(null)
                }
              >
                Remover
              </button>
            )}
          </div>
          <span className="mudo" style={{ fontSize: 13 }}>
            A foto aparece no menu e no topo. Ela é recortada em quadrado.
          </span>
        </div>
      </div>
      <div className="grade g-larga" style={{ marginTop: 18 }}>
        <TrocarSenha />
      </div>
    </>
  );
}
