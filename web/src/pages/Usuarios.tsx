import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, dataHora, NOMES_PERFIL, type Eu } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

interface Linha {
  id: string;
  nome: string;
  email: string;
  perfil: Eu["perfil"];
  ativo: boolean;
  totpAtivo: boolean;
  dispensa2fa: boolean;
  recebeCasosClinicos: boolean;
  ultimoAcesso: string | null;
}

/** Senha inicial sugerida ao administrador. A pessoa é obrigada a trocá-la no 1º acesso. */
const SENHA_SUGERIDA = "senhainicial123";

export function Usuarios({ eu }: { eu: Eu }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => api<Linha[]>("/api/usuarios"),
  });
  const [senha, setSenha] = useState<{
    nome: string;
    senha: string;
    atual?: boolean;
  } | null>(null);
  /** Administrador: conta cuja senha está sendo redefinida (aleatória ou escolhida). */
  const [senhaConta, setSenhaConta] = useState<Linha | null>(null);
  const [senhaEscolhida, setSenhaEscolhida] = useState(SENHA_SUGERIDA);
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState({
    nome: "",
    email: "",
    perfil: "recepcao" as Eu["perfil"],
    recebeCasosClinicos: false,
    senha: SENHA_SUGERIDA,
  });
  const [edicao, setEdicao] = useState<{
    id: string;
    nome: string;
    email: string;
    perfil: Eu["perfil"];
    recebeCasosClinicos: boolean;
  } | null>(null);
  const recarregar = () => {
    qc.invalidateQueries({ queryKey: ["usuarios"] });
    qc.invalidateQueries({ queryKey: ["eu"] });
  };
  /** A direção (Dr. João) gere a equipe, mas não mexe nas contas de administrador da BMS. */
  const podeEditar = (u: Linha) =>
    u.perfil !== "admin" || eu.perfil === "admin";
  /** O administrador trata a própria conta como as outras; os demais perfis não mexem na própria por aqui. */
  const souAdmin = eu.perfil === "admin";
  const mexeNaPropria = (id: string) => id !== eu.id || souAdmin;
  const trocar2fa = async (u: Linha) => {
    const ativar = u.dispensa2fa;
    if (
      !ativar &&
      !confirm(
        `Desativar o 2FA de ${u.nome}? O acesso dessa conta passa a pedir só e-mail e senha.`,
      )
    )
      return;
    try {
      await api(`/api/usuarios/${u.id}/2fa`, { corpo: { ativo: ativar } });
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    }
    recarregar();
  };
  const salvarEdicao = useMutation({
    mutationFn: () => {
      const { id, ...dados } = edicao!;
      return api(`/api/usuarios/${id}`, {
        metodo: "PATCH",
        corpo: mexeNaPropria(id) ? dados : { nome: dados.nome, email: dados.email },
      });
    },
    onSuccess: () => {
      setEdicao(null);
      setErro(null);
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });

  const criar = useMutation({
    mutationFn: () =>
      api<{ senhaTemporaria: string }>("/api/usuarios", {
        // Só o administrador escolhe a senha inicial; a direção recebe uma aleatória.
        corpo:
          eu.perfil === "admin"
            ? { ...novo, senha: novo.senha.trim() || undefined }
            : { ...novo, senha: undefined },
      }),
    onSuccess: (r) => {
      setSenha({ nome: novo.nome, senha: r.senhaTemporaria });
      setNovo({
        nome: "",
        email: "",
        perfil: "recepcao",
        recebeCasosClinicos: false,
        senha: SENHA_SUGERIDA,
      });
      setErro(null);
      recarregar();
    },
    onError: (e) => setErro((e as Error).message),
  });
  const alterar = useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: Partial<Linha> }) =>
      api(`/api/usuarios/${id}`, { metodo: "PATCH", corpo: dados }),
    onSuccess: recarregar,
    onError: (e) => setErro((e as Error).message),
  });
  const redefinir = async (u: Linha) => {
    if (eu.perfil === "admin") {
      setEdicao(null);
      setSenhaEscolhida(SENHA_SUGERIDA);
      setSenhaConta(u);
      return;
    }
    if (
      !confirm(
        `Redefinir senha e 2FA de ${u.nome}? As sessões abertas serão encerradas.`,
      )
    )
      return;
    const r = await api<{ senhaTemporaria: string }>(
      `/api/usuarios/${u.id}/redefinir`,
      { corpo: {} },
    );
    setSenha({ nome: u.nome, senha: r.senhaTemporaria });
    recarregar();
  };
  /** Administrador: senha aleatória (sem corpo) ou a escolhida. */
  const gravarSenha = async (u: Linha, escolhida?: string) => {
    try {
      const r = await api<{ senhaTemporaria: string }>(
        `/api/usuarios/${u.id}/redefinir`,
        { corpo: escolhida ? { senha: escolhida } : {} },
      );
      setSenha({ nome: u.nome, senha: r.senhaTemporaria });
      setSenhaConta(null);
      setErro(null);
      recarregar();
    } catch (e) {
      setErro((e as Error).message);
    }
  };
  const verSenha = async (u: Linha) => {
    try {
      const r = await api<{ senha: string }>(`/api/usuarios/${u.id}/senha`);
      setSenha({ nome: u.nome, senha: r.senha, atual: true });
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  const excluir = async (u: Linha) => {
    if (
      !confirm(
        `Excluir a conta de ${u.nome} (${u.email}) de vez? A pessoa perde o acesso e isto não pode ser desfeito. O histórico do que ela fez continua na auditoria.`,
      )
    )
      return;
    try {
      await api(`/api/usuarios/${u.id}`, { metodo: "DELETE" });
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    }
    recarregar();
  };

  const perfis = (Object.keys(NOMES_PERFIL) as Eu["perfil"][]).filter(
    (p) => p !== "admin" || eu.perfil === "admin",
  );

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Usuários e <span className="sem-quebra">perfis <Ajuda id="geral.usuarios" /></span>
          </h1>
          <div className="sub">
            Conta individual por pessoa. Cada perfil vê só as telas que usa.
          </div>
        </div>
      </div>

      {senha && (
        <div className="aviso atencao" style={{ marginBottom: 14 }}>
          {senha.atual ? "Senha atual" : "Senha temporária"} de{" "}
          <b>{senha.nome}</b>:{" "}
          <code style={{ fontSize: 15 }}>{senha.senha}</code>
          {senha.atual
            ? " — não compartilhe com outras pessoas. "
            : " — entregue pessoalmente. No 1º acesso o sistema pede para a pessoa criar a senha dela. "}
          <button className="botao" onClick={() => setSenha(null)}>
            Ok
          </button>
        </div>
      )}
      {erro && (
        <div className="aviso erro" style={{ marginBottom: 14 }}>
          {erro}
        </div>
      )}

      <div className="grade g-larga">
        <div className="cartao">
          <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Pessoa</th>
                  <th>Perfil</th>
                  <th>
                    2FA <Ajuda id="geral.usuarios.2fa" />
                  </th>
                  <th>Último acesso</th>
                  <th>
                    <Ajuda id="geral.usuarios.acoes" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {q.data?.map((u) => (
                  <tr key={u.id} style={{ opacity: u.ativo ? 1 : 0.5 }}>
                    <td>
                      <b>{u.nome}</b>
                      <div className="mudo" style={{ fontSize: 12 }}>
                        {u.email}
                        {u.recebeCasosClinicos && " · recebe casos clínicos"}
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Perfil de ${u.nome}`}
                        value={u.perfil}
                        disabled={
                          !mexeNaPropria(u.id) ||
                          (u.perfil === "admin" && eu.perfil !== "admin")
                        }
                        onChange={(e) =>
                          alterar.mutate({
                            id: u.id,
                            dados: { perfil: e.target.value as Eu["perfil"] },
                          })
                        }
                      >
                        {(u.perfil === "admin"
                          ? (Object.keys(NOMES_PERFIL) as Eu["perfil"][])
                          : perfis
                        ).map((p) => (
                          <option key={p} value={p}>
                            {NOMES_PERFIL[p]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {u.dispensa2fa ? (
                        <span className="pilula">desativado</span>
                      ) : u.totpAtivo ? (
                        <span className="pilula p-verde">ativo</span>
                      ) : (
                        <span className="pilula p-amarelo">pendente</span>
                      )}
                      {souAdmin && (
                        <div>
                          <button
                            className="link"
                            style={{ fontSize: 12.5 }}
                            onClick={() => trocar2fa(u)}
                          >
                            {u.dispensa2fa ? "Ativar 2FA" : "Desativar 2FA"}
                          </button>
                        </div>
                      )}
                    </td>
                    <td>{dataHora(u.ultimoAcesso)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {podeEditar(u) && (
                        <>
                          <button
                            className="botao"
                            onClick={() =>
                              (setSenhaConta(null), setEdicao({
                                id: u.id,
                                nome: u.nome,
                                email: u.email,
                                perfil: u.perfil,
                                recebeCasosClinicos: u.recebeCasosClinicos,
                              }))
                            }
                          >
                            Editar
                          </button>{" "}
                        </>
                      )}
                      {mexeNaPropria(u.id) && podeEditar(u) && (
                        <>
                          {eu.perfil === "admin" && (
                            <>
                              <button
                                className="botao"
                                onClick={() => verSenha(u)}
                              >
                                Ver senha
                              </button>{" "}
                            </>
                          )}
                          <button
                            className="botao"
                            onClick={() => redefinir(u)}
                          >
                            Redefinir
                          </button>{" "}
                          <button
                            className="botao"
                            onClick={() =>
                              alterar.mutate({
                                id: u.id,
                                dados: { ativo: !u.ativo },
                              })
                            }
                          >
                            {u.ativo ? "Desativar" : "Reativar"}
                          </button>
                          {eu.perfil === "admin" && (
                            <>
                              {" "}
                              <button
                                className="botao perigo"
                                onClick={() => excluir(u)}
                              >
                                Excluir
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {senhaConta ? (
          <div className="cartao">
            <h2>
              Redefinir senha <Ajuda id="geral.usuarios.redefinir" />
            </h2>
            <p className="mudo" style={{ marginTop: 0 }}>
              Conta de <b>{senhaConta.nome}</b>. No próximo acesso o sistema
              pede para a pessoa criar uma senha nova.
            </p>
            <div className="campo">
              <label htmlFor="r-senha">Senha escolhida</label>
              <input
                id="r-senha"
                value={senhaEscolhida}
                onChange={(e) => setSenhaEscolhida(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                className="botao primario"
                disabled={!senhaEscolhida.trim()}
                onClick={() => gravarSenha(senhaConta, senhaEscolhida.trim())}
              >
                Usar esta senha
              </button>
              <button
                className="botao"
                onClick={() => gravarSenha(senhaConta)}
              >
                Gerar senha aleatória
              </button>
              <button
                type="button"
                className="botao"
                onClick={() => setSenhaConta(null)}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : edicao ? (
          <form
            className="cartao"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              salvarEdicao.mutate();
            }}
          >
            <h2>
              Editar conta <Ajuda id="geral.usuarios.editar" />
            </h2>
            <div className="campo">
              <label htmlFor="e-nome">Nome</label>
              <input
                id="e-nome"
                value={edicao.nome}
                onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })}
                required
              />
            </div>
            <div className="campo">
              <label htmlFor="e-email">E-mail (é o login)</label>
              <input
                id="e-email"
                type="email"
                value={edicao.email}
                onChange={(e) =>
                  setEdicao({ ...edicao, email: e.target.value })
                }
                required
              />
            </div>
            {mexeNaPropria(edicao.id) && (
              <>
                <div className="campo">
                  <label htmlFor="e-perfil">
                    Perfil <Ajuda id="geral.usuarios.perfil" />
                  </label>
                  <select
                    id="e-perfil"
                    value={edicao.perfil}
                    onChange={(e) =>
                      setEdicao({
                        ...edicao,
                        perfil: e.target.value as Eu["perfil"],
                      })
                    }
                  >
                    {(edicao.perfil === "admin"
                      ? (Object.keys(NOMES_PERFIL) as Eu["perfil"][])
                      : perfis
                    ).map((p) => (
                      <option key={p} value={p}>
                        {NOMES_PERFIL[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <label
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={edicao.recebeCasosClinicos}
                    onChange={(e) =>
                      setEdicao({
                        ...edicao,
                        recebeCasosClinicos: e.target.checked,
                      })
                    }
                  />
                  Recebe os casos clínicos encaminhados (Dr. João)
                  <Ajuda id="geral.usuarios.casos" />
                </label>
              </>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                className="botao primario"
                disabled={salvarEdicao.isPending}
              >
                Salvar
              </button>
              <button
                type="button"
                className="botao"
                onClick={() => setEdicao(null)}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <form
            className="cartao"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              criar.mutate();
            }}
          >
            <h2>
              Novo usuário <Ajuda id="geral.usuarios.novo" />
            </h2>
            <div className="campo">
              <label htmlFor="n-nome">Nome</label>
              <input
                id="n-nome"
                value={novo.nome}
                onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
                required
              />
            </div>
            <div className="campo">
              <label htmlFor="n-email">E-mail</label>
              <input
                id="n-email"
                type="email"
                value={novo.email}
                onChange={(e) => setNovo({ ...novo, email: e.target.value })}
                required
              />
            </div>
            <div className="campo">
              <label htmlFor="n-perfil">
                Perfil <Ajuda id="geral.usuarios.perfil" />
              </label>
              <select
                id="n-perfil"
                value={novo.perfil}
                onChange={(e) =>
                  setNovo({ ...novo, perfil: e.target.value as Eu["perfil"] })
                }
              >
                {perfis.map((p) => (
                  <option key={p} value={p}>
                    {NOMES_PERFIL[p]}
                  </option>
                ))}
              </select>
            </div>
            {eu.perfil === "admin" && (
              <div className="campo">
                <label htmlFor="n-senha">
                  Senha inicial <Ajuda id="geral.usuarios.senhaInicial" />
                </label>
                <input
                  id="n-senha"
                  value={novo.senha}
                  onChange={(e) => setNovo({ ...novo, senha: e.target.value })}
                  placeholder="Em branco: o sistema gera uma aleatória"
                  autoComplete="off"
                />
              </div>
            )}
            <label
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <input
                type="checkbox"
                checked={novo.recebeCasosClinicos}
                onChange={(e) =>
                  setNovo({ ...novo, recebeCasosClinicos: e.target.checked })
                }
              />
              Recebe os casos clínicos encaminhados (Dr. João)
              <Ajuda id="geral.usuarios.casos" />
            </label>
            <button className="botao primario" disabled={criar.isPending}>
              {eu.perfil === "admin" && novo.senha.trim()
                ? "Criar conta"
                : "Criar e gerar senha temporária"}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
