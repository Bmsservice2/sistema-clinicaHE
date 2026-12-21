#!/usr/bin/env bash
# Sobe o painel LOCAL para os testes: Postgres, build, MedX simulado (porta 4555) e servidor (porta 3999).
# Rodar da raiz do repositório:  source .claude/skills/testar-painel/scripts/subir-local.sh
# Deixa exportadas DATABASE_URL, PAINEL_URL, PAINEL_EMAIL e PAINEL_SENHA (conta local de teste).
set -e
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS="${LOGS:-/tmp/painel-teste}"; mkdir -p "$LOGS"

# 1. Postgres
if ! pg_isready -q -h localhost 2>/dev/null; then
  if command -v pg_ctlcluster >/dev/null; then
    V=$(ls /etc/postgresql | sort -n | tail -1); pg_ctlcluster "$V" main start
  else
    echo "Postgres não instalado. Instale (ex.: apt-get install -y postgresql) e rode de novo."; return 1 2>/dev/null || exit 1
  fi
fi
su postgres -c "psql -tc \"select 1 from pg_roles where rolname='he'\"" | grep -q 1 || su postgres -c "psql -c \"create role he login password 'he' createdb\""
su postgres -c "psql -tc \"select 1 from pg_database where datname='he'\"" | grep -q 1 || su postgres -c "createdb -O he he"

# 2. Ambiente local (valores de teste, nada de produção)
export DATABASE_URL=postgres://he:he@localhost:5432/he
export APP_SECRET=$(printf 'x%.0s' {1..40}) PORT=3999 APP_ROLE=web NODE_ENV=development
export MEDX_BASE_URL=http://localhost:4555 MEDX_INTEGRATION_TOKEN=teste
# Segredo de teste do webhook da Meta: o funcional-local assina as mensagens simuladas com ele.
export WA_APP_SECRET=segredo-local-wa WA_VERIFY_TOKEN=verifica-local
export PAINEL_URL=http://localhost:3999 PAINEL_EMAIL=teste@exemplo.com PAINEL_SENHA=SenhaLocal12345

# 3. Build e processos (reinicia o servidor para aplicar as migrações novas)
npm run build >"$LOGS/build.log" 2>&1 || { echo "Build falhou: veja $LOGS/build.log"; return 1 2>/dev/null || exit 1; }
pkill -f "node dist/server/main.js" 2>/dev/null || true
pgrep -f "mock-medx.mjs" >/dev/null || nohup node "$AQUI/mock-medx.mjs" >"$LOGS/mock.log" 2>&1 &
nohup node dist/server/main.js >"$LOGS/servidor.log" 2>&1 &
for i in $(seq 1 60); do curl -sf localhost:3999/api/saude >/dev/null && break; sleep 0.5; done
curl -sf localhost:3999/api/saude >/dev/null || { echo "Servidor não subiu: veja $LOGS/servidor.log"; return 1 2>/dev/null || exit 1; }
node "$AQUI/admin-local.mjs"
echo "Painel local no ar em $PAINEL_URL (logs em $LOGS)"
set +e
