type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export class Logger {
  constructor(private scope: string) {}

  // Prefijo fijo solicitado por el usuario
  private prefix() {
    return '[W1ngCore]';
  }

  private fmt(msg: string) {
    return `${this.prefix()} ${msg}`;
  }

  debug(msg: string, ...args: unknown[]) {
    console.debug(this.fmt(msg), ...args);
  }
  info(msg: string, ...args: unknown[]) {
    console.info(this.fmt(msg), ...args);
  }
  warn(msg: string, ...args: unknown[]) {
    console.warn(this.fmt(msg), ...args);
  }
  error(msg: string, ...args: unknown[]) {
    console.error(this.fmt(msg), ...args);
  }
}

export const createLogger = (scope: string) => new Logger(scope);
