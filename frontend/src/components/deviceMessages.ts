/** Le dernier message reçu ne contenait aucune mesure valide. */
export function hasNoValidMeasure({ last_seen, last_measure_at }: {
  last_seen: string | null; last_measure_at: string | null;
}): boolean {
  return last_seen !== null && (last_measure_at === null || Date.parse(last_seen) > Date.parse(last_measure_at));
}
