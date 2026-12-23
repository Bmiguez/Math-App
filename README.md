# Cálculo Ágil

Aplicativo web (PWA, mobile-first, offline) para treinar e executar cálculos mentais em reuniões de negócio: percentuais, margem/markup, regra de três, juros simples, somas e cálculos em sequência.

## Funcionalidades

- **Níveis de dificuldade livres** (1 Percentuais simples → 5 Números reais), com cenários de negócio em PT-BR. O app mantém um **nível recomendado**, que avança ao atingir **85%+ numa sessão de 10+ questões** nele ou acima.
- **Equações (achar o X)** nos 5 níveis: uma operação (`x + 15 = 40`), duas (`3x + 20 = 80`), x dos dois lados ou parênteses (`5x − 12 = 2x + 18`), coeficientes decimais de preço (`0,8x = 240`) e problemas de negócio (ponto de equilíbrio, meta de lucro, comparação de propostas). Toda resposta traz dica, passo a passo e prova real. Tempo: 8 s no nível 1 e 10 s nos demais. Também aparecem nas sessões mistas.
- **Contra-relógio** (6–10 s por questão conforme o nível) ou **treino livre**; cronômetro visível; feedback imediato (correto/errado) com tempo e resposta certa, e sempre um bloco **"Como resolver"** com atalho mental usando os números da questão, passo a passo e expressão do cálculo — também quando você acerta.
- **Treino por operação**: grade com as 9 operações, cada uma com ícone, cor própria e seu percentual de acerto.
- **Modo reunião**: calculadora de expressões (`20% de 500 - 50`, `1,2 mi × 15%`, `500 + 10%`), desconto/acréscimo, margem, preço-alvo, regra de três (direta/inversa) e juros simples.
- **Painel**: nível, acurácia, tempo médio com tendência, meta semanal editável, evolução da velocidade, acurácia por operação, pontos fracos e histórico das últimas 20 sessões.
- **Offline**: tudo roda localmente (IndexedDB + service worker). Sessões feitas offline entram numa fila e são sincronizadas ao reconectar.
- **Sessão persistente**: email/senha no primeiro acesso; depois o dispositivo permanece conectado.

Entrada numérica aceita `1.250,50`, `1250.5`, `15 mil`, `15k`, `2,5 mi`. Em celulares o app usa teclado numérico próprio (com teclas `mil` e `mi`).

## Design

Segue as Human Interface Guidelines da Apple (via [apple-design-skill](https://github.com/dickwu/apple-design-skill)): fonte do sistema com escala de estilos de texto em `rem`, contraste mínimo de 4,5:1 (valores anotados em `client/src/styles.css`), alvos de toque de 44px, conteúdo opaco agrupado e uma única camada de vidro translúcido (a barra de abas flutuante), com alternativa opaca para *reduzir transparência* e *aumentar contraste*. O exercício é uma tarefa focada: a barra de abas some e "Encerrar" fica no topo.

**Movimento**: animações curtas e sem bloquear a entrada — indicador que desliza nos seletores e na barra de abas, botões que "afundam" ao toque, conteúdo e títulos que entram ao trocar de aba, pergunta nova deslizando no exercício, ícone de resultado com leve mola, contadores e barras animados no resumo e no painel, e a linha do gráfico se desenhando. Com *reduzir movimento* ativado no sistema, tudo aparece sem animação.

**Identidade**: um único campo de cor forte (painel azul) marca o que importa em cada tela — próximo treino, pergunta, resultado e resumo —, verde-menta indica progresso sobre ele e cada operação tem cor e ícone próprios (`components/OpIcon.jsx`).

## Arquitetura

| Parte | Tecnologia |
|---|---|
| `client/` | React 19 + Vite, `vite-plugin-pwa` (Workbox), `idb` |
| `server/` | Node 22 + Express 5, SQLite nativo (`node:sqlite`), senhas com scrypt |

**Sincronização** (`POST /api/sync`): o cliente envia as sessões pendentes (idempotente por UUID) e o perfil, e recebe as sessões novas desde seu cursor. O nível é mesclado pelo máximo (só sobe); a meta semanal usa última escrita vence (`goalUpdatedAt`). Toda gravação vai primeiro ao IndexedDB, então a UI nunca espera a rede.

## Rodando

Requer Node 22.5+.

```bash
npm install
npm run build          # gera client/dist
npm run build:standalone --workspace client   # versão sem servidor em um único HTML
npm start              # API + app em http://localhost:3000
```

Desenvolvimento (dois terminais): `npm run dev:server` e `npm run dev` (Vite em :5173 com proxy de `/api`).

Variáveis do servidor: `PORT` (3000), `DB_FILE` (`server/data.db`), `STATIC_DIR` (`client/dist`). Em produção, sirva por HTTPS (necessário para service worker e instalação como app).

## Testes

```bash
npm test
```

- Cliente (Vitest): parser numérico, gerador (milhares de questões por nível/operação, checando consistência e tolerância), avaliador de expressões, regras de progressão, meta semanal e mesclagem de perfil.
- Servidor (`node:test`): cadastro/login/logout, token persistente, sync idempotente, mesclagem de perfil e isolamento entre usuários.

## Limitações conhecidas

- O primeiro login/cadastro exige internet (a senha é verificada no servidor).
- Não há recuperação de senha por email.
- O limitador de tentativas de login é em memória (suficiente para uma instância).
