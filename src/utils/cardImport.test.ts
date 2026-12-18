import test from 'node:test';
import assert from 'node:assert/strict';
import { fillFirstFieldPerCardMapping } from './cardImport';
import type { CardSlot, PresetField } from '../types';

function field(id: string, cardMapping: CardSlot): PresetField {
  return {
    id,
    key: id,
    label: id,
    stage: 'test',
    fieldType: 'long_text',
    cardMapping,
    promptHint: '',
    aiSystemDirective: '',
    placeholder: '',
    tokenTarget: 100,
  };
}

test('a preset with three description-mapped fields gets the description only in the first', () => {
  const fields = [
    field('look', 'description'),
    field('history', 'description'),
    field('secrets', 'description'),
    field('traits', 'personality'),
  ];
  const values = fillFirstFieldPerCardMapping(fields, {
    description: 'The whole card description',
    personality: 'Kind but stubborn',
  });
  assert.equal(values.history, undefined);
  assert.equal(values.secrets, undefined);
  assert.deepEqual(values, {
    look: 'The whole card description',
    traits: 'Kind but stubborn',
  });
});

test('each mapping fills at most one step, in preset order', () => {
  const fields = [
    field('s1', 'scenario'),
    field('d1', 'description'),
    field('s2', 'scenario'),
    field('d2', 'description'),
  ];
  const values = fillFirstFieldPerCardMapping(fields, {
    scenario: 'Rain over the harbor',
    description: 'A dossier',
  });
  assert.deepEqual(values, { s1: 'Rain over the harbor', d1: 'A dossier' });
});

test('empty or missing sources fill nothing and do not block later mappings', () => {
  const fields = [field('a', 'description'), field('b', 'description'), field('c', 'tags')];
  const values = fillFirstFieldPerCardMapping(fields, { description: '   ' });
  assert.deepEqual(values, {});
  const withTags = fillFirstFieldPerCardMapping(fields, { tags: 'fantasy, drama' });
  assert.deepEqual(withTags, { c: 'fantasy, drama' });
});
