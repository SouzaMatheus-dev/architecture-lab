// Fragmento ilustrativo. O comando grava o pedido e o resumo na mesma transação.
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
