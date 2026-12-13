import type { Source } from './schemas';

export interface LinkResult {
  url: string;
  finalUrl: string;
  sourceIds: string[];
  status?: number;
  reachable: boolean;
  needsManualReview: boolean;
  timedOut: boolean;
  attempts: number;
  error?: string;
}

export interface LinkCheckDependencies {
  timeoutMs?: number;
  setTimeout?: (callback: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
  createAbortController?: () => AbortController;
}

const MANUAL_REVIEW_STATUSES = new Set([401, 403, 405, 429]);

// Some sites return HTTP 200 with an access interstitial instead
// of the requested document. A ranged response may still be incomplete, so the
// absence of this marker is not proof that the underlying document is available.
async function isAccessInterstitial(response: Response): Promise<boolean> {
  if (response.status !== 200 || !response.headers?.get('content-type')?.toLowerCase().includes('text/html') || !response.body) return false;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  try {
    while (bytes < 8192) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      text += decoder.decode(chunk.value.subarray(0, Math.max(0, 8192 - (bytes - chunk.value.byteLength))), { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  return text.includes('Toto opatření nám pomáhá chránit web před nadměrným automatizovaným přístupem')
    || /<title\b[^>]*>\s*bot detection\s*<\/title\s*>/i.test(text);
}

function sourceGroups(sources: readonly Pick<Source, 'id' | 'url'>[]): Array<{ url: string; sourceIds: string[] }> {
  const groups = new Map<string, string[]>();
  for (const source of sources) {
    const sourceIds = groups.get(source.url) ?? [];
    sourceIds.push(source.id);
    groups.set(source.url, sourceIds);
  }
  return [...groups].map(([url, sourceIds]) => ({ url, sourceIds }));
}

export async function checkExternalLinks(
  sources: readonly Pick<Source, 'id' | 'url'>[],
  fetcher: typeof fetch,
  dependencies: LinkCheckDependencies = {},
): Promise<LinkResult[]> {
  const timeoutMs = dependencies.timeoutMs ?? 15_000;
  const schedule = dependencies.setTimeout ?? ((callback: () => void, ms: number) => globalThis.setTimeout(callback, ms));
  const cancel = dependencies.clearTimeout ?? ((handle: unknown) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>));
  const createAbortController = dependencies.createAbortController ?? (() => new AbortController());

  const groups = sourceGroups(sources);
  const check = async ({ url, sourceIds }: typeof groups[number]): Promise<LinkResult> => {
    let lastError: unknown;
    let timedOut = false;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const controller = createAbortController();
      let attemptTimedOut = false;
      const timeout = schedule(() => {
        attemptTimedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const response = await fetcher(url, {
          method: 'GET',
          headers: { Range: 'bytes=0-0' },
          redirect: 'follow',
          signal: controller.signal,
        });
        const status = response.status;
        const needsManualReview = MANUAL_REVIEW_STATUSES.has(status) || await isAccessInterstitial(response);
        return {
          url,
          finalUrl: response.url || url,
          sourceIds,
          status,
          reachable: (status >= 200 && status < 400) || needsManualReview,
          needsManualReview,
          timedOut: false,
          attempts: attempt,
        };
      } catch (error) {
        lastError = error;
        timedOut ||= attemptTimedOut;
      } finally {
        cancel(timeout);
      }
    }

    return {
      url,
      finalUrl: url,
      sourceIds,
      reachable: false,
      needsManualReview: false,
      timedOut,
      attempts: 2,
      error: timedOut ? `Request timed out after ${timeoutMs}ms` : String(lastError),
    };
  };

  const results: LinkResult[] = new Array(groups.length);
  let next = 0;
  const consumeNextGroup = async () => {
    while (next < groups.length) {
      const index = next++;
      results[index] = await check(groups[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, groups.length) }, consumeNextGroup));
  return results;
}
