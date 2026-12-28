const valueFormat = new Intl.NumberFormat('fr-FR', { maximumSignificantDigits: 12 });

export const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

export const dateTimeFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });

export function formatMeasurement(value: number, unit: string) {
  return unit ? `${valueFormat.format(value)} ${unit}` : valueFormat.format(value);
}
