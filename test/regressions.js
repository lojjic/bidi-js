const assert = require('assert')

module.exports.runRegressionTests = function (bidi) {
  const supplementaryRtl = 'x 𞤀𞤁'
  const levels = bidi.getEmbeddingLevels(supplementaryRtl, 'ltr')
  assert.deepStrictEqual(Array.from(levels.levels), [0, 0, 1, 1, 1, 1])
  assert.deepStrictEqual(levels.paragraphs, [{start: 0, end: 5, level: 0}])
  assert.deepStrictEqual(bidi.getReorderedIndices(supplementaryRtl, levels), [0, 1, 4, 5, 2, 3])
  assert.strictEqual(bidi.getReorderedString(supplementaryRtl, levels), 'x 𞤁𞤀')

  const twoParagraphs = supplementaryRtl + '\nz'
  const paragraphLevels = bidi.getEmbeddingLevels(twoParagraphs, 'ltr')
  assert.deepStrictEqual(paragraphLevels.paragraphs, [
    {start: 0, end: 6, level: 0},
    {start: 7, end: 7, level: 0}
  ])
  assert.strictEqual(bidi.getReorderedString(twoParagraphs, paragraphLevels, 2, 5), 'x 𞤁𞤀\nz')

  const units = supplementaryRtl.split('')
  for (const [start, end] of bidi.getReorderSegments(supplementaryRtl, levels)) {
    units.splice(start, end - start + 1, ...units.slice(start, end + 1).reverse())
  }
  assert.strictEqual(units.join(''), 'x 𞤁𞤀')

  const neutralSupplementary = 'א🙂ב'
  const neutralLevels = bidi.getEmbeddingLevels(neutralSupplementary, 'rtl')
  assert.deepStrictEqual(Array.from(neutralLevels.levels), [1, 1, 1, 1])
  assert.strictEqual(bidi.getReorderedString(neutralSupplementary, neutralLevels), 'ב🙂א')

  assert.strictEqual(bidi.getBidiCharTypeName('\u0870'), 'AL')
  assert.strictEqual(bidi.getBidiCharTypeName('\u086F'), 'AL') // unassigned in an AL default range
  assert.strictEqual(bidi.getBidiCharTypeName('\u{10E80}'), 'R')
  return 0
}
