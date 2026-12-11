import type { Eu } from "./api";

export const iniciais = (n: string) =>
  n
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p) && !/^(dr|dra)\.?$/i.test(p))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/** Foto do perfil, ou as iniciais quando não há foto. */
export function Avatar({ eu, tamanho }: { eu: Pick<Eu, "nome" | "foto">; tamanho?: number }) {
  const estilo = tamanho ? { width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.34) } : undefined;
  return eu.foto ? <img className="avatar" src={eu.foto} alt="" style={estilo} /> : <span className="avatar" style={estilo}>{iniciais(eu.nome)}</span>;
}
