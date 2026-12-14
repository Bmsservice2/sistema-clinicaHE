import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, dataHora } from "../api";
import { Ajuda } from "../ajuda/Ajuda";

interface Modulo {
  chave: string;
  titulo: string;
  etapa: string;
  rotinas: string[];
  ativo: boolean;
  alteradoEm: string | null;
  alteradoPor: string | null;
}

/** Só a conta admin BMS vê: liga e desliga cada módulo do painel. */
export function Modulos() {
  const qc = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["modulos"], queryFn: () => api<Modulo[]>("/api/modulos") });
  const mudar = useMutation({
    mutationFn: (m: { chave: string; ativo: boolean }) => api(`/api/modulos/${m.chave}`, { metodo: "PUT", corpo: { ativo: m.ativo } }),
    onSuccess: () => {
      setErro(null);
      qc.invalidateQueries({ queryKey: ["modulos"] });
      qc.invalidateQueries({ queryKey: ["eu"] });
      qc.invalidateQueries({ queryKey: ["menu"] });
    },
    onError: (e) => setErro((e as Error).message),
  });
  const alternar = (m: Modulo) => {
    const pergunta = m.ativo
      ? `Desligar o módulo "${m.titulo}"?\n\nA equipe passa a ver a tela como "em atualização", as rotinas automáticas dele param e os itens dele saem da fila do Início. Nada é apagado: ao ligar de novo, tudo volta como estava.`
      : `Ligar o módulo "${m.titulo}"?\n\nEle aparece no menu de quem tem acesso e as rotinas automáticas dele voltam a rodar.`;
    if (confirm(pergunta)) mudar.mutate({ chave: m.chave, ativo: !m.ativo });
  };
  const ligados = q.data?.filter((m) => m.ativo).length ?? 0;

  return (
    <>
      <div className="topo">
        <div>
          <h1>
            Módulos <Ajuda id="sistema.modulos" />
          </h1>
          <div className="sub">Ligue só o que já está em operação na clínica. Só a conta admin BMS vê esta tela. Toda mudança fica na auditoria.</div>
        </div>
      </div>
      {q.isLoading && <div className="vazio">Carregando…</div>}
      {q.error && <div className="aviso erro">{(q.error as Error).message}</div>}
      {erro && <div className="aviso erro">{erro}</div>}
      {q.data && (
        <div className="cartao">
          <h2>
            {ligados} de {q.data.length} módulos ligados <Ajuda id="sistema.modulos.chave" />
          </h2>
          <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Módulo</th>
                  <th>Etapa</th>
                  <th>O que roda sozinho</th>
                  <th>Situação</th>
                  <th>Última mudança</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((m) => (
                  <tr key={m.chave}>
                    <td>
                      <b>{m.titulo}</b>
                    </td>
                    <td className="mudo">{m.etapa}</td>
                    <td className="mudo" style={{ fontSize: 13 }}>
                      {m.rotinas.length ? m.rotinas.join(" · ") : "Nada (só a tela)"}
                    </td>
                    <td>
                      <label className="interruptor">
                        <input type="checkbox" checked={m.ativo} disabled={mudar.isPending} onChange={() => alternar(m)} aria-label={`${m.ativo ? "Desligar" : "Ligar"} ${m.titulo}`} />
                        <span className={`pilula ${m.ativo ? "p-verde" : "p-cinza"}`}>{m.ativo ? "Ligado" : "Desligado"}</span>
                      </label>
                    </td>
                    <td className="mudo" style={{ fontSize: 13 }}>
                      {m.alteradoEm ? `${dataHora(m.alteradoEm)}${m.alteradoPor ? ` · ${m.alteradoPor}` : ""}` : "Nunca mudado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mudo" style={{ fontSize: 13, marginTop: 12 }}>
            Sempre ligados: Início, Integrações e LGPD, a leitura da agenda e dos contatos do MedX, usuários, regras e auditoria.
          </p>
        </div>
      )}
    </>
  );
}
