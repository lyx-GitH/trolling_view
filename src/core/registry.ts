import { DataProvider } from "./types";

/**
 * Global registry mapping source names to their DataProvider implementations.
 */
const providers = new Map<string, DataProvider>();

export function registerProvider(provider: DataProvider): void {
  providers.set(provider.name.toUpperCase(), provider);
}

export function getProvider(source: string): DataProvider {
  const provider = providers.get(source.toUpperCase());
  if (!provider) {
    throw new Error(
      `No data provider registered for source "${source}". ` +
      `Available: [${[...providers.keys()].join(", ")}]`,
    );
  }
  return provider;
}

export function listProviders(): string[] {
  return [...providers.keys()];
}
