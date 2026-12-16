using Microsoft.Data.Sqlite;

const int supportedSchemaVersion = 1;
var incompatible = args.Contains("contrato-incompativel", StringComparer.OrdinalIgnoreCase);
var dbPath = Path.Combine(Path.GetTempPath(), $"dlq-demo-{Guid.NewGuid():N}.db");

using (var connection = new SqliteConnection($"Data Source={dbPath}"))
{
    connection.Open();
    EnsureSchema(connection);
    SeedQueue(connection, incompatible);

    var consumer = new QueueConsumer(connection, supportedSchemaVersion);
    while (TryPeek(connection, out var next))
    {
        consumer.Process(next);
    }

    PrintSummary(connection);
}

SqliteConnection.ClearAllPools();
File.Delete(dbPath);

static void EnsureSchema(SqliteConnection connection)
{
    using var command = connection.CreateCommand();
    command.CommandText = """
        CREATE TABLE Entrada (
            EventId TEXT PRIMARY KEY,
            Payload TEXT NOT NULL,
            SchemaVersion INTEGER NOT NULL
        );

        CREATE TABLE Concluidos (
            EventId TEXT PRIMARY KEY,
            Payload TEXT NOT NULL,
            ProcessadoEm TEXT NOT NULL
        );

        CREATE TABLE Dlq (
            EventId TEXT PRIMARY KEY,
            Payload TEXT NOT NULL,
            Motivo TEXT NOT NULL,
            MovidoEm TEXT NOT NULL
        );
        """;
    command.ExecuteNonQuery();
}

static void SeedQueue(SqliteConnection connection, bool incompatible)
{
    Insert(connection, "evt-001", 1);
    Insert(connection, "evt-002", incompatible ? 2 : 1);
    Insert(connection, "evt-003", 1);
}

static void Insert(SqliteConnection connection, string eventId, int schemaVersion)
{
    using var command = connection.CreateCommand();
    command.CommandText = """
        INSERT INTO Entrada (EventId, Payload, SchemaVersion)
        VALUES ($eventId, $payload, $schemaVersion);
        """;
    command.Parameters.AddWithValue("$eventId", eventId);
    command.Parameters.AddWithValue("$schemaVersion", schemaVersion);
    command.Parameters.AddWithValue(
        "$payload",
        $$"""{"eventId":"{{eventId}}","schemaVersion":{{schemaVersion}}}""");
    command.ExecuteNonQuery();
}

static bool TryPeek(SqliteConnection connection, out QueueEvent next)
{
    using var command = connection.CreateCommand();
    command.CommandText = """
        SELECT EventId, Payload, SchemaVersion
        FROM Entrada
        ORDER BY EventId
        LIMIT 1;
        """;
    using var reader = command.ExecuteReader();
    if (!reader.Read())
    {
        next = default!;
        return false;
    }

    next = new QueueEvent(
        reader.GetString(0),
        reader.GetString(1),
        reader.GetInt32(2));
    return true;
}

static void PrintSummary(SqliteConnection connection)
{
    Console.WriteLine("Destinos:");
    PrintTable(connection, "Concluidos", "EventId");
    PrintTable(connection, "Dlq", "EventId");
    var pending = Scalar(connection, "SELECT COUNT(*) FROM Entrada;");
    Console.WriteLine($"Entrada pendente: {pending}");
}

static void PrintTable(SqliteConnection connection, string table, string idColumn)
{
    using var command = connection.CreateCommand();
    command.CommandText = $"SELECT {idColumn} FROM {table} ORDER BY {idColumn};";
    using var reader = command.ExecuteReader();
    while (reader.Read())
    {
        Console.WriteLine($"  {table}: {reader.GetString(0)}");
    }
}

static long Scalar(SqliteConnection connection, string sql)
{
    using var command = connection.CreateCommand();
    command.CommandText = sql;
    return (long?)command.ExecuteScalar() ?? 0;
}

readonly record struct QueueEvent(string Id, string Payload, int SchemaVersion);

sealed class QueueConsumer(SqliteConnection connection, int supportedSchemaVersion)
{
    public void Process(QueueEvent evento)
    {
        if (evento.SchemaVersion != supportedSchemaVersion)
        {
            MoveToDlq(evento.Id, "SchemaVersion não suportada");
            return;
        }

        using var transaction = connection.BeginTransaction();

        using var complete = connection.CreateCommand();
        complete.Transaction = transaction;
        complete.CommandText = """
            INSERT INTO Concluidos (EventId, Payload, ProcessadoEm)
            VALUES ($eventId, $payload, $agora);

            DELETE FROM Entrada WHERE EventId = $eventId;
            """;
        complete.Parameters.AddWithValue("$eventId", evento.Id);
        complete.Parameters.AddWithValue("$payload", evento.Payload);
        complete.Parameters.AddWithValue(
            "$agora",
            DateTimeOffset.UtcNow.ToString("O"));
        complete.ExecuteNonQuery();
        transaction.Commit();
    }

    void MoveToDlq(string eventId, string motivo)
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

        mover.Parameters.AddWithValue("$eventId", eventId);
        mover.Parameters.AddWithValue("$motivo", motivo);
        mover.Parameters.AddWithValue(
            "$agora",
            DateTimeOffset.UtcNow.ToString("O"));

        mover.ExecuteNonQuery();
        transaction.Commit();
    }
}