import knex from 'knex';
import type { Knex } from 'knex';
import type { DatabaseStatus } from './app.ts';
import type { DatabaseConfig } from './config.ts';

interface RawConnection {
  query(sql: string, callback: (error: Error | null) => void): void;
}

export function createDatabase(config: DatabaseConfig): Knex {
  const { socketPath, host, port, ...credentials } = config;
  return knex({
    client: 'mysql2',
    connection: {
      // A socket, when configured, replaces host and port (see DatabaseConfig.socketPath).
      ...(socketPath ? { socketPath } : { host, port }),
      ...credentials,
      charset: 'utf8mb4',
      // Times are UTC text (see time.ts); DECIMAL columns (coordinates, meters) come back as numbers.
      timezone: 'Z',
      dateStrings: true,
      decimalNumbers: true,
    },
    // Shared hosting: keep the pool small (the plan allows 20 entry processes and 1 GB of memory).
    pool: {
      min: 0,
      max: 5,
      // Every connection works in UTC, whatever the server's own time zone is.
      afterCreate: (connection: RawConnection, done: (error: Error | null, connection: RawConnection) => void) => {
        connection.query("SET time_zone = '+00:00'", (error) => done(error, connection));
      },
    },
  });
}

/** A database health check: "not_configured" without settings, "error" when MySQL does not answer. */
export function databaseCheck(db: Knex | null): () => Promise<DatabaseStatus> {
  return async () => {
    if (!db) return 'not_configured';
    try {
      await db.raw('SELECT 1');
      return 'ok';
    } catch (error) {
      console.error('Database check failed:', error instanceof Error ? error.message : error);
      return 'error';
    }
  };
}
