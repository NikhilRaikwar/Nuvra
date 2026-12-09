export function shouldRetryStatus(status: number) {
  return status === 429 || status >= 500;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * One retry for transport failures and 429/5xx. Callers that create work (POST a run)
 * should pass retries: 0.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<Response> {
  const { timeoutMs = 8_000, retries = 1, ...rest } = init;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...rest,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (shouldRetryStatus(response.status) && attempt < retries) {
        await delay(200 * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt >= retries) throw error;
      await delay(200 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Request failed.");
}
