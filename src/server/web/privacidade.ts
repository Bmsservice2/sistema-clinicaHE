import type { FastifyInstance } from "fastify";

/**
 * Política de privacidade pública (sem login), em /privacidade.
 * Exigida pelo Google para publicar o app OAuth que lê a caixa de cobranças (Gmail) da clínica.
 * Ao mudar o que o painel faz com o e-mail ou com dados pessoais, atualize este texto e a data.
 */
const ATUALIZADA_EM = "21 de dezembro de 2026";
const CONTATO = "clinicaheperformance@gmail.com";

export const PAGINA_PRIVACIDADE = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="#1d140e" />
<link rel="icon" type="image/png" href="/favicon.png" />
<title>Política de Privacidade · Painel Clínica HE</title>
<style>
  body { margin: 0; background: #f7f2ec; color: #231a13; font: 16px/1.6 "Inter", system-ui, -apple-system, "Segoe UI", sans-serif; }
  header { background: #241a12; color: #f3e8d6; padding: 28px 20px; text-align: center; }
  header h1 { margin: 0; font: 600 26px/1.3 "Playfair Display", Georgia, "Times New Roman", serif; color: #e2bf7c; }
  header p { margin: 6px 0 0; font-size: 14px; opacity: .85; }
  main { max-width: 760px; margin: 24px auto 48px; padding: 28px 24px; background: #fffdf9; border: 1px solid #eadfcf; border-radius: 18px; }
  h2 { font: 600 19px/1.35 "Playfair Display", Georgia, serif; color: #8a5f24; margin: 26px 0 8px; }
  h2:first-child { margin-top: 0; }
  ul { padding-left: 22px; }
  a { color: #8a5f24; }
  .data { color: #7a6b5c; font-size: 14px; margin-top: 28px; }
</style>
</head>
<body>
<header>
  <h1>Política de Privacidade</h1>
  <p>Painel Clínica HE · Clínica HE Performance</p>
</header>
<main>
  <h2>1. O que é o painel</h2>
  <p>O Painel Clínica HE é um sistema de uso interno da equipe da Clínica HE Performance. Ele organiza o atendimento, a agenda, as aplicações, o estoque e o financeiro da clínica. Só pessoas da equipe, com usuário e senha, têm acesso. O painel é mantido pela BMS Service, a pedido da clínica.</p>

  <h2>2. Quem é responsável pelos dados</h2>
  <p>A Clínica HE Performance é a responsável pelos dados tratados no painel (controladora, nos termos da Lei Geral de Proteção de Dados, Lei nº 13.709/2018). A BMS Service trata os dados apenas para manter o painel funcionando, sob as instruções da clínica.</p>

  <h2>3. Acesso ao e-mail da clínica (Google / Gmail)</h2>
  <p>Com a autorização da própria clínica, o painel se conecta à caixa de e-mail de cobranças da clínica para:</p>
  <ul>
    <li><strong>Ler</strong> as mensagens de boletos e cobranças de fornecedores, para lançar as contas a pagar no financeiro da clínica (fornecedor, valor, vencimento e o arquivo do boleto);</li>
    <li><strong>Enviar</strong>, a partir dessa caixa, o resumo financeiro para a direção da clínica.</li>
  </ul>
  <p>O painel não apaga, não move e não altera mensagens. As demais mensagens da caixa não são usadas.</p>
  <p>Para ler o boleto, o texto e o anexo da mensagem de cobrança são processados pela API Claude, da Anthropic, contratada apenas para extrair os dados da conta (fornecedor, valor e vencimento). Esse serviço não usa os dados para treinar seus modelos.</p>
  <p>O uso e a transferência das informações recebidas das APIs do Google seguem a <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noopener">Política de Dados do Usuário dos Serviços de API do Google</a>, incluindo os requisitos de Uso Limitado. Esses dados:</p>
  <ul>
    <li>são usados só para as funções acima, dentro do painel;</li>
    <li>não são vendidos, não são usados para publicidade e não são repassados a terceiros, além do processamento descrito acima;</li>
    <li>não são usados para treinar modelos de inteligência artificial genéricos;</li>
    <li>só são vistos por pessoas quando necessário para o financeiro da clínica, para segurança ou por exigência legal.</li>
  </ul>

  <h2>4. Outros dados tratados</h2>
  <p>Para o atendimento, o painel trata dados de pacientes que já estão no sistema de gestão da clínica (MedX) e nas conversas pelo WhatsApp oficial da clínica: nome, telefone, agendamentos, tratamentos e pagamentos. Esses dados servem apenas ao atendimento e à gestão da própria clínica. Para sugerir respostas à equipe, as mensagens das conversas também são processadas pela API Claude, da Anthropic, nas mesmas condições acima.</p>

  <h2>5. Onde os dados ficam e por quanto tempo</h2>
  <p>Os dados ficam em servidor protegido, com acesso por senha, registro de quem fez cada ação e cópias de segurança. São guardados enquanto forem necessários para o atendimento, para o financeiro da clínica ou para cumprir obrigações legais.</p>

  <h2>6. Seus direitos</h2>
  <p>Você pode pedir para saber quais dados seus estão no painel, corrigi-los ou excluí-los, nos limites da lei. A clínica pode revogar a qualquer momento o acesso do painel ao e-mail em <a href="https://myaccount.google.com/permissions" rel="noopener">myaccount.google.com/permissions</a>.</p>

  <h2>7. Contato</h2>
  <p>Dúvidas ou pedidos sobre privacidade: <a href="mailto:${CONTATO}">${CONTATO}</a>.</p>

  <p class="data">Atualizada em ${ATUALIZADA_EM}.</p>
</main>
</body>
</html>
`;

export function rotasPrivacidade(app: FastifyInstance) {
  app.get("/privacidade", async (_req, reply) => reply.type("text/html; charset=utf-8").header("cache-control", "public, max-age=3600").send(PAGINA_PRIVACIDADE));
}
