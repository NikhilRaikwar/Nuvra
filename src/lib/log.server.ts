/** One JSON object per line. Do not pass profile text, prompts, or secrets. */
export function logEvent(event: string, fields: Record<string, unknown> = {}) {
  const payload = {
    ts: new Date().toISOString(),
    event,
    ...fields,
  };
  console.log(JSON.stringify(payload));
}
