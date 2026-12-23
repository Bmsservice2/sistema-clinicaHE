# Informações a pegar com a clínica

Lista única do que depende da Clínica HE, por prazo. Fontes: prontidão do painel (Integrações → Prontidão),
dashboard "Chamados My Office" (etapas he-pend-21 a he-pend-25, he-pend-01, validações), `valores-padrao.md`,
`financeiro.md`, `validacao.md` e `producao.md`. Situação em 18/12.

**Senhas, tokens e chaves nunca por WhatsApp, e-mail ou chat: a BMS coloca direto no Coolify.**

## 1. Para a virada de 22/12 (bloqueiam a produção)

### Reunião de validação (atrasada)
- [ ] Data da reunião de validação das semanas 1 e 2 com Dr. João, Dra. Renata, Michele e Thaís (prazos 15 e 16/12 vencidos). Checklist do que cada um aprova em `validacao.md`.
- [ ] Datas das sessões de treinamento (plano: recepção e comercial 18/12, enfermagem e direção 19/12, repasse geral 21/12).

### Pessoas e acessos
- [ ] Recepção: **nome e e-mail** de cada pessoa (Michele? Thaís?).
- [ ] Comercial: nome e e-mail (se for outra pessoa).
- [ ] Enfermagem: nome e e-mail de quem usa o tablet (opcional, mas recomendado).
- [ ] Direção: confirmar os e-mails do Dr. João e da Dra. Renata.
- [ ] Cada pessoa com o **Google Authenticator** instalado no próprio celular (verificação em duas etapas a partir de 22/12).

### WhatsApp (Meta)
- [x] **Número real**: (21) 98460-6091, informado em 21/12.
- [ ] Se esse número hoje está no **aplicativo WhatsApp** de algum celular (muda a forma de ligar o número na API).
- [ ] Acesso de administrador da BMS ao **Gerenciador de Negócios (Business Manager)** da clínica, para verificar o número e gerar o token permanente, o segredo do app e o código de verificação do webhook.
- [ ] **Verificação da empresa** na Meta (CNPJ e documento): sem ela o limite é de 250 conversas por dia.
- [ ] Ok para enviar os **9 modelos de mensagem** (lembrete, reabordagem, reativação…) para aprovação da Meta, depois do texto aprovado pelo Dr. João.

### MedX
- [ ] Token de **produção** do usuário "Integração Painel" (hoje roda com o token de teste/leitura).

### Aprovações do Dr. João
- [ ] **Voz da clínica** (texto de como a IA escreve: Base de regras → `voz.dr_joao`; hoje é provisório).
- [ ] **Valor da consulta** (padrão R$ 1.200, do levantamento; faixa citada R$ 1.050–1.200).
- [ ] **Textos dos modelos de mensagem** (Reabordagem → Modelos de mensagem).
- [ ] **Respostas das objeções** mais comuns (preço, decisão, convênio, distância…).
- [ ] **Campos da ficha que a IA pode ver** (padrão: sem CPF, diagnóstico, exame e prontuário).
- [ ] **Valor do retorno** e **ciclo de retorno** (padrão 75 dias).

### Ambiente
- [ ] **Domínio definitivo** do painel (ex.: um endereço da clínica com https) ou ok para seguir no da BMS.
- [ ] Quem paga a **Claude API** (IA): conta e crédito da clínica ou da BMS.

## 2. Valores padrão para a clínica confirmar (mudam no painel, sem deploy)

| O quê | Padrão hoje | Quem confirma |
|---|---|---|
| Sinal (% da consulta) | 50% | Dra. Renata |
| Validade do Pix do sinal | 24 h | Dra. Renata |
| Antecedência do lembrete | 2 dias | Recepção |
| Sugerir 1ª consulta a partir de | 10 dias (tempo dos exames) | Recepção |
| Ticket médio (para a medição) | R$ 2.500 | Dra. Renata |
| Horário de funcionamento e se atende **sábado** | não atende sábado | Recepção |
| Feriados e recessos próprios da clínica | só os nacionais | Recepção |
| Agenda da enfermagem no MedX | "*ENFERMAGEM HE" | Enfermagem |

## 3. Etapa 2 · Agenda com sinal e Financeiro (janela 19/01 a 17/02)

### Mercado Pago (Pix do sinal e conciliação)
- [ ] Conta **PJ** do Mercado Pago da clínica e acesso para a BMS gerar as credenciais (teste e produção).
- [ ] Se vão usar **Pix a fornecedor** pelo painel (exige habilitação dos Payouts no Mercado Pago) e o limite por pagamento (padrão R$ 5.000).

### Caixa de cobranças (contas a pagar pelo e-mail)
- [x] **E-mail** que recebe boletos e faturas: clinicaheperformance@gmail.com, autorizado em 21/12 (leitura e envio do resumo). Em produção desde 21/12.
- [ ] Quem recebe o **resumo do financeiro** por e-mail e com que frequência (diário ou semanal).

### Financeiro
- [ ] Quais contas são da **clínica** e quais são da **sócia** (separação Clínica × Sócia).
- [ ] **Conta e subgrupo do MedX** onde o painel lança as despesas.
- [ ] **Banco(s)** onde caem os recebimentos e o **saldo em conta** de partida para a previsão de caixa.
- [ ] Se a clínica **dá baixa dos recebimentos no MedX** (hoje há 14 baixados contra 1.941 faturas: sem isso, "entradas" e "a receber" ficam incompletos).

## 4. Etapa 3 · Aplicações e estoque (janela 02/02 a 26/02)

### Protocolos (Dr. João, com a enfermagem)
- [ ] Conferir os protocolos sugeridos em Aplicações → Protocolos → **Cadastrar sugeridos**: quais são protocolo, **nº de sessões**, **intervalo** e **duração** de cada (hoje só 1 cadastrado; sessões são padrão até o Dr. João definir).
- [ ] **Dose por sessão** de cada protocolo (quais insumos do estoque e quanto).
- [ ] **Decisão D8**: a baixa dos insumos continua no MedX pela enfermagem (padrão) ou o painel passa a gravar a saída no MedX?

### Estoque e compras (Dra. Renata)
- [ ] **Fornecedores**: nome, contato, WhatsApp, e-mail e prazo de entrega de cada um.
- [ ] Por item: **fornecedor**, **custo**, **estoque mínimo** e se é **controlado** (exige receita).
- [ ] **Exceções por fornecedor** (23/12 — o painel já guarda tudo isto; falta a clínica informar):
  - **Prazo de entrega** de cada fornecedor e os **itens que fogem dele** (hoje vimos de 1 a 20 dias, varia por item).
  - Por item: o fornecedor **principal** e o **alternativo** (para quando o principal falta, está sem o produto ou foi descartado).
  - Fornecedores **descartados** (por qualidade ou outro problema) e **por quê** — entram como "bloqueados", com o motivo.
  - **Como se faz o pedido** a cada um: WhatsApp, e-mail, telefone ou outro.
  - **Pedido mínimo** (valor em R$) de quem tiver.
  - **Dias da semana em que entregam** (se só entregam em certos dias).
  - Se o fornecedor exige a **receita/notificação do controlado junto do pedido** (e a quantidade exata da receita).
  - Como tratam **entrega errada, entrega parcial e validade curta** (troca, devolução, desconto, prazo para reclamar) —
    no painel a enfermagem registra a ocorrência e o histórico de cada fornecedor fica guardado.
  - Confirmar o fornecedor citado como **"Dinser partida"** (conversa de 20/10): nome certo, contato e o que fornece.
- [ ] Corrigir no MedX os **3 saldos negativos** (Testo Enantato −5, Vitamina B12 −7, item "000" −2) e dizer se o item "000" existe mesmo.

## Já resolvido ou a confirmar internamente
- Token de teste do MedX (leitura) funcionando desde 09/12.
- Backup diário (S3): confirmar se o bucket é da BMS ou da clínica; se for da clínica, pedir o acesso.
