// Fragmento ilustrativo. Aprovar e consultar usam o mesmo pedido.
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
