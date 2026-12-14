# Clínica HE — regras do projeto

## Ajuda "?" (obrigatório em toda mudança de tela)

Todo botão, aba, campo importante e funcionalidade do painel tem um ícone **?** ao lado. Ao clicar, abre
um balão com: o que é, **para que serve**, **como usar** (passo a passo) e, se fizer sentido, uma dica.

- Componente: `web/src/ajuda/Ajuda.tsx` → `<Ajuda id="area.tela.coisa" />` (use `claro` sobre fundo escuro).
- Textos: `web/src/ajuda/textos/<area>.ts` (geral, atendimento, agenda, retorno, estoque, financeiro, sistema).
- **Ao criar** um botão/tela/funcionalidade: coloque o `<Ajuda>` e escreva o texto.
- **Ao alterar** o comportamento: atualize o texto do `?` correspondente na mesma mudança.
- **Ao remover**: remova o `<Ajuda>` e o texto (o teste `src/server/ajuda.test.ts` acusa texto sem uso).
- Linguagem: extremamente simples, para quem nunca usou o sistema. Frases curtas, verbos no imperativo
  ("Clique em…", "Digite…"), sem siglas nem termos técnicos sem explicar.
- Botões repetidos em cada linha de uma tabela: um `?` só, no cabeçalho, explicando todos.
  Cancelar/Fechar/Ok não precisam de `?` próprio. Os itens do menu lateral não levam `?` (o título de cada
  tela já tem o dele).
- Um id que não existe nos textos não compila (`ChaveAjuda`).

## Outras regras

- NUNCA mudar layout, design, cores, tamanhos, organização, textos ou a frase abaixo da logo sem pedido ou permissão explícita do usuário. Mudar só o que foi pedido; se uma melhoria parecer útil, sugerir e esperar o ok.
- Toda entrega adiciona uma entrada no topo de `web/src/novidades.ts`.
- Antes de commitar: `npx tsc --noEmit -p tsconfig.web.json`, `npx tsc --noEmit -p tsconfig.server.json`,
  `npm test` e `npm run build`.

## Testes

- Bateria completa na skill `testar-painel` (`.claude/skills/testar-painel/SKILL.md`): código, permissões por perfil,
  funcionalidades (só local), todas as telas com todos os "?" e conferência só de leitura da produção após o Redeploy.
- Toda funcionalidade nova ganha o seu teste na skill na mesma entrega.
