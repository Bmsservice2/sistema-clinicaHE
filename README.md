# Painel Central · Clínica HE Performance

Painel da Solução E21 (BMS Service) sobre o MedX: conversas de WhatsApp com rascunho da IA, objeções e reabordagem, reativação da base, agenda com sinal pelo Pix, estoque, aplicação e financeiro. O MedX continua sendo o sistema oficial; o painel lê e grava pela **API de Integração MEDX v1**.

Cronograma: revisão 1 (30/11/2026) · construção 30/11 a 11/12 · Fundação em produção em 22/12 · etapas até 26/02/2027. Andamento por entrega em [docs/andamento.md](docs/andamento.md).

## Arquitetura

Um repositório, um build (Nixpacks), dois containers no Coolify e o Postgres 17:

| Container | `APP_ROLE` | O que faz |
|---|---|---|
| `painel-web` | `web` | Painel (React), API, webhooks da Meta e do Mercado Pago (`painel.` e `hooks.` apontam para ele) e migrações do banco |
| `painel-worker` | `worker` | Fila de tarefas (pg-boss no próprio Postgres), sincronização com o MedX, IA, envios e rotinas |
| `postgres` | — | PostgreSQL 17 (não 18), com backup diário para S3 |

Em homologação dá para rodar tudo num container só com `APP_ROLE=all`.

```
src/server/
  main.ts                 entrada (web, worker ou all)
  env.ts                  variáveis validadas
  db/schema.ts            B2 · modelo de dados (migrações em drizzle/)
  auth/                   B3 · senha (argon2), 2FA (TOTP), sessões, perfis × telas
  auditoria.ts            B4 · log de auditoria
  queue/fila.ts           B4 · filas, retentativa, exceções
  connectors/medx/        B5 · cliente v1 (JWT, prévia → execução idempotente, cursor, 429) e trava de escrita
  connectors/whatsapp/    B7 · Cloud API (webhook assinado, envio, janela de 24 h)
  connectors/claude/      B9 · classificação, rascunho e ficha de contexto (sem prontuário)
  connectors/mercadopago/ B8 · Pix pela Orders API e webhook assinado
  services/               regras (B10), sincronização (B6), atendimento, IA, pagamentos, conectores (S12)
  web/                    Fastify: rotas, sessão, CSP
  worker/                 handlers das filas e rotinas (cron no fuso da clínica)
web/src/                  painel React (UX1)
```

## Travas de saída

Nada sai para paciente antes de 22/12, e cada etapa liga na sua janela. Três variáveis controlam isso (valores: `desligado`, `somente_teste`, `liberado`):

- `MEDX_ESCRITA` — gravação no MedX. Em `somente_teste`, só os IDs de `MEDX_PACIENTES_TESTE` (a MedX não tem ambiente de testes). Remarcar/cancelar conferem o paciente lendo o agendamento.
- `WA_ENVIO` — envio pelo WhatsApp. Em `somente_teste`, só `WA_NUMEROS_TESTE`.
- `MP_COBRANCA` — cobrança Pix.

O estado atual aparece no topo da tela S12.

## Desenvolvimento

Requer Node 22 e um Postgres 17.

```bash
npm ci
cp .env.example .env   # preencher DATABASE_URL e APP_SECRET no mínimo
npm run db:migrate
npm run dev            # API + worker em http://localhost:3000
npm run dev:web        # painel com recarga em http://localhost:5173
npm test
```

Mudou `src/server/db/schema.ts`? Gere a migração com `npm run db:generate -- --name <nome>` e versione a pasta `drizzle/`.

## Deploy no Coolify (Nixpacks)

1. **Postgres 17**: criar o recurso no Coolify e ligar o backup agendado (diário, 03:00) para o bucket S3 externo. Testar a restauração uma vez por mês (B11). Para o painel conferir o backup, preencher no app `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_PREFIXO`, `BACKUP_S3_REGIAO`, `BACKUP_S3_CHAVE` e `BACKUP_S3_SEGREDO` (chave **só de leitura** do bucket) e, se quiser, `BACKUP_MAX_HORAS` (padrão 26).
2. **painel-web**: novo recurso a partir deste repositório, build pack *Nixpacks*, porta 3000, domínios `painel.<domínio>` e `hooks.<domínio>`, health check em `/api/saude`. Variáveis do `.env.example` com `APP_ROLE=web`.
3. **painel-worker**: mesmo repositório e mesmas variáveis, `APP_ROLE=worker`, sem domínio.
4. Primeiro administrador, no terminal do container web:
   ```bash
   npm run usuario:admin -- "Nome" email@bmsservice.com.br
   ```
   A senha temporária aparece uma vez; no 1º acesso a pessoa troca a senha e ativa o 2FA.
5. Webhooks:
   - Meta: `https://hooks.<domínio>/webhooks/meta` com o `WA_VERIFY_TOKEN`; assinar o campo *messages*.
   - Mercado Pago: `https://hooks.<domínio>/webhooks/mercadopago`, evento *Order*; copiar a chave secreta para `MP_WEBHOOK_SECRET`.

`APP_SECRET` cifra os segredos do 2FA: gere com `openssl rand -hex 32` e não troque depois (trocar obriga todos a reconfigurar o 2FA).

## Financeiro

Gmail da caixa de cobranças, Mercado Pago e lançamento no MedX: ver [docs/financeiro.md](docs/financeiro.md).

## MedX

Contrato v1 conferido no swagger publicado em 30/11/2026 (78 rotas). Notas e diferenças em relação à referência de 16/11 em [docs/medx-api-v1.md](docs/medx-api-v1.md). O host `integracao-app.medx.med.br` precisa estar liberado na rede da VPS.

## Demonstração (validação e treinamento)

Dados fictícios para navegar por todas as telas sem MedX, WhatsApp nem Mercado Pago (nada é enviado):

```bash
DEMO_PERMITIDO=1 npm run demo -- carregar   # no terminal do container web, só na homologação
npm run demo -- limpar                      # apaga só o que é demonstração
```

Pacientes com origem "demo" (IDs a partir de 2.100.000.000, longe dos IDs do MedX), telefones `5521900000xxx` e profissional, itens, fornecedores e contas com "(demo)". A limpeza só apaga o que tem essa marca — os pacientes reais lidos do MedX não são tocados. Limpe antes da produção.

## Claude API

Passo a passo do Console (conta, crédito, limite, chave) e travas de gasto em [docs/claude-api.md](docs/claude-api.md). Depois da chave no Coolify: `npm run ia:teste` (grátis) e `npm run ia:teste -- --chamar` (≈ US$ 0,01).
