if (evento.SchemaVersion != 1)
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