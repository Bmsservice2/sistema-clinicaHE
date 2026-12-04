import { useId } from "react";

// Ícones de traço (24×24), no estilo do design escolhido pela equipe.
const P: Record<string, string> = {
  inicio: "M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9",
  conversas: "M4 5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm16 4h1a1 1 0 0 1 1 1v8l-3-2h-6",
  agenda: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  confirmacoes: "M4 4h16v16H4zM8 12l3 3 5-6",
  objecoes: "M3 10v4h3l6 4V6L6 10H3Zm13-2a5 5 0 0 1 0 8m2.5-10.5a8.5 8.5 0 0 1 0 13",
  reabordagem: "M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5",
  reativacao: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2",
  aplicacoes: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  estoque: "M3 4h2l2.5 11h11L21 7H7M9 20a1 1 0 1 0 0-.01M18 20a1 1 0 1 0 0-.01",
  financeiro: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm3 6.5c-.5-1-1.6-1.5-3-1.5-1.8 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.2 2.2-3 2.2-1.5 0-2.6-.6-3.1-1.6M12 6v2m0 8v2",
  direcao: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10ZM6 12h3l1.5-2.5 2 5 1.5-2.5H18",
  integracoes: "M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8Zm5 8v5",
  regras: "M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h6",
  usuarios: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 10a6 6 0 0 1 12 0M16 3.5a4 4 0 0 1 0 7M18 21a6 6 0 0 0-3-5.2",
  auditoria: "M4 5h16M4 10h16M4 15h10M4 20h7M18 15l2 2 3-4",
  sino: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 4a2 2 0 0 0 4 0",
  busca: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm9 16-4-4",
  sair: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  menu: "M4 7h16M4 12h16M4 17h16",
  seta: "M6 9l6 6 6-6",
};

export function Icone({ nome, tamanho = 20 }: { nome: string; tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[nome] ?? P.inicio} />
    </svg>
  );
}

/** Logo: círculo dourado com a lua (marca da Clínica HE Performance). */
export function Marca({ compacta = false }: { compacta?: boolean }) {
  // id único por instância: um gradiente dentro de elemento escondido não pinta os outros.
  const id = `ouro-${useId().replace(/:/g, "")}`;
  return (
    <div className="marca">
      <svg width={compacta ? 34 : 46} height={compacta ? 34 : 46} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <radialGradient id={id} cx="35%" cy="30%" r="75%">
            <stop offset="0" stopColor="#f3dc9c" />
            <stop offset=".55" stopColor="#c49a4b" />
            <stop offset="1" stopColor="#7d5a22" />
          </radialGradient>
        </defs>
        <circle cx="24" cy="24" r="22" fill={`url(#${id})`} />
        <circle cx="24" cy="24" r="15.5" fill="#2a2018" />
        <circle cx="24" cy="24" r="11" fill={`url(#${id})`} />
        <circle cx="28.5" cy="22" r="9.5" fill="#2a2018" />
      </svg>
      {!compacta && (
        <span>
          <b>Clínica HE</b>
          <small>PERFORMANCE</small>
        </span>
      )}
    </div>
  );
}
