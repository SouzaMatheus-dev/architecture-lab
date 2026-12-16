export const dlqMoveSource = `if (evento.SchemaVersion != 1)
{
    using var transaction = connection.BeginTransaction();

    using var mover = connection.CreateCommand();
    mover.Transaction = transaction;
    mover.CommandText = """
        INSERT INTO Dlq (EventId, Payload, Motivo, MovidoEm)
        SELECT EventId, Payload, $motivo, $agora
        FROM Entrada
        WHERE EventId = $eventId;

        DELETE FROM Entrada WHERE EventId = $eventId;
        """;

    mover.Parameters.AddWithValue("$eventId", evento.Id);
    mover.Parameters.AddWithValue(
        "$motivo", "SchemaVersion não suportada");
    mover.Parameters.AddWithValue(
        "$agora", DateTimeOffset.UtcNow.ToString("O"));

    mover.ExecuteNonQuery();
    transaction.Commit();
    return;
}
`;

export const dlqArticle = {
  problem: {
    id: "problema",
    title: "Problema",
    paragraphs: [
      "Um lote de eventos chega ao consumidor. Um deles usa uma versão de contrato que o código não entende. A validação recusa o payload antes de qualquer efeito de negócio.",
      "Sem rota de isolamento, a mensagem inválida ocupa a frente da fila. Retries transitórios repetem a mesma recusa e o restante do lote não avança.",
    ],
  },
  comparison: {
    id: "antes-e-depois",
    title: "Antes e depois",
    paragraphs: [
      "Sem DLQ, evt-002 permanece na cabeça da fila depois da falha de validação. evt-003 aguarda atrás e não é processado.",
      "Com DLQ, a mensagem inválida sai da fila principal numa transação local, preserva payload e motivo, e o consumidor continua com evt-003.",
    ],
  },
  flow: {
    id: "fluxo",
    title: "Como ler a simulação",
    paragraphs: [
      "Use Fluxo normal para ver as três solicitações com a versão 1 do contrato. Escolha Contrato incompatível antes de iniciar para preparar evt-002 com a versão 2.",
      "Avance etapa a etapa ou use Iniciar com a velocidade desejada. A tabela DLQ em Registros mostra payload, EventId, motivo e horário quando houver isolamento.",
      "Ative uma falha para trocar o roteiro inteiro e reiniciar a execução. Espaço e setas controlam o laboratório quando o foco não está em botão, link ou campo.",
    ],
  },
  tradeoffs: {
    id: "tradeoffs",
    title: "Prós e contras",
    pros: [
      "Erros permanentes de validação não bloqueiam o restante do lote.",
      "Payload original e motivo ficam disponíveis para investigação.",
      "O time pode corrigir o produtor ou reprocessar manualmente depois.",
    ],
    cons: [
      "A DLQ exige processo operacional: alertas, revisão e eventual republicação.",
      "Isolar não corrige o contrato nem substitui versionamento explícito.",
      "Com broker externo, a confirmação do encaminhamento e da mensagem original precisa ser definida.",
    ],
  },
  whenToUse: {
    id: "quando-usar",
    title: "Quando usar",
    paragraphs: [
      "Use quando falhas de validação são permanentes, independentes entre mensagens e o fluxo principal não pode ficar parado atrás de um payload irreparável.",
    ],
    use: [
      "A fila mistura solicitações independentes, como emissões de nota distintas.",
      "O consumidor valida contrato ou schema antes de gravar efeito.",
      "O time consegue inspecionar mensagens isoladas sem perdê-las.",
    ],
    avoid: [
      "Todo erro é transitório e um retry com backoff resolve.",
      "Mensagens são estritamente ordenadas e não podem ser puladas.",
      "Não há processo para esvaziar ou revisar a DLQ.",
    ],
  },
  example: {
    intro:
      "O exemplo em examples/DlqEventoInvalido usa SQLite para representar fila e DLQ. A transação local move a linha inválida e remove a entrada. Com broker real, a mesma decisão precisa alinhar ack, republicação e confirmação do envio à DLQ.",
    files: [{ filename: "DlqMove.cs", source: dlqMoveSource }],
  },
  accuracy: {
    id: "precisao",
    title: "O que a DLQ não garante",
    items: [
      "Não corrige automaticamente o produtor nem evita novos eventos inválidos.",
      "Não substitui monitoramento: alguém precisa olhar a DLQ e decidir o próximo passo.",
      "Isolar com sucesso no banco local não define sozinho o comportamento do broker.",
      "Retries com limite continuam necessários para falhas transitórias; a DLQ é para erro permanente.",
      "A ordem entre evt-002 e evt-003 neste laboratório é didática; filas reais podem ter partições e garantias diferentes.",
    ],
  },
  related: [
    {
      href: "/patterns/retry",
      label: "Retry",
      detail: "repete falhas transitórias antes de desistir",
    },
    {
      href: "/patterns/transactional-inbox",
      label: "Transactional Inbox",
      detail: "protege o efeito quando a entrega se repete",
    },
    {
      href: "/patterns/transactional-outbox",
      label: "Transactional Outbox",
      detail: "publica depois do commit local",
    },
  ],
  exercise: [
    {
      question:
        "evt-002 falha na validação e evt-003 ainda está na fila. Por que um retry automático não resolve o cenário de contrato incompatível?",
      answer:
        "Porque a versão 2 continuará inválida em toda nova tentativa. O erro é permanente até o produtor corrigir o contrato ou o time mover a mensagem para tratamento manual.",
    },
    {
      question: "A DLQ deve apagar o payload para economizar espaço assim que a falha é conhecida?",
      answer:
        "Não para investigação. O valor da DLQ é preservar o conteúdo original e o motivo para entender o que o produtor enviou e por que o consumidor recusou.",
    },
    {
      question:
        "Depois de isolar evt-002, o consumidor processa evt-003. Isso significa que a DLQ garante entrega exatamente uma vez no fluxo principal?",
      answer:
        "Não. A DLQ só tira um erro permanente do caminho feliz. Garantias de entrega e idempotência continuam sendo decisões do broker e do desenho do consumidor.",
    },
    {
      question:
        "Uma falha transitória de banco durante o processamento deve ir para a DLQ na primeira recusa?",
      answer:
        "Em geral não. Falha transitória pede retry com limite e backoff. A DLQ combina com erro que não se corrige repetindo a mesma operação, como schema incompatível.",
    },
    {
      question: "No caminho sem DLQ, evt-003 não é concluído. Que decisão operacional isso força?",
      answer:
        "Remover ou corrigir manualmente a mensagem na frente da fila, ou pausar o consumidor, antes que o restante do lote avance.",
    },
  ],
};
