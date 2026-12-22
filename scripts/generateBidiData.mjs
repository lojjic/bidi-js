import fetch from 'node-fetch'
import { readFileSync, writeFileSync } from 'fs'
import { basename, join } from 'path'

const radix = 36
const unicodeVersion = '18.0.0'
const ucdBase = `https://www.unicode.org/Public/${unicodeVersion}/ucd/`
const localData = process.argv[2]

// Keep the existing order because getBidiCharType exposes its bit values.
const classNames = [
  'L', 'R', 'EN', 'ES', 'ET', 'AN', 'CS', 'B', 'S', 'WS', 'ON', 'BN',
  'NSM', 'AL', 'LRO', 'RLO', 'LRE', 'RLE', 'PDF', 'LRI', 'RLI', 'FSI', 'PDI'
]
const defaultAliases = {
  Left_To_Right: 'L',
  Right_To_Left: 'R',
  Arabic_Letter: 'AL',
  European_Terminator: 'ET'
}

async function readUnicodeData(file) {
  if (localData) return readFileSync(join(localData, basename(file)), 'utf8')
  const response = await fetch(ucdBase + file)
  if (!response.ok) throw new Error(`Unicode ${unicodeVersion} ${file}: HTTP ${response.status}`)
  return response.text()
}

/**
 * Generate data file containing all bidi character types.
 *
 * The format is an object whose keys are the bidi character classes (omitting the default "L"),
 * and its values are a comma-delimited string defining all the codepoint ranges in that class. Each
 * range is either a single codepoint or start+end codepoints separated by "+". Every codepoint is
 * stored as a base36-encoded relative offset from the previous codepoint.
 */
async function generateBidiCharTypesData() {
  const txt = await readUnicodeData('extracted/DerivedBidiClass.txt')
  const classes = new Uint8Array(0x110000)

  function fill(range, type) {
    const index = classNames.indexOf(type)
    if (index < 0) throw new Error(`Unknown bidi class: ${type}`)
    const [first, last = first] = range.split('..').map(code => parseInt(code, 16))
    classes.fill(index, first, last + 1)
  }

  // More specific @missing ranges override the general default. Explicit entries
  // then override all defaults, including entries whose class is L.
  for (const match of txt.matchAll(/^# @missing:\s+([0-9A-F.]+);\s+(\w+)/gm)) {
    fill(match[1], defaultAliases[match[2]] || match[2])
  }
  for (const match of txt.matchAll(/^([0-9A-F.]+)\s*;\s*(\w+)/gm)) {
    fill(match[1], match[2])
  }

  const ranges = classNames.map(() => [])
  let first = 0
  for (let i = 1; i <= classes.length; i++) {
    const type = classes[first]
    if (i < classes.length && classes[i] === type) continue
    if (type !== 0) ranges[type].push([first, i - 1])
    first = i
  }

  const out = {}
  for (let i = 1; i < classNames.length; i++) {
    let previous = 0
    out[classNames[i]] = ranges[i].map(([first, last]) => {
      const offset = (first - previous).toString(radix)
      previous = last
      return first === last ? offset : offset + '+' + (last - first).toString(radix)
    }).join(',')
  }

  const fileContent = `// Bidi character types data from Unicode ${unicodeVersion}, auto generated
export default ${JSON.stringify(out, null, 2)}
`
  const filePath = new URL('../src/data/bidiCharTypes.data.js', import.meta.url)
  writeFileSync(filePath, fileContent)

  console.log(`Wrote file ${filePath}, size ${fileContent.length}`)
}

/**
 * Generate data file containing all bidi bracket pairs and canonical mappings. It is an object
 * with keys "pairs" and "canonical", each holding a string value
 *
 * The string format is a comma-delimited string defining a set of pairs. Each pair contains two
 * codepoints separated by ">"; these are the opening and closing brackets for pairs and the
 * non-canonical and canonical characters for canonical. Every codepoint is stored as a
 * base36-encoded relative offset from the previous codepoint.
 */
async function generateBracketsData() {
  // Build Map of opening to closing bracket codepoints
  let txt = await readUnicodeData('BidiBrackets.txt')
  let pairs = new Map()
  let reversePairs = new Map()
  txt.split('\n').forEach(line => {
    line = line.trim()
    if (!line || line.startsWith('#')) return
    const match = line.match(/^([A-Z0-9.]+)\s*;\s*([A-Z0-9.]+)\s*;\s*o/)
    if (match) {
      const opener = parseInt(match[1], 16)
      const closer = parseInt(match[2], 16)
      pairs.set(opener, closer)
      reversePairs.set(closer, opener)
    }
  })

  // Get canonical equivs for each closing bracket
  txt = await readUnicodeData('UnicodeData.txt')
  const canonical = new Map()
  txt.split('\n').forEach(line => {
    if (!line || line.startsWith('#')) return
    const fields = line.split(';')
    const nonCanon = parseInt(fields[0], 16)
    const canon = fields[5] && fields[5].replace(/^<[^>]+>\s*/, '')
    if (canon && (pairs.has(nonCanon) || reversePairs.has(nonCanon))) {
      canonical.set(
        nonCanon,
        parseInt(canon, 16)
      )
    }
  })

  // Encode to strings
  const out = {
    pairs: encodeCodePointsMap(pairs),
    canonical: encodeCodePointsMap(canonical)
  }

  const fileContent = `// Bidi bracket pairs data from Unicode ${unicodeVersion}, auto generated
export default ${JSON.stringify(out, null, 2)}
`
  const filePath = new URL('../src/data/bidiBrackets.data.js', import.meta.url)
  writeFileSync(filePath, fileContent)

  console.log(`Wrote file ${filePath}, size ${fileContent.length}`)
}

async function generateMirroringData() {
  // Build Map of opening to closing bracket codepoints
  const txt = await readUnicodeData('BidiMirroring.txt')
  let pairs = new Map()
  let reversePairs = new Map()
  txt.split('\n').forEach(line => {
    line = line.trim()
    if (!line || line.startsWith('#')) return
    const match = line.match(/^([A-Z0-9.]+)\s*;\s*([A-Z0-9.]+)\s*/)
    if (match) {
      const a = parseInt(match[1], 16)
      const b = parseInt(match[2], 16)
      if (reversePairs.has(a) && reversePairs.get(a) !== b) {
        console.warn(`mismatch: ${a} - ${b}`)
      }
      if (!reversePairs.has(a)) {
        pairs.set(a, b)
        reversePairs.set(b, a)
      }
    }
  })

  const out = encodeCodePointsMap(pairs)

  const fileContent = `// Bidi mirrored chars data from Unicode ${unicodeVersion}, auto generated
export default ${JSON.stringify(out, null, 2)}
`
  const filePath = new URL('../src/data/bidiMirroring.data.js', import.meta.url)
  writeFileSync(filePath, fileContent)

  console.log(`Wrote file ${filePath}, size ${fileContent.length}`)

}

function encodeCodePointsMap(map) {
  let lastCode = 0
  let items = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([a, b]) => {
    const str = `${(a - lastCode).toString(radix)}>${(b - a).toString(radix)}`
    lastCode = b
    return str
  })
  // collapse repeated items into a "+n" entry
  for (let i = 1; i < items.length; i++) {
    if (items[i] === items[i - 1]) {
      let reps = 1
      for (let j = i + 1; j < items.length && (items[j] === items[i]); j++) {
        reps++
      }
      items.splice(i, reps, `+${reps}`)
    }
  }
  return items.join(',')
}



await generateBidiCharTypesData()
await generateBracketsData()
await generateMirroringData()
