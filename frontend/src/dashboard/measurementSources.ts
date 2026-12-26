import type { Device } from '../api/devices';
import type { Profile } from '../api/profiles';

type MeasurementKey = { key: string; unit: string };
type ProfileMeasurements = { keys: MeasurementKey[]; allowCustomKey: boolean };

export type MeasurementSource = ProfileMeasurements & { id: number; name: string };

function validKey(key: string): boolean {
  return key.length > 0 && Array.from(key).length <= 100 && !key.includes('\0');
}

function profileMeasurements(profile: Profile): ProfileMeasurements {
  const mapping = Object.entries(profile.mapping ?? {});
  if (mapping.length > 0) {
    const keys = mapping.filter(([key]) => validKey(key)).map(([key, rule]) => {
      const unit = rule && typeof rule === 'object' && 'unit' in rule && typeof rule.unit === 'string'
        ? rule.unit.trim()
        : '';
      return { key, unit };
    });
    return { keys, allowCustomKey: false };
  }

  const keys = [...new Set(profile.data_keys.filter(validKey))].map((key) => ({ key, unit: '' }));
  return { keys, allowCustomKey: keys.length === 0 };
}

export function getMeasurementSources(devices: Device[], profiles: Profile[]): MeasurementSource[] {
  const byProfile = new Map(profiles.map((profile) => [profile.id, profileMeasurements(profile)]));
  return devices.flatMap(({ id, name, profile_id }) => {
    const measurements = byProfile.get(profile_id);
    return measurements ? [{ id, name, ...measurements }] : [];
  });
}
