import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AJUDA } from "../../web/src/ajuda/textos";

/**
 * Regra do projeto: toda tela, botão e funcionalidade tem um "?" (<Ajuda id="…" />) com texto simples.
 * Estes testes falham quando uma tela nova fica sem "?", quando um texto fica sem uso (a tela mudou e o
 * texto ficou para trás) ou quando um texto está incompleto.
 */
const WEB = join(__dirname, "../../web/src");
const SEM_AJUDA = new Set(["EmBreve.tsx", "Entrar.tsx", "MenuQuadrado.tsx"]); // tela provisória, login e o menu dos quadrados (o ? vem de quem o abre, pelo Suspenso)

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
  );
}

describe("ajuda (?)", () => {
  const codigo = arquivos(WEB)
    .filter((f) => !f.includes(`${join("ajuda", "textos")}`))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");

  it("toda tela tem pelo menos um ?", () => {
    const semAjuda = readdirSync(join(WEB, "pages"))
      .filter((f) => f.endsWith(".tsx") && !SEM_AJUDA.has(f))
      .filter((f) => !readFileSync(join(WEB, "pages", f), "utf8").includes("<Ajuda"));
    expect(semAjuda).toEqual([]);
  });

  it("todo texto de ajuda está em uso em alguma tela", () => {
    // Aceita o id escrito por inteiro ou montado num template (`agenda.sinal.coluna.${col}`).
    const usado = (k: string) => codigo.includes(`"${k}"`) || codigo.includes(`\`${k.slice(0, k.lastIndexOf(".") + 1)}\${`);
    const sobrando = Object.keys(AJUDA).filter((k) => !usado(k));
    expect(sobrando).toEqual([]);
  });

  it("todo texto de ajuda está completo", () => {
    for (const [k, t] of Object.entries(AJUDA)) {
      expect(t.titulo.trim(), k).not.toBe("");
      expect(t.paraQue.trim(), k).not.toBe("");
      expect(t.comoUsar.length, k).toBeGreaterThan(0);
    }
  });
});
