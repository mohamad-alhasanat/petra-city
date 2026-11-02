/** Runtime configuration, read from environment variables (on the server: the app's .env file). */
export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly user: string;
  readonly password: string;
}

export interface Config {
  readonly port: number;
  /** null when the database variables are not set (local development without MySQL). */
  readonly database: DatabaseConfig | null;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const { DATABASE_HOST, DATABASE_PORT, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD } = env;
  const database =
    DATABASE_NAME && DATABASE_USER && DATABASE_PASSWORD
      ? {
          host: DATABASE_HOST || 'localhost',
          port: Number(DATABASE_PORT || 3306),
          database: DATABASE_NAME,
          user: DATABASE_USER,
          password: DATABASE_PASSWORD,
        }
      : null;
  return { port: Number(env.PORT || 3000), database };
}
