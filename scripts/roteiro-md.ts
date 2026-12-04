// Gera docs/roteiro-operacao.md a partir de web/src/roteiro.ts (fonte única da tela Roteiro).
import { writeFileSync } from "node:fs";
import { CONTINGENCIA, PASSOS_ENSAIO, ROTEIRO } from "../web/src/roteiro.js";

const linhas: string[] = [
  "# Roteiro de operação e volta ao manual (I1)",
  "",
  "Gerado de `web/src/roteiro.ts` (`npm run roteiro:md`). No painel: menu do usuário → Roteiro.",
  "",
];
for (const r of Object.values(ROTEIRO)) {
  linhas.push(`## ${r.titulo} · ${r.quem}`, "");
  for (const b of r.blocos) {
    linhas.push(`**${b.quando}**`, "");
    b.passos.forEach((p, i) => linhas.push(`${i + 1}. ${p.texto}${p.tela ? ` _(tela ${p.tela})_` : ""}`));
    linhas.push("");
  }
}
linhas.push("## Volta ao manual", "");
for (const c of CONTINGENCIA) {
  linhas.push(`### ${c.falha}`, "", `Sinal: ${c.sinal}`, "");
  c.manual.forEach((m) => linhas.push(`- ${m}`));
  linhas.push("");
}
linhas.push("## Ensaio cronometrado (17/12)", "", "Marcar o tempo de cada passo na tela Roteiro → Ensaio. O resultado fica na auditoria.", "");
PASSOS_ENSAIO.forEach((p, i) => linhas.push(`${i + 1}. ${p}`));
writeFileSync(new URL("../docs/roteiro-operacao.md", import.meta.url), linhas.join("\n") + "\n");
console.log("docs/roteiro-operacao.md gerado");
