# Fase de segurança e ensaio (17/12)

Checklist do dia. Cada item tem quem faz e como provar. O resultado vai para o Roteiro → Ensaio (fica na auditoria).

## 1. Já verificado no código (automático, a cada envio no GitHub)

- Todas as rotas `/api` recusam sem login (exceto saúde, login e 2FA) — `src/server/web/seguranca.test.ts`.
- 2FA obrigatório em todo login; login e 2FA com limite de tentativas e bloqueio.
- Cookie de sessão httpOnly, SameSite e Secure.
- Dependências sem vulnerabilidade conhecida (`npm audit` no CI).
- Prontuário nunca vai para a IA; campos bloqueados não entram na ficha mesmo se a regra for editada.
- Travas de saída por variável do Coolify: gravação no MedX, WhatsApp, cobrança Pix e Pix a fornecedor.

## 2. Acessos (BMS, 10 min)

- [ ] Integrações → "Acessos com 2FA": todos os usuários ativos com 2FA (hoje 1 de 2: o 2º ainda não entrou).
- [ ] Cada pessoa com o perfil certo (recepção, comercial, enfermagem, direção, admin). Ninguém da clínica como admin.
- [ ] Usuários de teste e de demonstração desativados; `npm run demo -- limpar` rodado.

## 3. Restauração do backup (BMS, 20 min)

O Coolify grava o backup diário do Postgres no bucket (Integrações → Backup S3 mostra se chegou). A prova é restaurar numa cópia e conferir:

1. No Coolify, crie um **Postgres 17 novo e temporário** no mesmo servidor (ex.: `painel-restauracao`), sem domínio público.
2. Nele, em **Backups → Import Backup**, escolha o arquivo mais recente do bucket (ou baixe do bucket e envie). Anote a hora do backup.
3. Copie a URL interna desse Postgres temporário.
4. No terminal do container **web** do painel:
   ```bash
   npm run backup:conferir -- "postgres://USUARIO:SENHA@painel-restauracao:5432/postgres"
   ```
   O script só lê. Compara tabela por tabela com o banco em uso: passa (✔) quando todas as tabelas e migrações estão na cópia e a diferença é só o que entrou depois da hora do backup.
5. Anote o resultado e o tempo total no Roteiro → Ensaio e **apague o Postgres temporário**.

Repetir uma vez por mês (Roteiro da BMS).

## 4. Ponta a ponta com paciente de teste (BMS + recepção, 30 min)

Pré-requisito: paciente de teste cadastrado no MedX; no Coolify, `MEDX_ESCRITA=somente_teste` e `MEDX_PACIENTES_TESTE=<id do paciente>`; com o número de teste da Meta, `WA_ENVIO=somente_teste`.

1. Pré-reserva com sinal para o paciente de teste → horário aparece no MedX.
2. Pix do sinal (modo teste do Mercado Pago) → consulta confirmada no MedX.
3. Remarcar pela tela de Confirmações → horário muda no MedX.
4. Programar uma sessão de protocolo em Aplicações → aparece na agenda da enfermagem.
5. Conferir em Integrações: nada na fila de erros; tudo registrado na auditoria.

## 5. Volta ao manual cronometrada (toda a equipe, 30 min)

Seguir o Roteiro → Ensaio passo a passo, marcando o tempo de cada um: painel fora, MedX fora, WhatsApp fora, IA fora, Mercado Pago fora. Meta: a recepção retoma o atendimento manual em até 5 minutos em cada caso.
