const { readFileSync } = require('fs')
const path = require('path')
const { performance } = require('perf_hooks')

module.exports.runBidiCharacterTest = function (bidi) {
  const text = readFileSync(path.join(__dirname, './BidiCharacterTest.txt'), 'utf-8')
  const lines = text.split('\n')

  const BAIL_COUNT = 10

  let testFilter = null
  // testFilter = (lineNum, dir) => lineNum === 65 && dir === 'auto'

  let testCount = 0
  let passCount = 0
  let failCount = 0
  let totalTime = 0

  lines.forEach((line, lineIdx) => {
    if (line && !line.startsWith('#')) {
      let [input, paraDir, paragraphLevel, expectedLevels, expectedOrder] = line.split(';')

      const inputOrig = input
      const characters = input.split(' ').map(d => String.fromCodePoint(parseInt(d, 16)))
      input = characters.join('')
      const offsets = []
      const characterIndices = []
      for (let i = 0; i < characters.length; i++) {
        offsets.push(characterIndices.length)
        for (let j = 0; j < characters[i].length; j++) characterIndices.push(i)
      }
      paraDir = paraDir === '0' ? 'ltr' : paraDir === '1' ? 'rtl' : 'auto'

      if (testFilter && testFilter(lineIdx + 1, paraDir) === false) return

      expectedLevels = expectedLevels.split(' ').map(s => s === 'x' ? s : parseInt(s, 10))
      expectedOrder = expectedOrder.split(' ').map(s => parseInt(s, 10))

      const start = performance.now()
      const embedLevelsResult = bidi.getEmbeddingLevels(input, paraDir)
      const {levels, paragraphs} = embedLevelsResult
      const reorderedUnits = bidi.getReorderedIndices(input, embedLevelsResult)
      totalTime += performance.now() - start

      // The corpus uses code-point indices and the public API uses UTF-16 units.
      let ok = characters.length === expectedLevels.length &&
        levels.length === input.length && reorderedUnits.length === input.length &&
        paragraphs.length === 1 && paragraphs[0].level === Number(paragraphLevel)
      for (let unit = 0; ok && unit < levels.length; unit++) {
        const expected = expectedLevels[characterIndices[unit]]
        if (expected !== 'x' && levels[unit] !== expected) ok = false
      }

      const reordered = []
      for (let i = 0; i < reorderedUnits.length;) {
        const offset = reorderedUnits[i]
        const index = characterIndices[offset]
        if (index === undefined || offsets[index] !== offset) {
          ok = false
          break
        }
        const width = characters[index].length
        if (width === 2 && reorderedUnits[i + 1] !== offset + 1) {
          ok = false
          break
        }
        // Code points whose levels are marked x are omitted by the corpus.
        if (expectedLevels[index] !== 'x') reordered.push(index)
        i += width
      }
      ok = ok && reordered.length === expectedOrder.length &&
        reordered.every((index, i) => index === expectedOrder[i])

      testCount++
      if (ok) {
        passCount++
      } else {
        if (++failCount <= BAIL_COUNT) {
          const types = characters.map(ch => bidi.getBidiCharTypeName(ch))
          console.error(`Test on line ${lineIdx + 1}, direction "${paraDir}":
  Input codes:     ${inputOrig}
  Input Types:     ${mapToColumns(types, 5)}
  Expected levels: ${mapToColumns(expectedLevels, 5)}
  Received levels: ${mapToColumns(offsets.map(offset => levels[offset]), 5)}
  Expected order:  ${mapToColumns(expectedOrder, 4)}
  Received order:  ${mapToColumns(reordered, 4)}`)
          //  Chars:    ${mapToColumns(input.split(''), 5)}
        }
      }

    }
  })

  let message = `Bidi Character Tests: ${testCount} total, ${passCount} passed, ${failCount} failed`
  if (failCount >= BAIL_COUNT) {
    message += ` (only first ${BAIL_COUNT} failures shown)`
  }
  message += `\n    ${totalTime.toFixed(4)}ms total, ${(totalTime / testCount).toFixed(4)}ms average`

  console.log(message)

  return failCount ? 1 : 0
}

function mapToColumns (values, colSize) {
  return [...values].map(v => `${v}`.padEnd(colSize)).join('')
}
