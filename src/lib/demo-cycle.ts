/** Advance a lifecycle status through its flow. Terminal (last) states never wrap around. */
export function cycle<T extends string>(flow: readonly T[], current: string): T {
  const idx = flow.indexOf(current as T);
  if (idx === -1) return flow[0];
  // Terminal state: do NOT wrap around back to the beginning without explicit reset.
  if (idx >= flow.length - 1) return flow[flow.length - 1];
  return flow[idx + 1];
}
