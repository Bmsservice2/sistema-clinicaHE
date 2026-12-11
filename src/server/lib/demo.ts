/**
 * Marcas dos dados de demonstração. A faixa de IDs fica perto do limite do inteiro do Postgres
 * (2,1 bilhões), longe de qualquer ID do MedX — a faixa antiga (9.900.000+) colidia com pacientes
 * reais. O telefone usa um prefixo de celular que não existe (21 90000-xxxx).
 * A limpeza nunca depende só da faixa: exige também a marca "demo" (origem ou "(demo)" no nome).
 */
export const DEMO_ID0 = 2_100_000_000;
export const DEMO_TEL0 = 5521900000000;
export const DEMO_TEL_PREFIXO = "552190000";
export const DEMO_NOMES = ["Mariana Alves", "Rafael Souza", "Patrícia Gomes", "Lucas Ferreira", "Juliana Rocha", "Bruno Carvalho", "Camila Duarte", "Eduardo Lima", "Fernanda Castro", "Gustavo Pires"];
