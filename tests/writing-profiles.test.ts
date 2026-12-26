import test from 'node:test'
import assert from 'node:assert/strict'
import { VENUES, normalizeVenueId, resolveVenue } from '../src/lib/platform'

const COMMERCIAL_BRANDS = ['番茄', '七猫', '阅文', '起点', '红袖', '云起', '晋江', '纵横']

test('writing profiles are neutral and expose no commercial platform names', () => {
  assert.equal(VENUES.length, 4)
  const serialized = JSON.stringify(VENUES)
  for (const brand of COMMERCIAL_BRANDS) {
    assert.equal(serialized.includes(brand), false, `Found commercial brand "${brand}" in VENUES`)
  }
})

test('legacy venue IDs resolve transparently to neutral writing profiles', () => {
  assert.equal(normalizeVenueId('fanqie-m'), 'fast-serial')
  assert.equal(normalizeVenueId('qimao-m'), 'fast-serial')
  assert.equal(normalizeVenueId('qidian'), 'long-arc')
  assert.equal(normalizeVenueId('zongheng'), 'long-arc')
  assert.equal(normalizeVenueId('fanqie-f'), 'relationship-arc')
  assert.equal(normalizeVenueId('jjwxc'), 'relationship-arc')
  assert.equal(normalizeVenueId('qdmm'), 'relationship-arc')
  assert.equal(normalizeVenueId('unknown-id'), 'fast-serial')
  assert.equal(normalizeVenueId(null), 'fast-serial')

  const legacyLong = resolveVenue('qidian')
  assert.equal(legacyLong.id, 'long-arc')
  assert.equal(legacyLong.pacing, 'long')
  assert.equal(legacyLong.name, '长线连载')
})
