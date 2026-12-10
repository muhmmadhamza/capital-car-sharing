/** 32 random hex characters. `getRandomValues` also works on plain-http development hosts, unlike `randomUUID`. */
export function newIdempotencyKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * One key per (purpose, method) attempt. It is kept while the outcome of a request is unknown, so a retry cannot
 * create a second payment, and dropped as soon as the server has given a definite answer.
 */
export function createKeyRing(generate: () => string = newIdempotencyKey) {
  const keys = new Map<string, string>();
  return {
    keyFor(attempt: string): string {
      let key = keys.get(attempt);
      if (!key) keys.set(attempt, (key = generate()));
      return key;
    },
    settle: () => keys.clear(),
  };
}
