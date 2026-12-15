export const sharedOrderSource = `// Fragmento ilustrativo. Aprovar e consultar usam o mesmo pedido.
// Não há resumo separado. A consulta lê a linha que o comando confirmou.
// Isso basta quando a tela e a regra precisam da mesma forma.

await using var transaction =
    await dbContext.Database.BeginTransactionAsync(cancellationToken);

var order = await dbContext.Orders.SingleAsync(item => item.Id == orderId, cancellationToken);
order.Approve();

await dbContext.SaveChangesAsync(cancellationToken);
await transaction.CommitAsync(cancellationToken);

var view = await dbContext.Orders.AsNoTracking()
    .SingleAsync(item => item.Id == orderId, cancellationToken);
`;

export const sameDatabaseSource = `// Fragmento ilustrativo. O comando grava o pedido e o resumo na mesma transação.
// A consulta lê o resumo e não chama Approve.
// Outro banco e uma fila não fazem parte deste caminho.
// O resumo poderia ser uma consulta sobre a tabela do pedido.
// A segunda tabela só torna os dois modelos visíveis.

await using var transaction =
    await dbContext.Database.BeginTransactionAsync(cancellationToken);

var order = await dbContext.Orders.SingleAsync(item => item.Id == orderId, cancellationToken);
order.Approve();

var summary = await dbContext.OrderSummaries
    .SingleAsync(item => item.OrderId == orderId, cancellationToken);
summary.Status = order.Status;
summary.Version = order.Version;

await dbContext.SaveChangesAsync(cancellationToken);
await transaction.CommitAsync(cancellationToken);

var view = await dbContext.OrderSummaries.AsNoTracking()
    .SingleAsync(item => item.OrderId == orderId, cancellationToken);
`;

export const projectorSource = `// Fragmento ilustrativo. O evento chega depois do commit da escrita.
// Gravar o pedido e a intenção de publicar na mesma transação é o Outbox.
// O ack do broker fica fora dessa transação.
// Esta versão soma o total de novo se o evento repetir,
// aplica um v3 mesmo com a leitura no v1
// e não relê a escrita antes de reconstruir a projeção.
// Ignorar a repetição é o assunto da Inbox. Replay de histórico é Event Sourcing.

summary.Status = message.Status;
summary.Version = message.Version;
summary.ApprovedTotal += message.Total;

await dbContext.SaveChangesAsync(cancellationToken);
`;

export const cqrsArticle = {
  problem: {
    id: "problema",
    title: "Problema",
    paragraphs: [
      "O pedido 1042, de Ana, vale R$ 350,00. Aprovar esse pedido e consultar o estado são operações diferentes. No modelo compartilhado, as duas passam pelo mesmo objeto e pela mesma linha.",
      "Quando a tela precisa de um resumo e o comando precisa da regra, o mesmo objeto passa a servir aos dois. CQRS separa esses modelos. Ele não pede outro banco, outra fila nem Event Sourcing para existir.",
    ],
  },
  comparison: {
    id: "antes-e-depois",
    title: "Antes e depois",
    paragraphs: [
      "Sem CQRS, a API carrega o pedido, aprova e, na consulta, lê a mesma linha. O resultado aparece na hora. A tela fica presa à forma do comando.",
      "Com CQRS no mesmo banco, o comando grava o pedido e o resumo na mesma transação. A consulta lê o resumo e não chama a regra. Com projeção assíncrona, a escrita pode estar Aprovado v2 enquanto a consulta ainda devolve Pendente v1.",
      "CQS separa o método: um comando muda o estado e uma consulta não. CQRS separa os objetos. O comando e a consulta deixam de dividir o mesmo modelo.",
    ],
  },
  flow: {
    id: "fluxo",
    title: "Como ler a simulação",
    paragraphs: [
      "Os controles percorrem eventos já definidos. O relógio da tela só regula a velocidade visual. A sequência não depende de um banco nem de um broker reais.",
      "A arquitetura troca o desenho e recomeça a execução. No caminho com projeção, uma falha troca o roteiro inteiro.",
    ],
  },
  tradeoffs: {
    id: "tradeoffs",
    title: "Prós e contras",
    pros: [
      "O comando concentra a regra. A consulta devolve uma visão e não muda o pedido.",
      "Cada lado pode ter a própria forma e, se for o caso, o próprio armazenamento.",
      "No mesmo banco, a consulta pode ver o commit na mesma hora.",
    ],
    cons: [
      "Dois modelos precisam ser mantidos, mesmo quando a tela e a regra ainda coincidem.",
      "A projeção assíncrona abre uma janela em que a consulta mostra o estado anterior.",
      "Entrega, ordem, duplicidade e reconstrução não vêm com o CQRS. Cada uma é outra decisão.",
    ],
  },
  whenToUse: {
    id: "quando-usar",
    title: "Quando usar",
    paragraphs: [
      "Use CQRS num contexto em que a forma da tela e a regra do comando já se atrapalham, ou em que leitura e escrita pedem caminhos diferentes. Não use como evolução obrigatória de um CRUD que ainda cabe num modelo só.",
    ],
    use: [
      "A consulta precisa de um resumo que o modelo de comando não deve carregar.",
      "Leitura e escrita têm ritmos diferentes e o time aceita operar a projeção.",
      "A separação fica num contexto, não no sistema inteiro.",
    ],
    avoid: [
      "A tela e a regra usam a mesma forma do pedido.",
      "A consulta precisa ver o commit, e a projeção foi desenhada assíncrona sem tratar essa janela.",
      "O domínio é simples e a separação só acrescenta peças.",
    ],
  },
  example: {
    intro:
      "O modelo compartilhado aprova e consulta o mesmo pedido. No mesmo banco, o comando grava o resumo na mesma transação e a consulta não chama Approve. O projetor simplificado não protege repetição, não segura lacuna de versão e não relê a escrita antes de reconstruir.",
    files: [
      { filename: "SharedOrder.cs", source: sharedOrderSource },
      { filename: "SameDatabase.cs", source: sameDatabaseSource },
      { filename: "ProjectOrderApproved.cs", source: projectorSource },
    ],
  },
  accuracy: {
    id: "precisao",
    title: "O que o CQRS não garante",
    items: [
      "Não exige outro banco, fila, microsserviço nem MediatR.",
      "Não é Event Sourcing. A escrita deste laboratório guarda o estado atual do pedido.",
      "Não torna a projeção exatamente uma vez, nem ordena a fila, nem torna o projetor idempotente.",
      "Consistência imediata cabe no mesmo banco. A defasagem aparece quando a atualização da leitura é assíncrona.",
      "Não garante desempenho nem escala melhores. A separação só abre a possibilidade de otimizar os lados.",
      "A consulta não aplica a regra de aprovação. Ela também não corrige sozinha uma projeção errada.",
      "O ack do broker fica fora da transação da escrita.",
      "A tabela de eventos acompanha a entrega. Ela não reconstrói o histórico, e a Outbox também não.",
    ],
  },
  related: [
    {
      href: "/patterns/transactional-outbox",
      label: "Transactional Outbox",
      detail:
        "grava a mudança do pedido e a intenção de publicar na mesma transação. O ack do broker continua fora dela.",
    },
    {
      href: "/patterns/transactional-inbox",
      label: "Transactional Inbox",
      detail:
        "grava o identificador da entrega junto com o efeito. É o que impede o total aprovado de somar duas vezes.",
    },
    {
      href: "/patterns/saga",
      label: "Saga",
      detail:
        "coordena pagamento, estoque e envio. A consulta pode mostrar o passo do processo, sem coordená-lo.",
    },
    {
      href: "/patterns/event-sourcing",
      label: "Event Sourcing",
      detail:
        "ainda não tem simulação. O replay da projeção depende de um histórico de fatos, que este laboratório não guarda.",
    },
  ],
  exercise: [
    {
      question:
        "No modelo compartilhado, a consulta feita depois do commit devolve qual versão? Por que esse desenho pode bastar?",
      answer:
        "Devolve Aprovado v2. A consulta lê a mesma linha que o comando acabou de confirmar. Quando a tela e a regra usam a mesma forma, separar os modelos não muda o resultado de negócio.",
    },
    {
      question:
        "No CQRS com o mesmo banco, o resumo já está Aprovado v2 antes da consulta. A consulta alterou o pedido?",
      answer:
        "Não. O comando gravou o pedido e o resumo na mesma transação. A consulta só lê o resumo. CQRS neste desenho não precisa de outro banco nem de fila.",
    },
    {
      question:
        "Na projeção assíncrona, a escrita está Aprovado v2 e a consulta devolve Pendente v1. A aprovação falhou?",
      answer:
        "Não. O commit da escrita concluiu. A leitura ainda mostra o v1 porque o projetor não aplicou o evento. A janela é da propagação. Uma consulta nova, depois da projeção, devolve o v2. A resposta já dada não muda sozinha.",
    },
    {
      question:
        "O mesmo OrderApproved é aplicado de novo e o total aprovado vai a R$ 700,00. O pedido também duplica?",
      answer:
        "Não. O pedido continua Aprovado v2, porque gravar o mesmo estado não cria outro pedido. O total soma porque é um acumulador. A proteção é reconhecer a entrega, como na Inbox. O CQRS não faz isso sozinho.",
    },
    {
      question:
        "O v3 incremental é aplicado e, depois, o v2 atrasado grava Aprovado. O que a consulta devolve, e o que a escrita tem?",
      answer:
        "A consulta devolve Aprovado v2. A escrita continua Enviado v3. Sem o controle de versão, o evento atrasado regride a projeção. Se o v3 espera o v2, a leitura passa por Aprovado e só então chega a Enviado.",
    },
    {
      question:
        "A projeção some e a escrita está no v3. A tabela de eventos deste laboratório basta para refazer a leitura?",
      answer:
        "Não. Essa tabela acompanha a entrega. Ela não é um event store. A reconstrução do cenário lê o estado atual da escrita e recusa uma cópia do v2 feita antes do envio. Replay e snapshot são outras estratégias. Event Sourcing é outro módulo.",
    },
  ],
};
