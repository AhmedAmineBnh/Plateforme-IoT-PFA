import type { Device } from '../api/devices';
import type { OverviewDevice } from '../api/overview';
import type { Profile } from '../api/profiles';

type MeasurementKey = { key: string; unit: string; min?: number | null; max?: number | null };
type ProfileMeasurements = { keys: MeasurementKey[]; allowCustomKey: boolean };

export type MeasurementSource = ProfileMeasurements & { id: number; name: string };

function validKey(key: string): boolean {
  return key.length > 0 && Array.from(key).length <= 100 && !key.includes('\0');
}

function profileMeasurements(profile: Profile): ProfileMeasurements {
  const mapping = Object.entries(profile.mapping ?? {});
  if (mapping.length > 0) {
    const keys = mapping.filter(([key]) => validKey(key)).map(([key, rule]) => {
      return { key, unit: rule.unit?.trim() ?? '', min: rule.min, max: rule.max };
    });
    return { keys, allowCustomKey: false };
  }

  const keys = [...new Set(profile.data_keys.filter(validKey))].map((key) => ({ key, unit: '' }));
  return { keys, allowCustomKey: keys.length === 0 };
}

/** Sans mesures déclarées dans le profil, on propose celles que l'équipement a déjà envoyées. */
export function getMeasurementSources(devices: Device[], profiles: Profile[], received: OverviewDevice[]): MeasurementSource[] {
  const receivedKeys = new Map(received.map(({ id, measures }) => [id, measures.map(({ key, unit }) => ({ key, unit }))]));
  const byProfile = new Map(profiles.map((profile) => [profile.id, profileMeasurements(profile)]));
  return devices.flatMap(({ id, name, profile_id }) => {
    const measurements = byProfile.get(profile_id);
    if (!measurements) return [];
    const keys = receivedKeys.get(id) ?? [];
    return [{ id, name, ...(measurements.allowCustomKey && keys.length > 0 ? { keys, allowCustomKey: false } : measurements) }];
  });
}
