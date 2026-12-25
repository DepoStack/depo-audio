# DepoAudio docs

## Using DepoAudio

- [Help and install steps](https://depoaudio.com/support/) are on the website.
- [Where DepoAudio keeps your data](LOCAL-DATA.md)
- [Export record format](export-manifest.schema.json), and the one for [merged files](merge-manifest.schema.json)

## Court formats

- [Stenograph Direct Audio (`.sgmca`)](SGMCA.md)
- [Liberty / BIS Digital (`.dcr`)](DCR.md)
- [DigitalCAT / SoundSync (`.dm`)](formats/dm.md)

## Releasing

- [1.2.1 release steps](V1.2.1-RELEASE-CANDIDATE.md) and its [checklist file](V1.2.1-RELEASE-GATE.json)
- [What to do about a bad release](RUNBOOK-BAD-RELEASE.md)
- [Lost or leaked signing keys](RUNBOOK-SIGNING-KEYS.md)

## Working on the code

- [Decisions](../DECISIONS.md), [glossary](../GLOSSARY.md), [coding standards](../CODING_STANDARDS.md) and [design](../DESIGN.md)
- [Everything the app does, as the tests pin it](../PARITY.md)
- [Testing the packaged app](PACKAGED-APP-TESTING.md)
- [Retro findings](retro.md)
- [Agent setup](agents/)
- `readme/` holds the README pictures. They are rendered from the website's code with `npm run readme-art` in DepoStack/depo-audio-website.
