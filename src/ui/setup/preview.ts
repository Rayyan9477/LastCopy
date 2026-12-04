import { locateMappedDate, locateMappedField } from '../../domain/mapping.ts';
import type { LocatedValue, TableMapping } from '../../domain/mapping.ts';
import type { AdapterResult, RowObservation } from '../../formats/types.ts';

export interface PreviewSample { label: string; value: LocatedValue; row: RowObservation }

export function sampleValues(source: AdapterResult, mapping: TableMapping): PreviewSample[] {
  const known = new Set(source.fields.map((field) => field.name));
  const names = mapping.role === 'loans'
    ? [mapping.fields.returnDate, mapping.fields.issueDate]
    : [mapping.fields.displayLabel || mapping.fields.itemCode];
  const samples = new Map<string, PreviewSample>();
  const remember = (key: string, label: string, value: LocatedValue, row: RowObservation) => {
    if (!samples.has(key)) samples.set(key, { label, value, row });
  };
  let earliest: PreviewSample | undefined;
  let latest: PreviewSample | undefined;
  for (const row of source.rows) {
    for (const name of names) {
      const field = row.fields.find((item) => item.field === name);
      if (!known.has(name) || !field) continue;
      const value = mapping.role === 'loans'
        ? locateMappedDate(source, row, name, mapping.codePage, mapping.characterDatePolicy)
        : locateMappedField(source, row, name, mapping.codePage);
      const labels = { blank: 'Blank', null: 'Null flag', malformed: 'Malformed', value: 'Filled' };
      if (value.state in labels) remember(value.state, labels[value.state as keyof typeof labels], value, row);
      if (field.rawBytes.some((byte) => byte >= 128)) remember('high-bit', 'Non-ASCII text', value, row);
      if (mapping.role === 'loans' && value.value && name === mapping.fields.issueDate) {
        if (!earliest || value.value < earliest.value.value!) earliest = { label: 'Earliest issue', value, row };
        if (!latest || value.value > latest.value.value!) latest = { label: 'Latest issue', value, row };
      }
    }
  }
  return [...samples.values(), ...(earliest ? [earliest] : []), ...(latest ? [latest] : [])];
}
