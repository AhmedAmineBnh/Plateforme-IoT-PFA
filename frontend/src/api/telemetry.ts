import { getApiUrl } from './client';

type TelemetrySample = { deviceId: number; key: string; value: number; timestamp: number };

export function openTelemetryStream(deviceId: number): WebSocket {
  const url = new URL(getApiUrl('/ws/telemetry'), window.location.href);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('VITE_API_BASE_URL must use HTTP or HTTPS');
  }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('device_id', String(deviceId));
  return new WebSocket(url);
}

export function readTelemetrySample(data: unknown): TelemetrySample | null {
  if (typeof data !== 'string') return null;

  try {
    const sample = JSON.parse(data) as Partial<Record<'device_id' | 'key' | 'value' | 'ts', unknown>> | null;
    if (typeof sample?.device_id !== 'number' || !Number.isInteger(sample.device_id) ||
      typeof sample.key !== 'string' || typeof sample.value !== 'number' || !Number.isFinite(sample.value) ||
      typeof sample.ts !== 'string') return null;

    const timestamp = Date.parse(sample.ts);
    if (!Number.isFinite(timestamp)) return null;

    return { deviceId: sample.device_id, key: sample.key, value: sample.value, timestamp };
  } catch {
    return null;
  }
}
