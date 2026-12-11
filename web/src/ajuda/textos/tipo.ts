/** Texto de um "?" de ajuda. Linguagem bem simples, para quem nunca usou o sistema. */
export interface TextoAjuda {
  /** Nome curto do botão ou da funcionalidade, como aparece na tela. */
  titulo: string;
  /** Uma ou duas frases: o que é e para que serve. */
  paraQue: string;
  /** Passos curtos, na ordem em que a pessoa faz. Um passo só vira parágrafo. */
  comoUsar: string[];
  /** Opcional: um cuidado ou atalho útil. */
  dica?: string;
}
