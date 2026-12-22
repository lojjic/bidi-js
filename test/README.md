# Bidirectional Algorithm Tests

The files here execute both [conformance test suites](https://unicode.org/reports/tr9/#Bidi_Conformance_Testing) provided with the bidi spec. The `.txt` files are copied directly from the [unicode data](https://www.unicode.org/Public/13.0.0/ucd/) site. Execute the tests from the project root via `npm run test`. 

## Unicode data

The data and conformance fixtures are pinned to Unicode 18.0.0. Run
`npm run generate-data` to refresh the generated tables from the pinned UCD.
To use a local copy, pass a directory containing `DerivedBidiClass.txt`,
`BidiBrackets.txt`, `BidiMirroring.txt`, and `UnicodeData.txt` as the first
argument after `--`. Keep both conformance fixtures on the same UCD version.
