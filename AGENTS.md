# AGENTS.md

Regras comuns para agentes e revisores do Architecture Lab. Instruções de papel ficam em `docs/agents/` e não podem contradizer este arquivo.

## Produto

Ensinar padrões de arquitetura com simulações reproduzíveis, cenários de falha e exemplos em .NET. O conceito é independente de linguagem. O exemplo concreto não redefine o conceito.

O aluno pode ser novo na área, leigo ou da área de negócio. A animação é a aula: o movimento mostra a causa e o efeito, e o texto nomeia o que a tela já mostrou. Todos os fluxos publicados andam juntos. Uma linha que não acompanha o evento falha o ensino.

O MVP é uma aplicação web estática e interativa. Não adicionar autenticação, banco da plataforma, execução de código enviado pelo usuário, Kafka real ou geração autônoma de conteúdo em produção.

## Stack

- Next.js e TypeScript em `apps/web`
- Motor puro em `packages/simulation-engine`
- Conteúdo em `content`
- Zod nos contratos do motor
- Vitest para regras e transições
- Playwright para os fluxos de tela
- Biome para lint e formato
- pnpm como gerenciador

## Separação

- Conteúdo explica o problema, os trade-offs e o exemplo.
- A definição da simulação descreve componentes, eventos e falhas.
- A interface desenha o estado. Ela não decide a próxima verdade do cenário.
- O motor não importa React.
- Temporizadores só controlam a velocidade visual. A sequência vem dos comandos `stepForward`, `stepBack`, `goTo` e da falha selecionada.

## Código

- Identificadores, arquivos e tipos em inglês.
- Texto visível ao aluno em português do Brasil.
- Cada padrão tem um slug estável e uma URL `/patterns/<slug>`.
- Uma falha ativa substitui o roteiro inteiro e reinicia a execução.
- Falhas do mesmo padrão são mutuamente exclusivas.
- Mudança de arquitetura relevante entra em `docs/adr` antes de se espalhar pelo código.

## Precisão técnica

- Não afirmar que o Transactional Outbox garante entrega exatamente uma vez.
- Deixar visível a janela entre o ack do broker e a atualização da Outbox.
- Tratar consumidor idempotente como parte do desenho, não como detalhe opcional.
- Nomear simplificações didáticas, inclusive limites de retry e a escolha entre polling e CDC.
- O exemplo .NET deve usar a mesma transação local para o pedido e a mensagem. O dispatcher simplificado deve dizer o que falta para produção.
- No caminho sem o padrão, as duas ordens da operação partida ficam visíveis. No Outbox: pedido sem evento e evento sem pedido. No Inbox: efeito repetido e ack sem efeito. Na Saga: efeito sem o processo e processo sem o efeito.
- A Saga não torna o processo exatamente uma vez nem isolado. A compensação é outro passo local, e também pode falhar. O participante precisa reconhecer uma repetição.
- O CQRS separa o modelo que altera o estado do modelo que responde à consulta. Ele não exige outro banco, fila, microsserviço, MediatR nem Event Sourcing. CQS separa métodos; CQRS separa modelos. No mesmo banco, a consulta pode ver o commit. A defasagem aparece quando a projeção é assíncrona. O modelo compartilhado permanece um caminho suficiente e não recebe falha inventada. Na projeção, a escrita pode já estar confirmada enquanto a consulta devolve o estado anterior. Duplicidade, ordem e reconstrução não vêm com o padrão: um acumulador repete o efeito, um evento incremental atrasado pode regredir a leitura, e a tabela de entrega não é um event store.
- Cada laboratório mostra, no cenário, o problema do caminho sem o padrão e o que o padrão quer melhorar. As duas frases permanecem visíveis. A marca "Em tela" indica qual caminho o diagrama está percorrendo.

## Interface

- Os controles de reprodução são botões com nome acessível. A velocidade fica na mesma linha, com o rótulo alinhado ao centro dos botões.
- O estado dos componentes existe em texto, além do diagrama.
- A narrativa da etapa atual usa uma região `aria-live`.
- O laboratório funciona com teclado: Espaço e setas. O atalho fica inativo com o foco em botão, link, campo ou no resumo de um exercício.
- Respeitar `prefers-reduced-motion`.
- O diagrama pode ser ampliado. A lista de estados continua disponível em telas estreitas.
- A animação é o principal meio de ensino, em todo fluxo publicado: com o padrão, sem ele e em cada falha.
- A aresta acesa da etapa segue o evento dessa etapa, da origem para o destino, saindo do lado do nó que aponta para o destino. Outra aresta acesa pode acompanhar um segundo movimento do mesmo passo. Menos movimento tira o tracejado e mantém a aresta acesa.
- Cada caminho tem o próprio desenho, e a coordenada de cada nó fica no conteúdo desse caminho. O componente do diagrama não cita o slug do padrão. Um segundo participante de uma corrida é um nó próprio quando a falha anima essa corrida. O primeiro permanece visível.
- O laboratório se lê em quatro passos: cenário, percurso, o que acontece agora e registros.
- O percurso mostra a trilha inteira, sem rolagem horizontal. Cada etapa é um botão com o nome. A frase da etapa atual fica numa faixa abaixo da trilha, na largura da página, com uma marca que permanece. O número distingue o que já passou, a etapa atual e o que vem depois.
- A seção "Como ler a simulação" fica antes do laboratório, em toda página de padrão, inclusive na página planejada, com os mesmos quatro passos da home. O texto de abertura usa a largura da página. Os quatro passos ficam numa faixa abaixo. A página planejada diz que a simulação ainda não existe.
- Cada troca de etapa destaca o painel ao lado do diagrama. O destaque traz o número da etapa e uma marca persistente. A animação some quando o usuário pede menos movimento.
- Cada padrão publicado tem um conjunto de exercícios. As questões cobrem o que o padrão não garante. Nos módulos de operação partida, cobrem também as duas ordens. Cada questão é numerada e abre a própria resposta.
- Outbox, Inbox e Saga declaram, no caminho sem o padrão, as duas falhas da operação partida. O teste do catálogo lê essa declaração nesses módulos. O CQRS pode publicar mais de um caminho com o padrão quando as garantias diferem. O modelo compartilhado não declara falha inventada.
- Catálogo e home ligam cada padrão, inclusive o planejado, à própria página. A home mostra a lista inteira. No catálogo, o título da página é seguido pelos títulos dos módulos, sem pular nível.
- O botão de copiar exemplo inclui o nome do arquivo. O zoom do diagrama fala português: Ampliar, Reduzir e Ajustar à tela.
- A página inexistente usa o título "Página não encontrada".
- A marca do cabeçalho e o ícone do site usam o mesmo selo.

## Comandos oficiais

```bash
corepack pnpm install
corepack pnpm dev
corepack pnpm test
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm build
corepack pnpm test:e2e
```

## Pull request

Uma tarefa só termina com evidência:

- testes do comportamento alterado passando;
- `pnpm typecheck` e `pnpm lint` sem erro;
- build quando a mudança afeta a aplicação;
- para fluxo de tela, verificação no navegador ou Playwright;
- descrição do que mudou e de como foi validado.

Não misturar dependência nova, workflow e conteúdo didático no mesmo pull request sem necessidade. Não colocar segredo no repositório.

## Publicação

Toda mudança entra em `main` por pull request. A branch principal não recebe commit direto.

Cada publicação gera uma GitHub Release com tag `vX.Y.Z`. As notas dizem o que o aluno passa a ver e apontam o site. A Vercel publica a partir de `main` depois do merge. Não fazer deploy de produção por fora desse fluxo.

## Conclusão

O motor recebe outro padrão como nova definição e novo conteúdo, sem reescrever estados, controles ou o diagrama. Outbox, Inbox, Saga e CQRS já entram assim.
