import { agenda } from "./agenda";
import { atendimento } from "./atendimento";
import { estoque } from "./estoque";
import { financeiro } from "./financeiro";
import { geral } from "./geral";
import { retorno } from "./retorno";
import { sistema } from "./sistema";
import type { TextoAjuda } from "./tipo";

export type { TextoAjuda };

/** Todos os textos de ajuda. Cada área tem o seu arquivo; o prefixo da chave diz a área. */
export const AJUDA = { ...geral, ...atendimento, ...agenda, ...retorno, ...estoque, ...financeiro, ...sistema };
export type ChaveAjuda = keyof typeof AJUDA;
