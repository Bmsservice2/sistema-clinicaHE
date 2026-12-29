import { pontuar } from "./lib/busca.js";
/**
 * Frases legíveis das ações da auditoria (tela Auditoria e busca por palavras).
 * Ação nova sem frase aqui aparece pela área + o código (ex.: "Compras · aprovar").
 */
export const DESCRICOES: Record<string, string> = {
  // acesso
  "auth.entrou": "Entrou no painel",
  "auth.entrou_navegador_lembrado": "Entrou no painel (navegador lembrado)",
  "auth.navegador_lembrado": "Marcou o navegador como confiável",
  "auth.saiu": "Saiu do painel",
  "auth.entrou_sem_2fa": "Entrou no painel",
  "auth.senha_errada": "Errou a senha ao entrar",
  "auth.2fa_ativado": "Ativou a verificação em 2 etapas",
  "auth.2fa_errado": "Errou o código da verificação em 2 etapas",
  "auth.2fa_bloqueado": "Acesso bloqueado por erros no código de 2 etapas",
  "auth.senha_trocada": "Trocou a própria senha",
  "auth.foto_trocada": "Trocou a foto do perfil",
  "auth.foto_removida": "Removeu a foto do perfil",
  // usuários
  "usuario.criado": "Criou uma conta de usuário",
  "usuario.alterado": "Alterou uma conta de usuário",
  "usuario.excluido": "Excluiu uma conta de usuário",
  "usuario.redefinido": "Redefiniu a senha e o 2FA de um usuário",
  "usuario.senha_vista": "Viu a senha atual de um usuário",
  "usuario.2fa_desativado": "Desativou o 2FA de uma conta",
  "usuario.2fa_ativado": "Voltou a exigir o 2FA de uma conta",
  // regras e modelos
  "regra.alterada": "Alterou uma regra",
  "template.salvo": "Salvou um modelo de mensagem",
  "template.aprovado": "Aprovou um modelo de mensagem",
  "template.reprovado": "Reprovou um modelo de mensagem",
  // conversas
  "conversa.enviar": "Enviou mensagem na conversa",
  "conversa.enviar_template": "Enviou modelo de mensagem na conversa",
  "conversa.fila": "Mudou a conversa de fila",
  "conversa.origem": "Informou a origem do contato",
  "conversa.encaminhar": "Encaminhou a conversa",
  "conversa.encerrar": "Encerrou a conversa",
  "conversa.reabrir": "Reabriu a conversa",
  "rascunho.descartado": "Descartou o rascunho da IA",
  "rascunho.aprovado": "Enviou o rascunho da IA como estava",
  "rascunho.editado": "Enviou o rascunho da IA editado",
  "ia.classificou": "A IA classificou uma mensagem",
  // agenda, confirmações e vagas
  "agenda.pre_reserva": "Fez uma pré-reserva com sinal",
  "agenda.pre_reserva_cancelada": "Cancelou uma pré-reserva",
  "agenda.confirmada_medx": "Confirmou a consulta no MedX",
  "agenda.remarcada": "Remarcou uma consulta",
  "agenda.sinal_expirado": "Sinal expirou sem pagamento",
  "cobranca.paga": "Pix do sinal foi pago",
  "cobranca.expirada": "Pix do sinal expirou",
  "cobranca.cancelada": "Pix do sinal foi cancelado",
  "lembretes.lote_aprovado": "Aprovou o lote de lembretes",
  "retornos.enviados": "Aprovou o envio dos lembretes de retorno",
  "espera.entrou": "Colocou paciente na lista de espera",
  "espera.saiu": "Tirou paciente da lista de espera",
  "vaga.oferecida": "Ofereceu uma vaga",
  "vaga.preenchida": "Preencheu uma vaga",
  "vaga.descartada": "Descartou uma vaga",
  // objeções
  "objecao.criada": "Criou uma resposta de objeção",
  "objecao.editada": "Editou uma resposta de objeção",
  "objecao.enviada_aprovacao": "Enviou objeção para aprovação",
  "objecao.aprovada": "Aprovou uma resposta de objeção",
  "objecao.devolvida": "Devolveu uma objeção com motivo",
  "objecao.arquivada": "Arquivou uma objeção",
  "objecao.reativada": "Reativou uma objeção",
  // reabordagem, reativação e pós-venda
  "reabordagem.criada": "Colocou paciente na reabordagem",
  "reabordagem.envio_aprovado": "Aprovou um envio da reabordagem",
  "reabordagem.passo_pulado": "Pulou um passo da reabordagem",
  "reabordagem.adiada": "Adiou a reabordagem",
  "reabordagem.encerrada": "Encerrou a reabordagem",
  "reativacao.lote_montado": "Montou o lote de reativação",
  "reativacao.lote_aprovado": "Aprovou o lote de reativação",
  "reativacao.lote_descartado": "Descartou o lote de reativação",
  "posvenda.perdido": "Marcou o pós-venda como perdido",
  // aplicações e estoque
  "aplicacao.protocolo": "Salvou um protocolo",
  "aplicacao.programadas": "Programou sessões na agenda da enfermagem",
  "aplicacao.aviso_falta": "Preparou aviso de falta na sessão",
  "aplicacao.aviso_fim": "Preparou aviso de fim de tratamento",
  "estoque.acompanhar": "Passou a acompanhar um item do estoque",
  "estoque.deixar": "Deixou de acompanhar um item do estoque",
  "estoque.item_ajustado": "Ajustou um item do estoque",
  "estoque.item_compra": "Ajustou os dados de compra de um item",
  "estoque.insumo_protocolo": "Ajustou os insumos de um protocolo",
  "estoque.baixa_gravada": "Gravou baixa de estoque no MedX",
  "estoque.baixa_pelo_painel": "Mudou quem dá baixa no estoque",
  // compras
  "compras.sugeridos": "Gerou pedidos de compra sugeridos",
  "compras.itens": "Alterou os itens de um pedido",
  "compras.pedido_alterado": "Alterou um pedido de compra",
  "compras.receita_anexada": "Anexou receita ao pedido",
  "compras.recebido": "Registrou recebimento de pedido",
  "compras.pedir_aprovacao": "Enviou pedido de compra para aprovação",
  "compras.aprovar": "Aprovou um pedido de compra",
  "compras.devolver": "Devolveu um pedido de compra",
  "compras.enviado": "Marcou pedido de compra como enviado",
  "compras.cancelar": "Cancelou um pedido de compra",
  "fornecedor.criado": "Cadastrou um fornecedor",
  "fornecedor.alterado": "Alterou um fornecedor",
  "fornecedor.bloqueado": "Bloqueou um fornecedor",
  "fornecedor.excluido": "Excluiu um fornecedor",
  "fornecedor.desbloqueado": "Desbloqueou um fornecedor",
  "fornecedor.ocorrencia": "Registrou uma ocorrência com o fornecedor",
  "fornecedor.ocorrencia_apagada": "Apagou uma ocorrência do fornecedor",
  "compras.item_movido": "Moveu um item para outro fornecedor",
  // financeiro
  "financeiro.conta_registrada": "Registrou uma conta a pagar",
  "financeiro.conta_editada": "Editou uma conta a pagar",
  "financeiro.conta_cancelada": "Cancelou uma conta a pagar",
  "financeiro.conta_paga": "Marcou uma conta como paga",
  "financeiro.pagamento_aprovado": "Aprovou o pagamento de uma conta",
  "financeiro.comprovante_anexado": "Anexou comprovante de pagamento",
  "financeiro.chave_pix": "Informou a chave Pix do fornecedor",
  "financeiro.pix_enviado": "Enviou Pix a fornecedor",
  "financeiro.pix_falhou": "Pix a fornecedor falhou",
  "financeiro.email_ignorado": "Ignorou um e-mail da caixa de cobranças",
  "financeiro.movimento_ignorado": "Ignorou um movimento da conciliação",
  "financeiro.relatorio_importado": "Importou relatório do Mercado Pago",
  "financeiro.categoria_alterada": "Alterou a categoria de uma conta",
  "financeiro.fixa_criada": "Criou uma conta fixa",
  "financeiro.fixa_alterada": "Alterou uma conta fixa",
  "financeiro.fixa_gerada": "Gerou as contas fixas do mês",
  "financeiro.fixa_completada": "Completou uma conta fixa",
  "financeiro.medx": "Alterou o de-para com o MedX",
  "financeiro.saldo_informado": "Informou o saldo do banco",
  "financeiro.fechamento_baixado": "Baixou o fechamento do mês",
  "financeiro.resumo_enviado": "Enviou o resumo financeiro",
  "financeiro.duplicada_marcada": "Marcou uma conta como duplicada",
  "financeiro.nao_duplicada": "Disse que uma conta não é duplicada",
  "financeiro.duplicada_reaberta": "Conta duplicada voltou para a fila (a original foi cancelada)",
  "financeiro.duplicadas_reconferidas": "Reconferiu as contas duplicadas",
  // MedX, LGPD e sistema
  "medx.previa": "Conferiu uma gravação no MedX (prévia)",
  "medx.executada": "Gravou no MedX",
  "lgpd.consulta": "Consultou os dados de um titular (LGPD)",
  "lgpd.exportacao": "Exportou os dados de um titular (LGPD)",
  "lgpd.opt_out": "Registrou pedido para não receber mensagens",
  "lgpd.anonimizado": "Anonimizou os dados de um titular (LGPD)",
  "excecao.reprocessar": "Mandou reprocessar uma exceção",
  "excecao.resolver": "Marcou uma exceção como resolvida",
  "excecao.resolvida_sozinha": "Exceção resolvida sozinha: a rotina voltou a funcionar",
  "manual.ensaio": "Registrou ensaio da volta ao manual",
  "demo.carregada": "Carregou os dados de demonstração",
  "demo.removida": "Removeu os dados de demonstração",
  "demo.fornecedores_removidos": "Removeu os fornecedores de demonstração",
};

const AREAS: Record<string, string> = {
  auth: "Acesso",
  usuario: "Usuários",
  regra: "Regras",
  template: "Modelos",
  conversa: "Conversas",
  rascunho: "Rascunho da IA",
  ia: "IA",
  agenda: "Agenda",
  cobranca: "Cobrança Pix",
  lembretes: "Lembretes",
  retornos: "Retornos",
  espera: "Lista de espera",
  vaga: "Vagas",
  objecao: "Objeções",
  reabordagem: "Reabordagem",
  reativacao: "Reativação",
  posvenda: "Pós-venda",
  aplicacao: "Aplicações",
  estoque: "Estoque",
  compras: "Compras",
  fornecedor: "Fornecedores",
  financeiro: "Financeiro",
  excecao: "Exceções",
  medx: "MedX",
  lgpd: "LGPD",
  manual: "Volta ao manual",
  demo: "Demonstração",
};

export function descreverAcao(acao: string) {
  if (DESCRICOES[acao]) return DESCRICOES[acao];
  const [area, ...resto] = acao.split(".");
  return `${AREAS[area!] ?? area} · ${resto.join(".").replace(/_/g, " ")}`;
}

/** Ações cuja frase contém todas as palavras (sem acento, sem caixa). */
export function acoesPorPalavras(texto: string) {
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const palavras = norm(texto).split(/\s+/).filter(Boolean);
  // Cada palavra aparece no texto (sem ligar para acento) ou parece com uma palavra dele (erro de letra).
  const tem = (alvo: string, p: string) => norm(alvo).includes(p) || pontuar(p, alvo) != null;
  const areas = Object.entries(AREAS)
    .filter(([, nome]) => palavras.every((p) => tem(nome, p)))
    .map(([k]) => k);
  const acoes = Object.entries(DESCRICOES)
    .filter(([cod, frase]) => palavras.every((p) => tem(frase, p) || tem(AREAS[cod.split(".")[0]!] ?? "", p)))
    .map(([k]) => k);
  return { acoes, areas };
}
