// Contenedor DI muy simple
export class Container {
  private readonly registry = new Map<string, unknown>();

  set<T>(key: string, value: T) {
    this.registry.set(key, value as unknown);
  }

  get<T>(key: string): T {
    if (!this.registry.has(key)) throw new Error(`Dependencia no encontrada: ${key}`);
    return this.registry.get(key) as T;
  }

  has(key: string) {
    return this.registry.has(key);
  }
}
