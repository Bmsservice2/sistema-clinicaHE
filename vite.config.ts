import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Versão do painel: muda a cada build. O navegador compara a própria versão com /versao.json
 * e, quando sai uma atualização, mostra o botão "Atualizar" no topo.
 */
const VERSAO = (process.env.SOURCE_COMMIT?.slice(0, 7) || "v") + "-" + Date.now().toString(36);

const arquivoVersao = (): Plugin => ({
  name: "versao-json",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "versao.json", source: JSON.stringify({ versao: VERSAO, em: new Date().toISOString() }) });
  },
});

export default defineConfig({
  root: "web",
  plugins: [react(), arquivoVersao()],
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  build: { outDir: "../dist/web", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:3000", "/webhooks": "http://localhost:3000" },
  },
});
