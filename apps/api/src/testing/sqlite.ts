// A Knex database on SQLite, built into Node 22.5+ (node:sqlite), for the tests and for local development
// without MySQL. Never used on the server (Node 20 there has no node:sqlite) and not part of server.cjs.
//
// Knex has no node:sqlite dialect, so this reuses its better-sqlite3 dialect with a small adapter that gives
// node:sqlite the few better-sqlite3 methods Knex calls.
import { DatabaseSync } from 'node:sqlite';
import type { StatementSync } from 'node:sqlite';
import knex from 'knex';
import type { Knex } from 'knex';
// @ts-expect-error -- Knex ships no type declarations for its dialect classes.
import BetterSqlite3Client from 'knex/lib/dialects/better-sqlite3/index.js';

type Binding = null | number | bigint | string | Uint8Array;

class Statement {
  readonly reader: boolean;
  private readonly statement: StatementSync;
  constructor(statement: StatementSync) {
    this.statement = statement;
    this.reader = statement.columns().length > 0;
  }
  all(bindings: Binding[]) {
    return this.statement.all(...bindings);
  }
  run(bindings: Binding[]) {
    return this.statement.run(...bindings);
  }
}

class Connection {
  private readonly db: DatabaseSync;
  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    // Enforce foreign keys like MySQL does.
    this.db.exec('PRAGMA foreign_keys = ON');
  }
  prepare(sql: string) {
    return new Statement(this.db.prepare(sql));
  }
  close() {
    this.db.close();
  }
}

class NodeSqliteClient extends (BetterSqlite3Client as new (config: Knex.Config) => object) {
  _driver() {
    return Connection;
  }
}

/** A SQLite database: in memory by default, or a file (local development). */
export function createSqliteDatabase(filename = ':memory:'): Knex {
  return knex({
    client: NodeSqliteClient as unknown as typeof Knex.Client,
    connection: { filename },
    useNullAsDefault: true,
    // One connection: every connection to ":memory:" would be a separate, empty database.
    pool: { min: 1, max: 1 },
  });
}
