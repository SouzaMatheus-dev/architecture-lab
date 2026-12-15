// Fragmento ilustrativo. O evento chega depois do commit da escrita.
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
