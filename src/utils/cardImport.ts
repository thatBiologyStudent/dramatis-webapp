import type { CardSlot, PresetField } from '../types';

/**
 * Maps imported Character Card V2 fields onto preset steps.
 *
 * Each card mapping is written into at most ONE step: the first field in preset order whose
 * cardMapping matches. Later fields with the same mapping stay unset, so they keep their
 * starter template instead of receiving a duplicate of the same card text.
 */
export function fillFirstFieldPerCardMapping(
  fields: PresetField[],
  sources: Partial<Record<CardSlot, string>>
): Record<string, string> {
  const values: Record<string, string> = {};
  const usedMappings = new Set<CardSlot>();
  for (const field of fields) {
    const mapping = field.cardMapping;
    if (usedMappings.has(mapping)) continue;
    const value = sources[mapping];
    if (!value || !value.trim()) continue;
    values[field.id] = value;
    usedMappings.add(mapping);
  }
  return values;
}
