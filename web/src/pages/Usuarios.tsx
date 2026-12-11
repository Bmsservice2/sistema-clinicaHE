import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, dataHora, NOMES_PERFIL, type Eu } from "../api";

interface Linha {
  id: string;
  nome: string;
  email: string;
  perfil: Eu["perfil"];
  ativo: boolean;
  totpAtivo: boolean;
  recebeCasosClinicos: boolean;
  ultimoAcesso: string | null;
}

export function Usuarios({ eu }: { eu: Eu }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => api<Linha[]>("/api/usuarios"),
  });
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(
    null,
  );
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState({
    nome: "",
    email: "",
    perfil: "recepcao" as Eu["perfil"],
    recebeCasosClinicos: false,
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
  const salvarEdicao = useMutation({
    mutationFn: () => {
      const { id, ...dados } = edicao!;
      return api(`/api/usuarios/${id}`, {
        metodo: "PATCH",
        corpo: id === eu.id ? { nome: dados.nome, email: dados.email } : dados,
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
      api<{ senhaTemporaria: string }>("/api/usuarios", { corpo: novo }),
    onSuccess: (r) => {
      setSenha({ nome: novo.nome, senha: r.senhaTemporaria });
      setNovo({
        nome: "",
        email: "",
        perfil: "recepcao",
        recebeCasosClinicos: false,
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
          <h1>Usuários e perfis</h1>
          <div className="sub">
            Conta individual por pessoa, com 2FA obrigatório. Cada perfil vê só
            as telas que usa.
          </div>
        </div>
      </div>

      {senha && (
        <div className="aviso atencao" style={{ marginBottom: 14 }}>
          Senha temporária de <b>{senha.nome}</b>:{" "}
          <code style={{ fontSize: 15 }}>{senha.senha}</code> — entregue
          pessoalmente. Ela aparece só agora; no 1º acesso a pessoa troca a
          senha e ativa o 2FA.{" "}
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
                  <th>2FA</th>
                  <th>Último acesso</th>
                  <th />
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
                          u.id === eu.id ||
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
                      {u.totpAtivo ? (
                        <span className="pilula p-verde">ativo</span>
                      ) : (
                        <span className="pilula p-amarelo">pendente</span>
                      )}
                    </td>
                    <td>{dataHora(u.ultimoAcesso)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {podeEditar(u) && (
                        <>
                          <button
                            className="botao"
                            onClick={() =>
                              setEdicao({
                                id: u.id,
                                nome: u.nome,
                                email: u.email,
                                perfil: u.perfil,
                                recebeCasosClinicos: u.recebeCasosClinicos,
                              })
                            }
                          >
                            Editar
                          </button>{" "}
                        </>
                      )}
                      {u.id !== eu.id && podeEditar(u) && (
                        <>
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

        {edicao ? (
          <form
            className="cartao"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              salvarEdicao.mutate();
            }}
          >
            <h2>Editar conta</h2>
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
            {edicao.id !== eu.id && (
              <>
                <div className="campo">
                  <label htmlFor="e-perfil">Perfil</label>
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
            <h2>Novo usuário</h2>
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
              <label htmlFor="n-perfil">Perfil</label>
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
            </label>
            <button className="botao primario" disabled={criar.isPending}>
              Criar e gerar senha temporária
            </button>
          </form>
        )}
      </div>
    </>
  );
}
