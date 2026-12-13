import { existsSync, readFileSync, readdirSync } from 'node:fs'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const parseJson = path => JSON.parse(read(path))
const failures = []
const expect = (condition, message) => {
  if (!condition) failures.push(message)
}

const packageJson = parseJson('package.json')
const packageLock = parseJson('package-lock.json')
const tauriConfig = parseJson('src-tauri/tauri.conf.json')
const cargoToml = read('src-tauri/Cargo.toml')
const cargoLock = read('src-tauri/Cargo.lock')
const changelog = read('CHANGELOG.md')
const thirdPartyInventory = read('THIRD_PARTY_LICENSES.md')
// The candidate runbook and machine-readable gate are named after the version
// being released, so a version bump selects them without editing this check.
const releaseCandidatePath = `docs/V${packageJson.version}-RELEASE-CANDIDATE.md`
const releaseGatePath = `docs/V${packageJson.version}-RELEASE-GATE.json`
expect(existsSync(new URL(`../${releaseCandidatePath}`, import.meta.url)), `${releaseCandidatePath} must exist`)
expect(existsSync(new URL(`../${releaseGatePath}`, import.meta.url)), `${releaseGatePath} must exist`)
const releaseCandidate = existsSync(new URL(`../${releaseCandidatePath}`, import.meta.url))
  ? read(releaseCandidatePath)
  : ''
const releaseGate = existsSync(new URL(`../${releaseGatePath}`, import.meta.url)) ? parseJson(releaseGatePath) : {}
const denyPolicy = read('deny.toml')
const ciWorkflow = read('.github/workflows/ci.yml')
const releaseWorkflow = read('.github/workflows/release.yml')
const promoteDraftWorkflow = read('.github/workflows/promote-draft.yml')
const publishReleaseWorkflow = read('.github/workflows/publish-release.yml')
const restoreModelsWorkflow = read('.github/workflows/restore-models.yml')
const artifactInventory = read('scripts/release-artifact-inventory.mjs')
const modelDistributionVerifier = read('scripts/verify-model-distribution.mjs')
const javascriptNoticeGenerator = read('scripts/generate-javascript-notices.mjs')
const javascriptNoticeComponents = parseJson('src-tauri/resources/third-party/javascript/COMPONENTS.json')
const javascriptNoticeHtml = read('src-tauri/resources/third-party/javascript/THIRD-PARTY-NOTICES.html')
const ftrSmokeFixture = read('scripts/ftr-smoke-fixture.mjs')
const containerSmokeFixtures = read('scripts/container-smoke-fixtures.mjs')
const helpersSource = read('src-tauri/src/helpers.rs')
const conversionSource = read('src-tauri/src/conversion.rs')
const ffmpegSource = read('src-tauri/src/ffmpeg.rs')
const webviewEvidence = read('scripts/windows-webview2-evidence.ps1')
const macFfmpegBuild = read('scripts/build-ffmpeg-macos.sh')
const windowsFfmpegBuild = read('scripts/build-ffmpeg-windows.sh')
const windowsFfmpegCheck = read('scripts/check-ffmpeg-windows.ps1')
const windowsFfmpegWorkflow = read('.github/workflows/ffmpeg-windows.yml')
const macPackagedSmoke = read('scripts/macos-packaged-smoke.sh')
const windowsPackagedSmoke = read('scripts/windows-packaged-smoke.ps1')
const setupDev = read('scripts/setup-dev.sh')
const gitAttributes = read('.gitattributes')
const gitIgnore = read('.gitignore')
const exportDccrnPresent = existsSync(new URL('../scripts/export_dccrn.py', import.meta.url))
const draftAssetUpload = read('scripts/upload-draft-release-assets.mjs')
const publicationHelper = read('scripts/prepare-release-publication.mjs')
const aboutPolicy = read('about.toml')
const aboutTemplate = read('scripts/third-party-licenses.hbs')
const rustLicenseReport = read('src-tauri/resources/third-party/rust/THIRD-PARTY-LICENSES.html')
const sbomNormalizer = read('scripts/normalize-release-sbom.mjs')
const cargoAboutNormalizer = read('scripts/normalize-cargo-about-report.mjs')
const appConstants = read('src/constants.js')
const appJsx = read('src/App.jsx')
const settingsPanel = read('src/components/SettingsPanel.jsx')
const installerLicense = read('src-tauri/installer/license.rtf')
const tauriLib = read('src-tauri/src/lib.rs')
const modelsSource = read('src-tauri/src/models.rs')
const canonicalReleaseUrl = 'https://github.com/DepoStack/depo-audio/releases'
const configuredReleaseUrl = appConstants.match(/^export const DEPOAUDIO_RELEASES_URL = ['"]([^'"]+)['"]$/m)?.[1]
const installerReleaseUrl = installerLicense.match(/^(https:\/\/[^\s]+)\. DepoAudio's MIT license does\\par$/m)?.[1]
const lockedTauriCliVersion = packageLock.packages?.['node_modules/@tauri-apps/cli']?.version
const releaseFinalizeJob = releaseWorkflow.slice(releaseWorkflow.indexOf('\n  finalize:\n'))
const releaseInspectionJob = publishReleaseWorkflow.slice(
  publishReleaseWorkflow.indexOf('\n  inspect:\n'),
  publishReleaseWorkflow.indexOf('\n  publish:\n'),
)
const releaseFinalizeGhCommands = releaseFinalizeJob.match(/\bgh\s+/g) ?? []
expect(!process.argv.includes('--published'), 'use --publication-ready; --published no longer describes this check')
const requiresPublicationReadyHeading = process.argv.includes('--publication-ready')
const candidateIsGo = releaseCandidate.includes('Status: **GO for publication**')
const candidateIsNoGo = releaseCandidate.includes('Status: **NO-GO for publication; private RC evidence only**')

// The five rust-unic advisories (RUSTSEC-2025-0075, -0080, -0081, -0098,
// -0100) entered only through urlpattern 0.3 -> tauri-utils 2.9. Tauri 2.12
// moved tauri-utils to urlpattern 0.6, so the time-bounded exception that
// expired on 2026-09-30 was deleted rather than renewed. Any future advisory
// exception must be re-added deliberately with its own owner and expiry.
// RUSTSEC-2026-0543 (chrono is unmaintained) was cleared on 2026-11-20 by
// moving DepoAudio's own timestamps to the `time` crate. Nothing else in the
// release graph enables chrono (serde_with keeps it as an unused optional
// dependency), so no exception was needed; a direct chrono dependency would
// bring the advisory straight back.
const lockedPackageVersions = name =>
  [...cargoLock.matchAll(/^\[\[package\]\]\s*\r?\nname = "([^"]+)"\s*\r?\nversion = "([^"]+)"/gm)]
    .filter(match => match[1] === name)
    .map(match => match[2])
const atLeast = (actual, minimum) => {
  const left = actual.split('.').map(Number)
  const right = minimum.split('.').map(Number)
  for (let index = 0; index < right.length; index += 1) {
    if ((left[index] ?? 0) !== right[index]) return (left[index] ?? 0) > right[index]
  }
  return true
}
// The [advisories] table may hold nothing but `ignore` (plus comments): a key
// such as `unmaintained = "none"`, `unsound`, `yanked` or `db-urls` would turn
// off whole advisory classes with no ID, owner or date. `ignore` must be empty,
// with one bounded exception: the release owner approved RUSTSEC-2026-0543
// (chrono is unmaintained) on 2026-11-20, remove-by 2027-03-31, in case Tauri
// makes chrono reachable again. If that entry is ever added it must carry a
// reason, the owner and the date in deny.toml, a matching ledger entry in
// THIRD_PARTY_LICENSES.md, and it stops passing after 2027-03-31 (UTC).
const chronoException = { id: 'RUSTSEC-2026-0543', owner: 'Andrew Mayes', removeBy: '2027-03-31' }
const advisoryPolicyFailures = (deny, ledger, today) => {
  const problems = []
  const section = deny.match(/^\[advisories\]\s*\n([\s\S]*?)(?=^\[[^\]\s]|(?![\s\S]))/m)?.[1]
  if (section === undefined) return ['deny.toml must have an [advisories] table']
  const comments = section.split('\n').filter(line => line.trimStart().startsWith('#')).join('\n')
  const body = section
    .split('\n')
    .filter(line => !line.trimStart().startsWith('#'))
    .join('\n')
    .trim()
  if (body === 'ignore = []') return problems
  const entry = body.match(/^ignore = \[\s*\{\s*id = "([^"]+)",\s*reason = "([^"]*)"\s*\},?\s*\]$/)
  if (!entry) {
    const keys = [...new Set([...body.matchAll(/^\s*([A-Za-z0-9_-]+)\s*=/gm)].map(match => match[1]))]
    const extra = keys.filter(key => key !== 'ignore')
    problems.push(
      extra.length > 0
        ? `deny.toml [advisories] may only set ignore; found ${extra.join(', ')}, which would turn off advisory checks with no named exception`
        : `deny.toml [advisories] must be ignore = [] or exactly ignore = [{ id = "${chronoException.id}", reason = "..." }]; any other exception is not approved`,
    )
    return problems
  }
  const [, id, reason] = entry
  if (id !== chronoException.id) {
    problems.push(`deny.toml ignores ${id}; the only approved advisory exception is ${chronoException.id} (chrono)`)
    return problems
  }
  if (today > chronoException.removeBy) {
    problems.push(`the ${id} exception expired on ${chronoException.removeBy}; remove it from deny.toml or get a new owner decision`)
  }
  if (reason.trim().length < 20) problems.push(`the ${id} exception in deny.toml must give its reason`)
  if (!comments.includes(chronoException.owner) || !comments.includes(chronoException.removeBy)) {
    problems.push(`the deny.toml comment for ${id} must name the owner (${chronoException.owner}) and the remove-by date (${chronoException.removeBy})`)
  }
  const ledgerEntry = ledger.split(/\n\s*\n/).find(paragraph => paragraph.includes(id) && /exception/i.test(paragraph))
  if (!ledgerEntry || !ledgerEntry.includes(chronoException.owner) || !ledgerEntry.includes(chronoException.removeBy)) {
    problems.push(`THIRD_PARTY_LICENSES.md must record the ${id} exception with its owner (${chronoException.owner}) and remove-by date (${chronoException.removeBy})`)
  }
  return problems
}
// Every [*dependencies*] table, in any of Cargo's forms: `chrono = ...`,
// `chrono.version = ...`, `[dependencies.chrono]`,
// `[target.'cfg(...)'.dependencies.chrono]`, or a rename via package = "chrono".
const directChronoDependencies = cargo => {
  const tables = [...cargo.matchAll(/^\[([^\]\n]+)\][^\S\n]*(?:#.*)?\n([\s\S]*?)(?=^\[|(?![\s\S]))/gm)]
  const found = []
  for (const [, header, rawBody] of tables) {
    const name = header.trim()
    const body = rawBody.replace(/#.*$/gm, '')
    const dependencyTable = name.match(/^(.*\b(?:dev-|build-)?dependencies)(?:\.(.+))?$/)
    if (!dependencyTable) continue
    const [, , dependency] = dependencyTable
    if (dependency !== undefined) {
      if (/^"?chrono"?$/.test(dependency.trim()) || /^\s*package\s*=\s*["']chrono["']/m.test(body)) found.push(name)
    } else if (/^\s*"?chrono"?\s*(?:=|\.)|package\s*=\s*["']chrono["']/m.test(body)) {
      found.push(name)
    }
  }
  return found
}
const todayUtc = new Date().toISOString().slice(0, 10)
for (const problem of advisoryPolicyFailures(denyPolicy, thirdPartyInventory, todayUtc)) expect(false, problem)
expect(
  /^\[[^\]]*dependencies\]/m.test(cargoToml),
  'src-tauri/Cargo.toml must declare its dependency tables',
)
const directChronoTables = directChronoDependencies(cargoToml)
expect(
  directChronoTables.length === 0,
  `depo-audio must not depend on chrono directly (found in [${directChronoTables.join('], [')}]); chrono is unmaintained (RUSTSEC-2026-0543) and timestamps use the time crate (src-tauri/src/clock.rs)`,
)
// Pin the two policy parsers above so a later edit cannot quietly widen them.
{
  const ledger = 'The RUSTSEC-2026-0543 exception is owned by Andrew Mayes, remove by 2027-03-31.'
  const approved = '[advisories]\n# Owner Andrew Mayes, remove by 2027-03-31.\nignore = [{ id = "RUSTSEC-2026-0543", reason = "chrono reached only through tauri-utils -> serde_with" }]\n\n[licenses]\n'
  const cases = [
    ['[advisories]\n# none\nignore = []\n\n[licenses]\n', ledger, '2026-11-20', 0],
    ['[advisories]\nignore = []\n', '', '2030-01-01', 0],
    ['[advisories]\nunmaintained = "none"\nignore = []\n\n[licenses]\n', ledger, '2026-11-20', 1],
    ['[advisories]\nignore = []\nyanked = "allow"\n', ledger, '2026-11-20', 1],
    ['[advisories]\ndb-urls = ["https://example.invalid/db"]\nignore = []\n', ledger, '2026-11-20', 1],
    ['[advisories]\nignore = ["RUSTSEC-2026-0543"]\n', ledger, '2026-11-20', 1],
    [approved, ledger, '2026-11-20', 0],
    [approved, ledger, '2027-03-31', 0],
    [approved, ledger, '2027-04-01', 1],
    [approved, 'No ledger entry.', '2026-11-20', 1],
    [approved.replace('Andrew Mayes', 'someone'), ledger, '2026-11-20', 1],
    [approved.replace('RUSTSEC-2026-0543', 'RUSTSEC-2025-0075'), ledger, '2026-11-20', 1],
    [approved.replace(' }]', ' }, { id = "RUSTSEC-2025-0075", reason = "x" }]'), ledger, '2026-11-20', 1],
    [approved.replace(/reason = "[^"]*"/, 'reason = ""'), ledger, '2026-11-20', 1],
  ]
  cases.forEach(([deny, ledgerText, today, wantProblems], index) => {
    const got = advisoryPolicyFailures(deny, ledgerText, today).length
    expect(got === wantProblems, `advisory policy self-test case ${index} expected ${wantProblems} problem(s), got ${got}`)
  })
  const chronoForms = [
    ['[dependencies]\nchrono = "0.4"\n', 1],
    ['[dependencies]\nchrono.version = "0.4"\n', 1],
    ['[dependencies.chrono]\nversion = "0.4"\n', 1],
    ["[target.'cfg(windows)'.dependencies.chrono]\nversion = \"0.4\"\n", 1],
    ['[dev-dependencies]\ndt = { package = "chrono", version = "0.4" }\n', 1],
    ['[build-dependencies.dt]\npackage = "chrono"\nversion = "0.4"\n', 1],
    ['[dependencies]\n# chrono = "0.4"\ntime = "0.3"\n[features]\nchrono = []\n', 0],
  ]
  chronoForms.forEach(([cargo, want], index) => {
    const got = directChronoDependencies(cargo).length
    expect(got === want, `direct-chrono self-test case ${index} expected ${want} match(es), got ${got}`)
  })
}
const rustSourcesUsingChrono = readdirSync(new URL('../src-tauri/src/', import.meta.url))
  .filter(name => name.endsWith('.rs'))
  .filter(name => /\bchrono::/.test(read(`src-tauri/src/${name}`).replace(/\/\/.*$/gm, '')))
expect(
  rustSourcesUsingChrono.length === 0,
  `Rust sources must build timestamps with the time crate, not chrono: ${rustSourcesUsingChrono.join(', ')}`,
)
expect(
  !/^\[\[package\]\]\s*\r?\nname = "unic-/m.test(cargoLock),
  'Cargo.lock must not resolve any unmaintained unic-* crate',
)
expect(
  lockedPackageVersions('tauri').length === 1 && atLeast(lockedPackageVersions('tauri')[0], '2.12.5'),
  'Cargo.lock must resolve exactly one Tauri at 2.12.5 or later',
)
expect(
  lockedPackageVersions('urlpattern').every(locked => atLeast(locked, '0.6.0')),
  'Cargo.lock must not resolve urlpattern older than 0.6',
)
expect(
  /^ {2}schedule:\s*\n {4}- cron: '[0-9]{1,2} [0-9]{1,2} \* \* [0-6]'$/m.test(ciWorkflow),
  'CI must also run weekly on a schedule so expiring exceptions and new advisories turn main red',
)
expect(
  ciWorkflow.includes('group: ci-${{ github.event_name }}-${{ github.ref }}'),
  'a push to main must not cancel the weekly scheduled CI run',
)
expect(
  ciWorkflow.includes('name: Enforce Rust advisory policy') && !ciWorkflow.includes('continue-on-error: true'),
  'Rust advisory policy must block CI outside the exact deny.toml exceptions',
)
// DA-13: secret scanning runs on pull requests, pushes to main and the
// weekly run. The repository is public, so a committed credential is a
// published credential.
// Every action stays pinned to a full commit SHA, and the gitleaks binary is
// built from a module version whose hash the Go checksum database fixes.
const ciActionRefs = [...ciWorkflow.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map(match => match[1])
expect(
  ciActionRefs.length > 0 && ciActionRefs.every(ref => /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(ref)),
  'every action in ci.yml must be pinned to a full commit SHA',
)
const secretScanJob = ciWorkflow.match(/^ {2}secret-scan:\n[\s\S]*?(?=^ {2}[\w-]+:\n|(?![\s\S]))/m)?.[0] ?? ''
expect(
  secretScanJob.includes('fetch-depth: 0') &&
    secretScanJob.includes('persist-credentials: false') &&
    /uses: actions\/setup-go@[0-9a-f]{40} /.test(secretScanJob) &&
    secretScanJob.includes('GOTOOLCHAIN: local') &&
    secretScanJob.includes('go install github.com/zricethezav/gitleaks/v8@v8.30.1') &&
    secretScanJob.includes('h1:PmEvCfVI7ti9dV3s5aMZUY7sS2GxRvG3yzih7E+cS3w=') &&
    /gitleaks" git --no-banner --redact --exit-code 1 --log-opts=--all/.test(secretScanJob) &&
    !ciWorkflow.includes('gitleaks/gitleaks-action'),
  'ci.yml must scan the full git history with the pinned, hash-checked gitleaks v8.30.1 binary',
)

// The local gate runs CI's Rust licence-report check with the same pinned
// cargo-about, so a stale report fails on a laptop before it fails in CI.
const ciLocal = read('scripts/ci-local.sh')
const licenseReportJob =
  ciWorkflow.match(/^ {2}rust-license-report:\n[\s\S]*?(?=^ {2}[\w-]+:\n|(?![\s\S]))/m)?.[0] ?? ''
const cargoAboutPins = ['URL', 'SIZE', 'SHA256'].map(
  name => licenseReportJob.match(new RegExp(`CARGO_ABOUT_${name}: '([^']+)'`))?.[1],
)
const cargoAboutVersion = licenseReportJob.match(/= 'cargo-about ([^']+)'/)?.[1]
expect(
  cargoAboutPins.every(Boolean) &&
    cargoAboutVersion &&
    ['URL', 'SIZE', 'SHA256'].every((name, index) =>
      ciLocal.includes(`CARGO_ABOUT_${name}='${cargoAboutPins[index]}'`),
    ) &&
    ciLocal.includes(`CARGO_ABOUT_VERSION='cargo-about ${cargoAboutVersion}'`) &&
    [
      'CARGO_NET_OFFLINE=true cargo about generate',
      '--config about.toml',
      '--locked --offline --fail',
      'scripts/third-party-licenses.hbs',
      'normalize-cargo-about-report.mjs --input',
      'src-tauri/resources/third-party/rust/THIRD-PARTY-LICENSES.html',
    ].every(text => licenseReportJob.includes(text) && ciLocal.includes(text)),
  'scripts/ci-local.sh must run the rust-license-report check with the cargo-about version, URL, size and SHA-256 ci.yml pins',
)
expect(
  /^if \[ "\$\{CI_LOCAL_SKIP_GITLEAKS:-\}" != 1 \]; then\n {2}require gitleaks '[^'\n]*CI_LOCAL_SKIP_GITLEAKS=1[^'\n]*'\nfi$/m.test(
    ciLocal,
  ) &&
    /^if \[ "\$\{CI_LOCAL_SKIP_GITLEAKS:-\}" = 1 \]; then\n {2}skip gitleaks '[^'\n]+'\nelse\n {2}step gitleaks gitleaks git --no-banner --redact --exit-code 1 --log-opts=--all \.\nfi$/m.test(
      ciLocal,
    ) &&
    ciLocal.split('skip gitleaks').length === 2,
  'scripts/ci-local.sh must fail when gitleaks is missing unless CI_LOCAL_SKIP_GITLEAKS=1 is set',
)

const version = packageJson.version
const escapedVersion = version.replaceAll('.', '\\.')
const cargoPackageVersion = cargoToml.match(/^\[package\][\s\S]*?^version\s*=\s*"([^"]+)"/m)?.[1]
const cargoLockVersion = cargoLock.match(/^\[\[package\]\]\s*\r?\nname = "depo-audio"\s*\r?\nversion = "([^"]+)"/m)?.[1]
const isIsoDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}
// Same rule as isTaggerEmail in prepare-release-publication.mjs.
const isTaggerEmail = value => typeof value === 'string' && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value)
const isTauriUpdaterPublicKey = value => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false
  try {
    const lines = Buffer.from(value, 'base64').toString('utf8').trim().split(/\r?\n/)
    if (lines.length !== 2 || !lines[0].startsWith('untrusted comment: ')) return false
    const key = Buffer.from(lines[1], 'base64')
    return key.length === 42 && ['Ed', 'ED'].includes(key.subarray(0, 2).toString('ascii'))
  } catch {
    return false
  }
}
const candidateReviewedDate = releaseCandidate.match(/^Reviewed: (\d{4}-\d{2}-\d{2})$/m)?.[1]
const candidateStatus = candidateIsGo ? 'GO' : candidateIsNoGo ? 'NO-GO' : undefined
const gateBlockers = Array.isArray(releaseGate.blockers) ? releaseGate.blockers : []
const gateBlockerIds = gateBlockers.map(blocker => blocker?.id)
const gateBlockerById = new Map(gateBlockers.map(blocker => [blocker?.id, blocker]))
const openGateBlockers = gateBlockers.filter(blocker => blocker?.status === 'open')
const gateCandidate = releaseGate.candidate ?? {}

expect(releaseGate.schemaVersion === 2, `the v${version} release gate must use schemaVersion 2`)
expect(releaseGate.version === version, 'the release-gate version must match package.json')
expect(isIsoDate(releaseGate.reviewedDate), 'the release gate must carry a valid reviewedDate')
expect(
  candidateReviewedDate === releaseGate.reviewedDate,
  'the release gate and release-candidate document must carry the same reviewed date',
)
expect(['GO', 'NO-GO'].includes(releaseGate.status), 'the release gate must carry an explicit GO or NO-GO status')
expect(candidateStatus === releaseGate.status, 'the machine and human release-candidate statuses must agree')
expect(gateCandidate.tag === `v${version}`, 'the release gate candidate tag must match the app version')
expect(
  gateCandidate.releaseId === null || Number.isSafeInteger(gateCandidate.releaseId),
  'the release gate candidate releaseId must be null or an exact numeric GitHub release ID',
)
expect(
  gateCandidate.sourceCommit === null || /^[0-9a-f]{40}$/.test(gateCandidate.sourceCommit),
  'the release gate candidate sourceCommit must be null or a full commit SHA',
)
expect(
  gateCandidate.assetManifestSha256 === null || /^[0-9a-f]{64}$/.test(gateCandidate.assetManifestSha256),
  'the release gate candidate assetManifestSha256 must be null or a SHA-256 digest',
)
expect(
  ['undecided', 'signed', 'unavailable'].includes(gateCandidate.updater),
  'the release gate candidate updater decision must be undecided, signed, or unavailable',
)
expect(
  gateCandidate.updater === 'signed'
    ? isTauriUpdaterPublicKey(gateCandidate.updaterPublicKey)
    : gateCandidate.updaterPublicKey === null,
  'the release gate must carry an approved Tauri updater public key only for a signed updater candidate',
)
expect(
  gateCandidate.publicationDate === null || isIsoDate(gateCandidate.publicationDate),
  'the release gate candidate publicationDate must be null or an ISO date',
)
expect(
  gateCandidate.approvedBy === null ||
    (typeof gateCandidate.approvedBy === 'string' && gateCandidate.approvedBy.trim().length > 0),
  'the release gate candidate approvedBy must be null or a named accountable reviewer',
)
expect(
  Object.hasOwn(gateCandidate, 'releaseTaggerEmail') &&
    (gateCandidate.releaseTaggerEmail === null || isTaggerEmail(gateCandidate.releaseTaggerEmail)),
  "the release gate candidate releaseTaggerEmail must be null or the release owner's verified GitHub email",
)
expect(
  gateBlockerIds.length === new Set(gateBlockerIds).size,
  'the release gate must not contain duplicate blocker IDs',
)
expect(Array.isArray(releaseGate.blockers), 'the release gate must contain a blockers array')
for (const blocker of gateBlockers) {
  expect(
    typeof blocker?.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(blocker.id),
    'every release blocker must have a stable kebab-case ID',
  )
  expect(
    ['open', 'closed'].includes(blocker?.status),
    `release blocker ${blocker?.id ?? '<unknown>'} has invalid status`,
  )
  expect(blocker?.version === version, `release blocker ${blocker?.id ?? '<unknown>'} must match version ${version}`)
  expect(
    blocker?.reviewedDate === releaseGate.reviewedDate && isIsoDate(blocker?.reviewedDate),
    `release blocker ${blocker?.id ?? '<unknown>'} must carry the gate reviewed date`,
  )
  expect(
    Array.isArray(blocker?.evidenceNeeded) &&
      blocker.evidenceNeeded.length > 0 &&
      blocker.evidenceNeeded.every(item => typeof item === 'string' && item.trim().length > 0),
    `release blocker ${blocker?.id ?? '<unknown>'} must list concrete evidenceNeeded`,
  )
  if (blocker?.status === 'closed') {
    expect(
      isIsoDate(blocker?.closedDate) && blocker.closedDate <= releaseGate.reviewedDate,
      `closed release blocker ${blocker?.id ?? '<unknown>'} must carry a valid closedDate no later than the review date`,
    )
    expect(
      typeof blocker?.closedBy === 'string' && blocker.closedBy.trim().length > 0,
      `closed release blocker ${blocker?.id ?? '<unknown>'} must identify the accountable reviewer`,
    )
    expect(
      Array.isArray(blocker?.evidenceRefs) &&
        blocker.evidenceRefs.length > 0 &&
        blocker.evidenceRefs.every(item => typeof item === 'string' && item.trim().length > 0),
      `closed release blocker ${blocker?.id ?? '<unknown>'} must retain nonempty evidenceRefs`,
    )
  }
}
expect(
  (releaseGate.status === 'GO' && openGateBlockers.length === 0) ||
    (releaseGate.status === 'NO-GO' && openGateBlockers.length > 0),
  'GO requires zero open blockers; NO-GO requires at least one open blocker',
)
if (requiresPublicationReadyHeading) {
  expect(releaseGate.status === 'GO', 'the machine-readable release gate must be GO before publication')
  expect(openGateBlockers.length === 0, 'every machine-readable release blocker must be closed before publication')
  expect(
    Number.isSafeInteger(gateCandidate.releaseId) && gateCandidate.releaseId > 0,
    'publication requires the exact reviewed private draft release ID',
  )
  expect(/^[0-9a-f]{40}$/.test(gateCandidate.sourceCommit), 'publication requires the exact candidate source commit')
  expect(
    /^[0-9a-f]{64}$/.test(gateCandidate.assetManifestSha256),
    'publication requires the reviewed candidate asset-manifest SHA-256',
  )
  expect(['signed', 'unavailable'].includes(gateCandidate.updater), 'publication requires an updater decision')
  expect(
    gateCandidate.updater === 'signed'
      ? isTauriUpdaterPublicKey(gateCandidate.updaterPublicKey)
      : gateCandidate.updaterPublicKey === null,
    'publication requires updater-key state consistent with the approved updater decision',
  )
  expect(isIsoDate(gateCandidate.publicationDate), 'publication requires the actual release date')
  expect(
    changelog.includes(`## [${version}] - ${gateCandidate.publicationDate}`),
    'publication requires the changelog heading to match the approved publication date exactly',
  )
  expect(
    typeof gateCandidate.approvedBy === 'string' && gateCandidate.approvedBy.trim().length > 0,
    'publication requires a named accountable reviewer',
  )
  expect(
    isTaggerEmail(gateCandidate.releaseTaggerEmail),
    'publication requires the release owner tagger email that the signed release tag must carry',
  )
}

expect(packageLock.version === version, 'package-lock.json top-level version must match package.json')
expect(
  packageLock.packages?.['']?.version === version,
  'package-lock.json root package version must match package.json',
)
expect(tauriConfig.version === version, 'tauri.conf.json version must match package.json')
expect(cargoPackageVersion === version, 'Cargo.toml package version must match package.json')
expect(cargoLockVersion === version, 'Cargo.lock depo-audio version must match package.json')

const forbiddenModels = [
  'dccrn_plus.onnx',
  'dfn3_config.ini',
  'dfn3_df_dec.onnx',
  'dfn3_enc.onnx',
  'dfn3_erb_dec.onnx',
  'dnsmos_sig_bak_ovr.onnx',
  'flashsr.onnx',
  'silero_vad.onnx',
  'smart-turn-v3-int8.onnx',
  'speaker_embed.onnx',
  'speaker_seg_int8.onnx',
  'weights.rnn',
]
const forbiddenModelHashes = [
  '1a331345f04805badbb495c775a6ddffcdd1a732567d5ec8b3d5749e3c7a5e4b',
  '23114ce3b0f6464b763ee62f7bb8aab6b2a129a21eabd5bcfe59413db05f278a',
  '269fbebdb513aa23cddfbb593542ecc540284a91849ac50516870e1ac78f6edd',
  '3d072c8fb04446955a365b533686e7e06015ad09929bb824b910c72ff89f5be1',
  '7c5399d3da8a50ebef1c1a0ae421b33376aa5e45d0e92df16da7e83c9c131916',
  'a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808',
  'ab669a1d10afe20911728b33053a452071042317a90581092b325da7b2f9d895',
  'd582f4b4c6b48205de7e0643c57df0df5615a3c176189be3fc461e9d18827b5d',
  'e255c76b227f16f7f392cc43677c38bd2c5aa129f042a2ba3eb03fb29e470c7a',
  'e6de5fbfadf7ec91d1b24d6a6ccfd0290cb4d8bf555c5eab3ce41506f67a58b1',
]
const bundleResources = tauriConfig.bundle?.resources ?? []
expect(
  !bundleResources.some(resource => /(?:^|\/)(?:model|models|onnxruntime)(?:\/|$)|\.onnx$/i.test(resource)),
  'tauri.conf.json must not bundle learned-model material or ONNX Runtime',
)
// Playback keys can press Play with Separate channels on, which is not a user
// gesture. That is heard because wry's autoplay default adds
// --autoplay-policy=no-user-gesture-required to WebView2, but only while no
// additionalBrowserArgs are set (src/components/Player/PlayerTab.jsx onPlay).
// Setting them, or turning autoplay off, needs that path rechecked first.
expect(
  (tauriConfig.app?.windows ?? []).every(
    window => window.additionalBrowserArgs === undefined && window.autoplay !== false,
  ),
  'tauri.conf.json windows must not set additionalBrowserArgs or turn off autoplay (playback keys and Separate channels rely on gesture-free playback)',
)
// tauri-build 2.7+ statically links the MSVC runtime into the Windows binary
// unless this is false. Keep the dynamic linking every earlier candidate was
// built with; embedding the runtime is a ledger and owner decision, not a default.
expect(
  tauriConfig.build?.windows?.staticVCRuntime === false &&
    tauriConfig.bundle?.windows?.bundleVCRuntime === undefined &&
    !releaseWorkflow.includes('STATIC_VCRUNTIME') &&
    !ciWorkflow.includes('STATIC_VCRUNTIME'),
  'tauri.conf.json must set build.windows.staticVCRuntime to false, and nothing may bundle or statically link the Visual C++ runtime',
)
expect(
  modelsSource.includes('legacy_model_cleanup_catalog') &&
    modelsSource.includes('delete_legacy_model') &&
    !modelsSource.includes('download_model') &&
    !modelsSource.includes('reqwest::') &&
    !modelsSource.includes('http://') &&
    !modelsSource.includes('https://'),
  'models.rs must expose only deletion-only legacy cleanup without a network installation path',
)
for (const filename of forbiddenModels) {
  expect(artifactInventory.includes(`'${filename}'`), `artifact inventory must reject model material ${filename}`)
  expect(
    modelDistributionVerifier.includes(`'${filename}'`),
    `source distribution verifier must reject model material ${filename}`,
  )
}
for (const hash of forbiddenModelHashes) {
  expect(artifactInventory.includes(`'${hash}'`), `artifact inventory must reject known model bytes ${hash}`)
  expect(modelDistributionVerifier.includes(`'${hash}'`), `source verifier must reject known model bytes ${hash}`)
}
expect(
  packageJson.scripts['models:check'] === 'node scripts/verify-model-distribution.mjs' &&
    packageJson.scripts['models:self-test'] === 'node scripts/verify-model-distribution.mjs --self-test' &&
    packageJson.scripts['release:check'].includes('npm run models:check') &&
    packageJson.scripts['release:check'].includes('npm run models:self-test') &&
    modelDistributionVerifier.includes('Model distribution contract verified') &&
    modelDistributionVerifier.includes('Model distribution contract self-test OK') &&
    ciWorkflow.includes('npm run models:check') &&
    releaseWorkflow.includes('npm run models:check') &&
    !releaseWorkflow.toLowerCase().includes('onnxruntime'),
  'source, CI, release, and negative-test contracts must enforce the zero learned-model boundary',
)
expect(
  !setupDev.toLowerCase().includes('onnxruntime') &&
    !setupDev.includes('ORT_DYLIB_PATH') &&
    !macPackagedSmoke.includes('ORT_DYLIB_PATH') &&
    !windowsPackagedSmoke.includes('ORT_DYLIB_PATH') &&
    !macPackagedSmoke.includes('ort_loads_and_runs_silero_vad') &&
    !windowsPackagedSmoke.includes('ort_loads_and_runs_silero_vad') &&
    !exportDccrnPresent &&
    !gitIgnore.includes('resources/onnxruntime'),
  'active setup, packaged smoke, export, and ignore paths must not restore learned-model runtime material',
)

const unreleasedPosition = changelog.indexOf('## [Unreleased]')
const datedReleaseHeading = new RegExp(`^## \\[${escapedVersion}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm')
const releaseHeading = requiresPublicationReadyHeading
  ? datedReleaseHeading
  : new RegExp(`^## \\[${escapedVersion}\\] - (?:\\d{4}-\\d{2}-\\d{2}|Unpublished)$`, 'm')
const releaseMatch = changelog.match(releaseHeading)
expect(unreleasedPosition >= 0, 'CHANGELOG.md must retain an Unreleased heading')
expect(
  releaseMatch,
  requiresPublicationReadyHeading
    ? `CHANGELOG.md must contain a dated ${version} release heading before publication`
    : `CHANGELOG.md must contain a dated or explicitly Unpublished ${version} heading`,
)
if (releaseMatch) {
  expect(
    unreleasedPosition < releaseMatch.index,
    'The Unreleased changelog heading must precede the current release heading',
  )
  // release.yml refuses to build a draft whose notes lack this heading, so
  // catch a missing one here instead of at dispatch.
  const sectionEnd = changelog.indexOf('\n## [', releaseMatch.index + releaseMatch[0].length)
  const releaseSection = changelog.slice(releaseMatch.index, sectionEnd < 0 ? undefined : sectionEnd)
  expect(
    releaseSection.includes('\n### What this release includes\n') &&
      releaseWorkflow.includes("section.includes('### What this release includes')"),
    `The ${version} changelog section and release.yml must both use the "### What this release includes" heading`,
  )
}
expect(
  requiresPublicationReadyHeading
    ? candidateIsGo
    : releaseCandidate.includes('Status: **NO-GO for publication; private RC evidence only**') ||
        releaseCandidate.includes('Status: **GO for publication**'),
  requiresPublicationReadyHeading
    ? 'the reviewed release-candidate status must be GO before publication'
    : 'the release-candidate document must carry an explicit GO or NO-GO status',
)

expect(
  !releaseWorkflow.includes('includeUpdaterJson:'),
  'release.yml uses an invalid tauri-action input: includeUpdaterJson',
)
expect(
  !releaseWorkflow.includes('uploadUpdaterJson:') && !releaseWorkflow.includes('uploadUpdaterSignatures:'),
  'build-only tauri-action steps must never upload updater metadata or signatures directly',
)
expect(
  releaseWorkflow.includes('createUpdaterArtifacts: true') &&
    releaseWorkflow.includes('find src-tauri/target/universal-apple-darwin/release/bundle \\') &&
    releaseWorkflow.includes("-type f -name '*.sig'") &&
    releaseWorkflow.includes("-Filter '*.sig'"),
  'updater artifacts must only be created with verified keys and routed through the safe draft uploader',
)
// The DMG bundler only skips its Finder window-layout AppleScript when CI is
// exactly "true" and TAURI_BUNDLER_DMG_IGNORE_CI is not "true". On a self-hosted
// Mac that AppleScript waits on a Finder automation prompt and times out, so
// both macOS build steps pin both values themselves.
const workflowStep = name => {
  const start = releaseWorkflow.indexOf(`- name: ${name}\n`)
  if (start === -1) return ''
  const end = releaseWorkflow.indexOf('\n      - name: ', start + 1)
  return releaseWorkflow.slice(start, end === -1 ? undefined : end)
}
for (const name of ['Build unsigned macOS packages', 'Build signed and notarized macOS packages']) {
  const step = workflowStep(name)
  expect(
    step.includes("CI: 'true'") && step.includes("TAURI_BUNDLER_DMG_IGNORE_CI: 'false'"),
    `release.yml step "${name}" must pin CI: 'true' and TAURI_BUNDLER_DMG_IGNORE_CI: 'false' so the DMG bundler skips Finder`,
  )
}
expect(releaseWorkflow.includes('draft: true'), 'release.yml must create a private draft release')
expect(
  releaseWorkflow.includes('release_id: ${{ steps.create-draft.outputs.release_id }}') &&
    releaseWorkflow.includes('name: Create or reuse one empty commit-bound draft release') &&
    releaseWorkflow.includes('target_commitish: $commit') &&
    releaseWorkflow.includes('.target_commitish == $commit and') &&
    releaseWorkflow.includes('(.assets | length) == 0 and') &&
    releaseWorkflow.includes('.name == $name and') &&
    releaseWorkflow.includes('.body == $body and') &&
    releaseWorkflow.includes('.prerelease == $prerelease') &&
    releaseWorkflow.includes('echo "release_id=$release_id" >> "$GITHUB_OUTPUT"') &&
    !releaseWorkflow.includes('releaseId:') &&
    !releaseWorkflow.includes('tagName:') &&
    !releaseWorkflow.includes('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n        with:'),
  'release.yml must create or safely reuse one empty exact commit-bound draft while keeping tauri-action build-only',
)
const draftAssetUploadCalls = releaseWorkflow.match(/scripts\/upload-draft-release-assets\.mjs/g) ?? []
expect(
  draftAssetUploadCalls.length >= 3 &&
    !releaseWorkflow.includes('gh release upload') &&
    draftAssetUpload.includes('release?.draft !== true') &&
    draftAssetUpload.includes('release?.target_commitish !== contract.commit') &&
    draftAssetUpload.includes('Draft release already contains asset') &&
    draftAssetUpload.includes("process.argv.includes('--self-test')") &&
    packageJson.scripts['release:check'].includes('upload-draft-release-assets.mjs --self-test'),
  'release evidence uploads must target the verified draft ID through the self-tested fail-closed upload helper',
)
expect(
  releaseFinalizeJob.includes('name: Verify the complete release remains a private draft') &&
    releaseFinalizeJob.includes('contents: write') &&
    !releaseFinalizeJob.includes('uses: actions/checkout') &&
    releaseFinalizeGhCommands.length === 2 &&
    releaseFinalizeJob.includes('release=$(gh api "repos/$GITHUB_REPOSITORY/releases/$RELEASE_ID")') &&
    releaseFinalizeJob.includes('if gh api "repos/$GITHUB_REPOSITORY/releases/tags/$TAG" >/dev/null 2>&1; then') &&
    releaseFinalizeJob.includes('count=$(grep -Ec "$pattern" <<<"$names" || true)') &&
    releaseFinalizeJob.includes('count=$(grep -Fxc -- "$name" <<<"$names" || true)') &&
    releaseFinalizeJob.includes('require_exact "$required" "$required"') &&
    !releaseFinalizeJob.includes('require_one "$required"') &&
    releaseFinalizeJob.includes(
      "require_exact 'dependency evidence toolchain record' 'DEPENDENCY-EVIDENCE-TOOLCHAIN.txt'",
    ) &&
    releaseFinalizeJob.includes('signature_count=$(grep -Ec \'\\.sig$\' <<<"$names" || true)') &&
    releaseFinalizeJob.includes('latest_count=$(grep -Fxc -- \'latest.json\' <<<"$names" || true)') &&
    releaseFinalizeJob.includes(
      'require_exact \'universal macOS updater signature\' "DepoAudio_${version}_universal.app.tar.gz.sig"',
    ) &&
    releaseFinalizeJob.includes(
      'require_exact \'Windows MSI updater signature\' "DepoAudio_${version}_x64_en-US.msi.sig"',
    ) &&
    releaseFinalizeJob.includes(
      'require_exact \'Windows NSIS updater signature\' "DepoAudio_${version}_x64-setup.exe.sig"',
    ) &&
    releaseFinalizeJob.includes('[ "$signature_count" = \'3\' ]') &&
    releaseFinalizeJob.includes('signed updater candidate contains an unexpected signature asset') &&
    releaseFinalizeJob.includes('.draft == true') &&
    releaseFinalizeJob.includes('a published release appeared before final draft verification') &&
    !releaseFinalizeJob.includes('make_latest'),
  'release finalization must only audit the complete private draft and must never publish it',
)
expect(
  promoteDraftWorkflow.includes('name: Audit release draft') &&
    promoteDraftWorkflow.includes('contents: read') &&
    promoteDraftWorkflow.includes('.draft == true') &&
    !promoteDraftWorkflow.includes('contents: write') &&
    !promoteDraftWorkflow.includes('gh release upload') &&
    !promoteDraftWorkflow.includes('gh release edit') &&
    !promoteDraftWorkflow.includes('-X DELETE') &&
    !promoteDraftWorkflow.includes('--method DELETE') &&
    !promoteDraftWorkflow.includes('--method PATCH') &&
    !promoteDraftWorkflow.includes('--method POST'),
  'promote-draft.yml must remain a read-only audit with no upload, delete, promotion, or publication path',
)
const protectedPublicationJob = publishReleaseWorkflow.slice(publishReleaseWorkflow.indexOf('\n  publish:\n'))
const publicationReadyCalls = publishReleaseWorkflow.match(/release-contract-check\.mjs --publication-ready/g) ?? []
expect(
  releaseInspectionJob.includes('contents: write') &&
    releaseInspectionJob.includes('--phase inspect') &&
    releaseInspectionJob.includes('persist-credentials: false') &&
    !releaseInspectionJob.includes('scripts/upload-draft-release-assets.mjs') &&
    publicationHelper.includes("let githubRequestMode = 'read-only'") &&
    publicationHelper.includes("githubRequestMode === 'read-only' && normalized !== 'GET'") &&
    publicationHelper.includes('configureGitHubRequestMode(options.phase)') &&
    publicationHelper.includes("fail('Read-only inspection accepted a GitHub mutation')"),
  'candidate inspection must retain a read-only implementation while requesting the access GitHub requires for private drafts',
)
expect(
  protectedPublicationJob.includes('environment: release-publication') &&
    protectedPublicationJob.includes('ref: ${{ github.sha }}') &&
    protectedPublicationJob.includes('release-contract-check.mjs --publication-ready') &&
    publicationReadyCalls.length === 1 &&
    protectedPublicationJob.includes('Verify publication environment protections') &&
    protectedPublicationJob.includes('.type == "wait_timer"') &&
    protectedPublicationJob.includes('.wait_timer >= 1440') &&
    protectedPublicationJob.includes('.can_admins_bypass == false') &&
    publicationHelper.includes('environment.can_admins_bypass !== false') &&
    publicationHelper.includes('annotated.tagger?.email') &&
    publicationHelper.includes('taggerEmail: candidate.releaseTaggerEmail') &&
    publicationHelper.includes("const ALLOWED_TAG_BYPASS_ACTOR_TYPES = ['RepositoryRole', 'OrganizationAdmin']") &&
    !publishReleaseWorkflow.includes('.prevent_self_review == true') &&
    protectedPublicationJob.includes("--header 'X-GitHub-Api-Version: 2026-03-10'") &&
    protectedPublicationJob.includes('.deployment_branch_policy.custom_branch_policies == true') &&
    protectedPublicationJob.includes('.total_count == 1') &&
    protectedPublicationJob.includes('.branch_policies[0].name == "main"') &&
    publishReleaseWorkflow.includes('--phase inspect') &&
    protectedPublicationJob.includes('--phase prepare') &&
    protectedPublicationJob.includes('--phase publish') &&
    protectedPublicationJob.includes('APPROVAL_COMMIT: ${{ github.sha }}') &&
    protectedPublicationJob.includes('PUBLICATION-UPLOAD-PLAN.json') &&
    protectedPublicationJob.includes('scripts/upload-draft-release-assets.mjs') &&
    !publishReleaseWorkflow.includes('gh release upload') &&
    !publishReleaseWorkflow.includes('--method DELETE') &&
    !publishReleaseWorkflow.includes('-X DELETE') &&
    publicationHelper.includes('verifyMinisignFile') &&
    publicationHelper.includes('const MINIMUM_WAIT_TIMER_MINUTES = 1440') &&
    publicationHelper.includes("const REQUIRED_TAG_RULES = ['creation', 'update', 'deletion']") &&
    (publicationHelper.match(/await verifyReleaseProtections\(repo, candidate, token\)/g) ?? []).length === 3 &&
    publicationHelper.includes('validateSignedReleaseTag(reference, annotated') &&
    !publicationHelper.includes('/git/refs`') &&
    releaseCandidate.includes(`git tag -s v${version}`) &&
    publicationHelper.includes('releaseAssetContract(final) !== finalAssetContract') &&
    packageJson.scripts['release:check'].includes('prepare-release-publication.mjs --self-test'),
  'publication must use the protected (wait timer without administrator bypass, protected tag signed by the recorded owner), immutable, approval-bound, self-tested release workflow without deletion, replacement, or tag-creation paths',
)
// publish-release.yml reads the gate through package.json's version. Its
// concurrency group and confirmation strings are evaluated before checkout, so
// they stay literal and must name the current release tag.
expect(
  !/docs\/V\d+\.\d+\.\d+-RELEASE-(?:GATE|CANDIDATE)/.test(publishReleaseWorkflow.replace(/^\s*#.*$/gm, '')) &&
    publishReleaseWorkflow.includes("require('./docs/V' + require('./package.json').version + '-RELEASE-GATE.json')") &&
    !/docs\/V\d+\.\d+\.\d+-RELEASE-GATE/.test(publicationHelper) &&
    publicationHelper.includes('const GATE_PATH = new URL(`../docs/V${PACKAGE_VERSION}-RELEASE-GATE.json`'),
  'publish-release.yml and prepare-release-publication.mjs must locate the release gate from package.json',
)
expect(
  publishReleaseWorkflow.includes(`group: release-v${version}\n`) &&
    publishReleaseWorkflow.includes(`description: 'Type INSPECT v${version} or PUBLISH v${version} exactly'`) &&
    publishReleaseWorkflow.includes(`test "$CONFIRMATION" = 'INSPECT v${version}'`) &&
    publishReleaseWorkflow.includes(`test "$CONFIRMATION" = 'PUBLISH v${version}'`) &&
    !/(?:INSPECT|PUBLISH) v(?!\$)/.test(
      publishReleaseWorkflow.replaceAll(`INSPECT v${version}`, '').replaceAll(`PUBLISH v${version}`, ''),
    ) &&
    !/group: release-v(?!\$)/.test(publishReleaseWorkflow.replace(`group: release-v${version}\n`, '')),
  `publish-release.yml concurrency group and INSPECT/PUBLISH confirmations must name v${version}`,
)
expect(
  releaseWorkflow.includes("NODE_VERSION: '22.23.1'") && releaseWorkflow.includes("RUST_VERSION: '1.98.0'"),
  'release.yml must pin the verified Node and Rust candidate toolchains',
)
expect(
  releaseWorkflow.includes('target_commitish: $commit') && releaseWorkflow.includes('--arg commit "$GITHUB_SHA"'),
  'release.yml must bind the draft to the workflow commit',
)
expect(
  releaseWorkflow.includes('on:\n  workflow_dispatch:') &&
    !releaseWorkflow.includes('\n  push:') &&
    !releaseWorkflow.includes('github.ref_name') &&
    releaseWorkflow.includes('Verify release source is main') &&
    releaseWorkflow.includes('git merge-base --is-ancestor "$GITHUB_SHA" refs/remotes/origin/main'),
  'release.yml must be a dispatch-only private-candidate workflow for commits contained in main',
)
expect(
  releaseWorkflow.includes('[ "$GITHUB_REF" != "refs/heads/main" ]'),
  'release.yml must reject a manual release dispatch from a non-main branch',
)
expect(
  releaseWorkflow.includes('multiple private drafts already use $TAG') &&
    releaseWorkflow.includes('does not match the exact reusable contract') &&
    releaseWorkflow.includes('the release workflow never deletes drafts or replaces assets') &&
    !releaseWorkflow.includes('-X DELETE "repos/$GITHUB_REPOSITORY/releases/$id"'),
  'release.yml must reuse only one exact empty draft and fail closed on stale, populated, or duplicate drafts',
)
expect(
  releaseWorkflow.includes('already exists at $tagged_commit before candidate construction') &&
    !releaseWorkflow.includes('Existing tag $tag resolves to this run') &&
    releaseWorkflow.includes('The release owner pushes the signed tag (runbook step 10) only after the candidate') &&
    !releaseWorkflow.includes('may be bound during protected publication') &&
    !releaseWorkflow.includes('must create or verify the approved tag'),
  "candidate construction must reject every pre-existing release tag and point to the release owner's signed tag",
)
expect(
  releaseWorkflow.includes('Smoke-test packaged app startup (Windows)') &&
    releaseWorkflow.includes('Smoke-test packaged native payloads and NSIS startup (Windows)') &&
    releaseWorkflow.includes('run: ./scripts/windows-packaged-smoke.ps1') &&
    windowsPackagedSmoke.includes("-Filter 'ffprobe.exe'") &&
    windowsPackagedSmoke.includes("$_.Name -like '*.onnx'") &&
    windowsPackagedSmoke.includes("$_.Name -ieq 'onnxruntime.dll'") &&
    windowsPackagedSmoke.includes('-c:a ftr') &&
    windowsPackagedSmoke.includes("$probe.streams[0].codec_name -ne 'ftr'") &&
    !windowsPackagedSmoke.includes('$ffprobe.FullName -v error -c:a ftr') &&
    windowsPackagedSmoke.includes("Invoke-PackagedNativeSmoke -Root $msiRoot -Label 'MSI'") &&
    windowsPackagedSmoke.includes("Invoke-PackagedNativeSmoke -Root $nsisRoot -Label 'NSIS'") &&
    windowsPackagedSmoke.includes('Invoke-PackagedStartup -App $nsisApp'),
  'release.yml must FTR-inspect and native-smoke both Windows installer payloads and startup-smoke both MSI and NSIS payloads',
)
expect(
  releaseWorkflow.includes("'src-tauri\\target\\release\\bundle\\msi'"),
  'release.yml must inspect the Windows bundle directory produced without an explicit target argument',
)
expect(
  releaseWorkflow.includes('Smoke-test downloadable macOS containers') &&
    releaseWorkflow.includes('run: bash scripts/macos-packaged-smoke.sh') &&
    macPackagedSmoke.includes('hdiutil attach "$dmg"') &&
    macPackagedSmoke.includes('tar xzf "$app_archive"') &&
    macPackagedSmoke.includes('local ffprobe="$app/Contents/MacOS/ffprobe"') &&
    macPackagedSmoke.includes("-iname '*.onnx'") &&
    macPackagedSmoke.includes("-iname 'libonnxruntime*.dylib'") &&
    macPackagedSmoke.includes('-c:a ftr') &&
    macPackagedSmoke.includes('grep -q \'"codec_name": "ftr"\'') &&
    !macPackagedSmoke.includes('"$ffprobe" -v error -c:a ftr') &&
    macPackagedSmoke.includes('codesign --verify --deep --strict') &&
    macPackagedSmoke.includes('if [ "${EXPECT_PLATFORM_SIGNING:-false}" = \'true\' ]') &&
    macPackagedSmoke.includes('xcrun stapler validate "$app"') &&
    macPackagedSmoke.includes('spctl --assess --type execute') &&
    macPackagedSmoke.includes('smoke_app "$dmg_app" \'DMG\'') &&
    macPackagedSmoke.includes('smoke_app "$archive_app" \'Archive\''),
  'release.yml must extract, FTR-inspect, signature-check, and startup-smoke both downloadable macOS containers',
)
expect(
  releaseWorkflow.includes('const marker = `## [${version}] - `') &&
    releaseWorkflow.includes('--arg body "$notes"') &&
    releaseWorkflow.includes('body: $body') &&
    !releaseWorkflow.includes('Release candidate build in progress'),
  'release.yml must populate the draft with the current versioned changelog section',
)
expect(
  releaseWorkflow.includes('Publish macOS inventory and checksum evidence to the draft') &&
    releaseWorkflow.includes('SHA256SUMS-macos.txt') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-macos-dmg.json') &&
    releaseWorkflow.includes('canonical_app_archive="$RUNNER_TEMP/DepoAudio_${version}_universal.app.tar.gz"') &&
    releaseWorkflow.includes('cp "$app_archive" "$canonical_app_archive"') &&
    releaseWorkflow.includes('canonical_app_signature="${canonical_app_archive}.sig"') &&
    releaseWorkflow.includes('release_assets=("$dmg" "$canonical_app_archive")'),
  'release.yml must publish an extracted inventory and checksum manifest for the macOS artifacts',
)
expect(
  releaseWorkflow.includes('Publish Windows inventories and checksum evidence to the draft') &&
    releaseWorkflow.includes('SHA256SUMS-windows.txt') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-windows-msi.json') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-windows-nsis.json'),
  'release.yml must publish extracted inventories and a checksum manifest for Windows installers',
)
const obsoletePrivateFtrSecretNames = [
  'FTR_FIXTURE_URL',
  'FTR_FIXTURE_AUTHORIZATION',
  'FTR_FIXTURE_SIZE',
  'FTR_FIXTURE_SHA256',
  'FTR_FIXTURE_EVIDENCE_ID',
]
expect(
  obsoletePrivateFtrSecretNames.every(name => !releaseWorkflow.includes(name)) &&
    releaseWorkflow.includes('Verify synthetic FTR fixture generator') &&
    releaseWorkflow.includes('node scripts/ftr-smoke-fixture.mjs --generate') &&
    releaseWorkflow.includes('node scripts/ftr-smoke-fixture.mjs --clean') &&
    releaseWorkflow.includes('$RUNNER_TEMP/depoaudio-ftr-smoke/ftr-smoke.trm') &&
    releaseWorkflow.includes("Join-Path $env:RUNNER_TEMP 'depoaudio-ftr-smoke\\ftr-smoke.trm'"),
  'release.yml must generate and normally decode a synthetic FTR fixture without recording secrets or downloads',
)
expect(
  ftrSmokeFixture.includes('function buildSyntheticToneWav()') &&
    ftrSmokeFixture.includes('const AAC_ADTS_AVI_TAG = 0x1600') &&
    ftrSmokeFixture.includes('const FTR_AVI_TAG = 0x4180') &&
    ftrSmokeFixture.includes('`0x${AAC_ADTS_AVI_TAG.toString(16)}`') &&
    ftrSmokeFixture.includes("'-c:a',") &&
    ftrSmokeFixture.includes("'aac',") &&
    ftrSmokeFixture.includes("'-f',") &&
    ftrSmokeFixture.includes("'avi',") &&
    ftrSmokeFixture.includes('mkdir(FIXTURE_DIRECTORY, { recursive: true, mode: 0o700 })') &&
    ftrSmokeFixture.includes("writeFile(TEMPORARY_PATH, ftrBytes, { flag: 'wx', mode: 0o600 })") &&
    ftrSmokeFixture.includes("path.join(runnerTemp, 'depoaudio-ftr-smoke', 'ftr-smoke.trm')") &&
    ftrSmokeFixture.includes('cleanupTemporaryFiles()') &&
    !ftrSmokeFixture.includes('fetch(') &&
    !ftrSmokeFixture.includes('Authorization') &&
    packageJson.scripts['ftr:self-test'] === 'node scripts/ftr-smoke-fixture.mjs --self-test' &&
    packageJson.scripts['release:check'].includes('npm run ftr:self-test') &&
    gitIgnore.includes('/ftr-smoke.trm') &&
    gitIgnore.includes('/ftr-smoke.trm.*.tmp') &&
    artifactInventory.includes("endsWith('.trm')") &&
    artifactInventory.includes('packaged-(?:dmg|archive|msi|nsis)'),
  'synthetic FTR fixture handling must generate a tone-only FTR-tagged AVI, use restrictive temporary files, clean up, and exclude fixtures from artifacts',
)
// A legacy legal-video container is listed only while both platforms
// generate and decode its synthetic fixture at release time.
expect(
  releaseWorkflow.includes('Smoke-test legacy video container audio extraction (macOS)') &&
    releaseWorkflow.includes('Smoke-test legacy video container audio extraction (Windows)') &&
    releaseWorkflow.includes('--ffmpeg src-tauri/binaries/ffmpeg-universal-apple-darwin') &&
    releaseWorkflow.includes('--ffmpeg "src-tauri/binaries/ffmpeg-$arch-apple-darwin"') &&
    releaseWorkflow.includes('--ffprobe "src-tauri/binaries/ffprobe-$arch-apple-darwin"') &&
    releaseWorkflow.includes('--ffprobe src-tauri/binaries/ffprobe-x86_64-pc-windows-msvc.exe') &&
    releaseWorkflow.includes('node scripts/container-smoke-fixtures.mjs --clean') &&
    containerSmokeFixtures.includes("'-xerror', '-i', fixture, '-map', '0:a:0', '-f', 'null'") &&
    containerSmokeFixtures.includes("'-xerror', '-i', fixture, '-map', '0:a:0', ...output.args") &&
    containerSmokeFixtures.includes('assert.deepEqual(APP_OUTPUTS, appOutputsFromHelpers(helpers)') &&
    !containerSmokeFixtures.includes('fetch(') &&
    helpersSource.includes(
      '// Legacy legal-video containers (smoke-tested at release by scripts/container-smoke-fixtures.mjs)',
    ) &&
    helpersSource.includes('let mut args: Vec<String> = vec!["-vn".into(), "-sn".into()];') &&
    packageJson.scripts['containers:self-test'] === 'node scripts/container-smoke-fixtures.mjs --self-test' &&
    packageJson.scripts['release:check'].includes('npm run containers:self-test') &&
    macFfmpegBuild.includes('pcm_s16le mp2 ac3 wmav2 wmapro wmavoice pcm_dvd pcm_bluray') &&
    macFfmpegBuild.includes('avi mpeg mpegts asf'),
  'release.yml must generate and decode a synthetic fixture for every listed legacy video container on macOS and Windows, and outputs must drop video',
)
// DigitalCAT .dm audio is read by dm.rs into a WAV; both platforms' sidecars
// must carry the decoders that WAV can need, and the container smoke must
// decode synthetic .dm fixtures through a JavaScript copy of the layout and
// the WAVs dm.rs itself wrote for scripts/fixtures/dm.
expect(
  macFfmpegBuild.includes('pcm_dvd pcm_bluray gsm_ms adpcm_ima_wav adpcm_ms pcm_alaw pcm_mulaw; do') &&
    releaseWorkflow.includes('Check bundled FFmpeg has the DigitalCAT .dm decoders (Windows)') &&
    releaseWorkflow.includes("@('gsm_ms', 'adpcm_ima_wav', 'adpcm_ms', 'pcm_alaw', 'pcm_mulaw')") &&
    containerSmokeFixtures.includes(
      "export const DM_DECODERS = ['gsm_ms', 'adpcm_ima_wav', 'adpcm_ms', 'pcm_alaw', 'pcm_mulaw']",
    ) &&
    containerSmokeFixtures.includes('await generateDm(ffmpeg)') &&
    containerSmokeFixtures.includes('await checkDm(ffmpeg, ffprobe, tag)') &&
    containerSmokeFixtures.includes('await checkGoldenDm(ffmpeg, ffprobe)') &&
    gitAttributes.includes('*.dm binary') &&
    helpersSource.includes('if has_extension(src, "dm") {'),
  'macOS and Windows sidecars must have the DigitalCAT .dm decoders, and the release smoke must decode synthetic .dm fixtures and the WAVs dm.rs wrote for the committed ones',
)
expect(
  macFfmpegBuild.includes('pcm_alaw pcm_mulaw pcm_u8 pcm_s24le pcm_s32le adpcm_ima_wav gsm_ms mp3float') &&
    macFfmpegBuild.includes('ebur128 amerge') &&
    releaseWorkflow.includes('Check DCR decoders and channel merge (Windows)') &&
    releaseWorkflow.includes("'adpcm_ima_wav', 'gsm_ms', 'mp3float'") &&
    releaseWorkflow.includes('Bundled FFmpeg lacks the amerge filter (DCR)'),
  'both bundled FFmpeg builds must keep the decoders and the amerge filter the DCR reader needs',
)
expect(
  tauriConfig.bundle?.windows?.webviewInstallMode?.type === 'downloadBootstrapper' &&
    tauriConfig.bundle?.windows?.webviewInstallMode?.silent === true &&
    releaseWorkflow.includes('scripts/windows-webview2-evidence.ps1') &&
    releaseWorkflow.includes('WEBVIEW2-EVIDENCE-windows.json') &&
    !releaseWorkflow.includes('WEBVIEW2-SIGNATURE-windows.txt') &&
    !publicationHelper.includes('WEBVIEW2-SIGNATURE-windows.txt') &&
    releaseWorkflow.indexOf('./scripts/windows-packaged-smoke.ps1') >= 0 &&
    releaseWorkflow.indexOf('./scripts/windows-packaged-smoke.ps1') <
      releaseWorkflow.indexOf('& ./scripts/windows-webview2-evidence.ps1') &&
    webviewEvidence.includes(`$tauriCliVersion -ne '${lockedTauriCliVersion}'`) &&
    webviewEvidence.includes("$installMode.type -ne 'downloadBootstrapper'") &&
    webviewEvidence.includes('SELECT `Name`, `Data` FROM `Binary`') &&
    webviewEvidence.includes('carries a WebView2 installer') &&
    webviewEvidence.includes('has no custom action that downloads the WebView2 bootstrapper') &&
    webviewEvidence.includes('microsoftBinariesRedistributed = $false'),
  'Windows installers must download WebView2 at install time and the release must prove neither installer carries a WebView2 installer',
)
expect(
  bundleResources.includes('resources/third-party/rust') &&
    cargoToml.includes('publish = false') &&
    aboutPolicy.includes('ignore-dev-dependencies = true') &&
    !aboutPolicy.includes('"OpenSSL"') &&
    aboutPolicy.includes('aarch64-apple-darwin') &&
    aboutPolicy.includes('x86_64-pc-windows-msvc') &&
    aboutTemplate.includes('DepoAudio Rust third-party licenses') &&
    rustLicenseReport.includes('DepoAudio Rust third-party licenses') &&
    artifactInventory.includes('Missing generated Rust third-party license report'),
  'the locked supported-target Cargo union must produce a bundled third-party report without including DepoAudio itself',
)
expect(
  releaseWorkflow.includes('dependency-evidence:') &&
    releaseWorkflow.includes('publish-dependency-evidence:') &&
    releaseWorkflow.includes("CARGO_ABOUT_SIZE: '6732751'") &&
    releaseWorkflow.includes(
      "CARGO_ABOUT_SHA256: '9099a59e820c38a68b9d65f300662a567d56562f9a10f6aa4c7e86c17c2566af'",
    ) &&
    releaseWorkflow.includes("CARGO_CYCLONEDX_SIZE: '1766496'") &&
    releaseWorkflow.includes(
      "CARGO_CYCLONEDX_SHA256: '9bd3e599314f50810c9d98b8b68a617ff9d3cc20873968d90b29d121f6b226ff'",
    ) &&
    releaseWorkflow.includes('CARGO_NET_OFFLINE=true cargo about generate') &&
    releaseWorkflow.includes('normalize-cargo-about-report.mjs') &&
    releaseWorkflow.includes('--no-build-deps') &&
    releaseWorkflow.includes('npm sbom') &&
    releaseWorkflow.includes('SHA256SUMS-dependency-evidence.txt') &&
    releaseWorkflow.includes('needs: [prepare, dependency-evidence, windows-ffmpeg]') &&
    releaseWorkflow.includes('needs: [prepare, release, dependency-evidence]') &&
    releaseWorkflow.includes('needs: [prepare, release, publish-dependency-evidence]') &&
    releaseWorkflow.includes('actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9') &&
    releaseWorkflow.includes('actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333') &&
    sbomNormalizer.includes('delete document.serialNumber') &&
    sbomNormalizer.includes('depoaudio:source-commit') &&
    sbomNormalizer.includes('path+file://') &&
    cargoAboutNormalizer.includes("replaceAll('\\r\\n', '\\n')") &&
    releaseWorkflow.includes('generate-javascript-notices.mjs --strict --check') &&
    releaseWorkflow.includes("reject_partial 'Updater'") &&
    releaseWorkflow.includes("reject_partial 'Apple'") &&
    releaseWorkflow.includes("reject_partial 'Windows'") &&
    releaseWorkflow.includes('RELEASE-CANDIDATE-POINTER.json') &&
    releaseWorkflow.includes('release-candidate-pointer-${{ github.sha }}') &&
    releaseWorkflow.includes('DepoAudio_${version}_javascript-third-party-notices.html') &&
    releaseWorkflow.includes('DepoAudio_${version}_javascript-components.json') &&
    publicationHelper.includes('DepoAudio_${version}_javascript-third-party-notices.html') &&
    publicationHelper.includes('DepoAudio_${version}_javascript-components.json') &&
    publicationHelper.includes('missing JavaScript notice evidence') &&
    packageJson.scripts['release:check'].includes('normalize-release-sbom.mjs --self-test') &&
    packageJson.scripts['release:check'].includes('normalize-cargo-about-report.mjs --self-test'),
  'release.yml must generate reproducible commit-bound Rust/npm evidence before packaging and publish it before finalization',
)
expect(
  javascriptNoticeComponents.schemaVersion === 1 &&
    javascriptNoticeComponents.componentCount === 57 &&
    javascriptNoticeComponents.javascriptComponentCount === 55 &&
    javascriptNoticeComponents.generatedCssComponentCount === 2 &&
    javascriptNoticeComponents.bundledFontCount === 2 &&
    ['Archivo', 'Fragment Mono'].every(family =>
      javascriptNoticeComponents.bundledFonts?.some(font => font.family === family && font.license === 'OFL-1.1'),
    ) &&
    javascriptNoticeHtml.includes('DepoAudio JavaScript and generated-CSS third-party notices') &&
    javascriptNoticeHtml.includes('<h2 id="bundled-fonts">Bundled fonts</h2>') &&
    !javascriptNoticeHtml.includes('All shipped components have reviewed legal material') &&
    javascriptNoticeGenerator.includes('javascript-notice-overrides.json') &&
    gitAttributes.includes('scripts/javascript-license-overrides/** text eol=lf') &&
    packageJson.scripts['notices:generate'] === 'node scripts/generate-javascript-notices.mjs' &&
    packageJson.scripts['notices:check'] === 'node scripts/generate-javascript-notices.mjs --check' &&
    packageJson.scripts['notices:self-test'] === 'node scripts/generate-javascript-notices.mjs --self-test' &&
    packageJson.scripts['release:check'].includes('npm run notices:self-test') &&
    packageJson.scripts['release:check'].includes('npm run notices:check') &&
    bundleResources.includes('resources/third-party/javascript') &&
    artifactInventory.includes("'javascript-notices-html'") &&
    artifactInventory.includes("'javascript-notices-components'") &&
    artifactInventory.includes("'byte-exact'") &&
    releaseWorkflow.indexOf('generate-javascript-notices.mjs --strict --check') <
      releaseWorkflow.indexOf('Write the pre-package binary and notice contract'),
  'deterministic JavaScript/CSS notices must be bundled, byte-bound, self-tested, and strict-gated before packaging',
)
const hasJavaScriptNoticeSourceClosure =
  thirdPartyInventory.includes('JavaScript and generated CSS notice status') &&
  thirdPartyInventory.includes('DepoAudio-owned compatibility module') &&
  thirdPartyInventory.includes('an SBOM does not replace copyright notices or license') &&
  thirdPartyInventory.includes('55 JavaScript packages') &&
  javascriptNoticeComponents.unresolvedComponentCount === 0 &&
  javascriptNoticeComponents.unresolvedComponents?.length === 0
expect(
  hasJavaScriptNoticeSourceClosure,
  'resolved JavaScript notice evidence must document emitted-byte removal and contain zero unresolved components',
)
const sourcePinLines = releaseWorkflow
  .split('\n')
  .filter(line => /^ {2}(FFMPEG|LAME|OPUS)_SOURCE_(URL|SIZE|SHA256): /.test(line))
expect(
  sourcePinLines.length === 9 &&
    sourcePinLines.every(line => windowsFfmpegWorkflow.split('\n').includes(line)) &&
    !/BtbN|FFMPEG_WIN_/.test(releaseWorkflow) &&
    releaseWorkflow.includes('uses: ./.github/workflows/ffmpeg-windows.yml') &&
    releaseWorkflow.includes('ffmpeg-windows-${{ github.sha }}') &&
    releaseWorkflow.includes('& ./scripts/check-ffmpeg-windows.ps1') &&
    windowsFfmpegWorkflow.includes('bash scripts/build-ffmpeg-windows.sh') &&
    windowsFfmpegWorkflow.includes('gcc-mingw-w64-x86-64-win32') &&
    windowsFfmpegBuild.includes('--disable-gpl') &&
    windowsFfmpegBuild.includes('--disable-nonfree') &&
    windowsFfmpegBuild.includes('--disable-autodetect') &&
    windowsFfmpegBuild.includes('--enable-parser=ftr') &&
    windowsFfmpegBuild.includes('#define CONFIG_GPL 0') &&
    windowsFfmpegBuild.includes('#define CONFIG_NONFREE 0') &&
    windowsFfmpegBuild.includes('imports a non-system DLL') &&
    windowsFfmpegBuild.includes('for decoder in ftr libopus aac flac pcm_s16le') &&
    windowsFfmpegBuild.includes('pcm_alaw pcm_mulaw pcm_u8 pcm_s24le pcm_s32le adpcm_ima_wav gsm_ms mp3float') &&
    windowsFfmpegBuild.includes('for encoder in libmp3lame libopus aac flac pcm_s16le') &&
    windowsFfmpegBuild.includes('ebur128 amerge') &&
    windowsFfmpegBuild.includes('GCC RUNTIME LIBRARY EXCEPTION') &&
    windowsFfmpegCheck.includes('reports a different configuration than the build recorded') &&
    releaseWorkflow.includes('build-ffmpeg-windows.sh \\') &&
    releaseWorkflow.includes('notices/windows/SOURCE.txt'),
  'Windows FFmpeg must be built from the same pinned LGPL sources as macOS, gated at build and run time, and carried in the corresponding-source archive',
)
expect(
  releaseWorkflow.includes(
    "FFMPEG_SOURCE_SHA256: 'de668509caf9e35e3cd162473441fdb29538c6d96ed080292b3cf9e6fc5d558f'",
  ) &&
    releaseWorkflow.includes(
      "LAME_SOURCE_SHA256: 'ddfe36cab873794038ae2c1210557ad34857a4b6bdc515785d1da9e175b1da1e'",
    ) &&
    releaseWorkflow.includes(
      "OPUS_SOURCE_SHA256: '6ffcb593207be92584df15b32466ed64bbec99109f007c82205f0194572411a1'",
    ) &&
    releaseWorkflow.includes('bash scripts/build-ffmpeg-macos.sh') &&
    !releaseWorkflow.includes('descriptinc/ffmpeg-ffprobe-static'),
  'release.yml must build both macOS FFmpeg slices from the reviewed LGPL source set',
)
expect(
  macFfmpegBuild.includes('--disable-autodetect') &&
    macFfmpegBuild.includes('--disable-gpl') &&
    macFfmpegBuild.includes('--disable-nonfree') &&
    macFfmpegBuild.includes('--enable-parser=ftr') &&
    macFfmpegBuild.includes("grep -q -- '--enable-gpl'") &&
    macFfmpegBuild.includes("grep -q -- '--enable-nonfree'") &&
    macFfmpegBuild.includes('for decoder in ftr libopus aac flac pcm_s16le') &&
    macFfmpegBuild.includes('for encoder in libmp3lame libopus aac flac pcm_s16le') &&
    macFfmpegBuild.includes('FFmpeg-COPYING.LGPLv2.1') &&
    macFfmpegBuild.includes('Opus-COPYING') &&
    macFfmpegBuild.includes('depoaudio-third-party-source') &&
    macFfmpegBuild.includes(': > "$source_bundle/changes.diff"') &&
    releaseWorkflow.includes('changes.diff') &&
    releaseWorkflow.includes('test ! -s "$source_dir/changes.diff"') &&
    releaseWorkflow.includes('DepoAudio_${version}_third-party-source.tar.gz') &&
    releaseWorkflow.includes('SHA256SUMS-third-party-source.txt'),
  'macOS FFmpeg build must reject prohibited configurations and verify/preserve the released runtime contract',
)
expect(
  releaseWorkflow.includes('resources/third-party/ffmpeg') &&
    releaseWorkflow.includes("'BUILD-CONFIGURATION.txt'") &&
    releaseWorkflow.includes("'SOURCE.txt'") &&
    artifactInventory.includes('Missing FFmpeg distribution material'),
  'release.yml and extracted-artifact checks must preserve Windows FFmpeg license, configuration, and source evidence',
)
expect(
  configuredReleaseUrl === canonicalReleaseUrl &&
    settingsPanel.includes('uses FFmpeg under LGPL v2.1 or later') &&
    settingsPanel.includes('DEPOAUDIO_RELEASES_URL') &&
    installerLicense.includes('FFmpeg project under the GNU Lesser General') &&
    installerReleaseUrl === canonicalReleaseUrl,
  'the app About surface and installer license must attribute FFmpeg and route users to matching release source',
)
expect(
  tauriLib.includes('if updater_config_is_valid(updater_config)'),
  'desktop startup must not register the updater without a valid plugin configuration',
)
// DA-06: Merge's commands are on the IPC surface exactly when its tab is in
// the sidebar. Registering them while the tab is hidden, or showing the tab
// without them, is a product change the contract has to see.
const invokeHandlerList = tauriLib.match(/generate_handler!\[([\s\S]*?)\]/)?.[1] ?? ''
expect(invokeHandlerList.includes('commands::health_check'), 'lib.rs invoke_handler list could not be read')
const appNav = appJsx.match(/const NAV = \[([\s\S]*?)\n\]/)?.[1] ?? ''
expect(appNav.includes("id: 'convert'"), 'App.jsx NAV list could not be read')
const mergeTabShown = appNav.includes("id: 'merge'")
for (const mergeCommand of ['detect_sync_cmd', 'merge_audio_cmd', 'merge_cancel_cmd']) {
  expect(
    invokeHandlerList.includes(`commands::${mergeCommand}`) === mergeTabShown,
    mergeTabShown
      ? `the Merge tab is shown, so ${mergeCommand} must be registered in lib.rs invoke_handler`
      : `the Merge tab is hidden, so ${mergeCommand} must not be registered over IPC`,
  )
}
expect(
  restoreModelsWorkflow.includes(
    'microsoft/DNS-Challenge/82f1b17e7776a43eee395d0f45bae8abb700ad00/DNSMOS/DNSMOS/sig_bak_ovr.onnx',
  ),
  'restore-models.yml must fetch DNSMOS from the reviewed immutable upstream commit',
)
expect(
  !restoreModelsWorkflow.includes('microsoft/DNS-Challenge/master/'),
  'restore-models.yml must not fetch DNSMOS from a moving branch',
)
expect(
  restoreModelsWorkflow.includes(
    '269fbebdb513aa23cddfbb593542ecc540284a91849ac50516870e1ac78f6edd  dnsmos_sig_bak_ovr.onnx',
  ),
  'restore-models.yml must retain the reviewed DNSMOS SHA-256 pin',
)
expect(
  restoreModelsWorkflow.includes('contents: read') && !restoreModelsWorkflow.includes('contents: write'),
  'restore-models.yml must not have release mutation permission',
)
expect(
  !restoreModelsWorkflow.includes('--clobber') &&
    !restoreModelsWorkflow.includes('gh release upload') &&
    !restoreModelsWorkflow.includes('gh release create'),
  'restore-models.yml must verify the published models-v1 contract without replacing it',
)
expect(
  restoreModelsWorkflow.includes("V102_RELEASE_COMMIT: '6113fac8d8bac8f240dd2b10de6e77cd79cc772c'") &&
    restoreModelsWorkflow.includes('${V102_RELEASE_COMMIT}:src-tauri/resources/models/$f.onnx') &&
    !restoreModelsWorkflow.includes('cp "src-tauri/resources/models/$f.onnx" expected/'),
  'historical models-v1 verification must reconstruct v1.0.2 bytes from its pinned commit, not the current tree',
)

const releaseGateEvidenceBindings = {
  'shipped-model-commercial-rights':
    packageJson.scripts['models:check'] === 'node scripts/verify-model-distribution.mjs' &&
    artifactInventory.includes('Forbidden learned-model material') &&
    releaseWorkflow.includes('npm run models:check'),
  'javascript-runtime-notices':
    hasJavaScriptNoticeSourceClosure &&
    artifactInventory.includes("'javascript-notices-html'") &&
    artifactInventory.includes("'javascript-notices-components'"),
  'macos-ffmpeg-rc2-evidence':
    releaseCandidate.includes(
      'Extract both downloadable macOS containers and verify the source-built FFmpeg sidecars',
    ) &&
    releaseWorkflow.includes('Smoke-test downloadable macOS containers') &&
    macPackagedSmoke.includes('smoke_app "$dmg_app" \'DMG\'') &&
    macPackagedSmoke.includes('smoke_app "$archive_app" \'Archive\''),
  'windows-ffmpeg-source-and-notices':
    thirdPartyInventory.includes('cross-compiled on Ubuntu 24.04 by `scripts/build-ffmpeg-windows.sh`') &&
    releaseWorkflow.includes('notices/windows/SOURCE.txt') &&
    releaseWorkflow.includes('resources/third-party/ffmpeg') &&
    windowsPackagedSmoke.includes("-Filter 'ffmpeg.exe'") &&
    windowsPackagedSmoke.includes("-Filter 'ffprobe.exe'"),
  'webview2-final-installer-evidence':
    webviewEvidence.includes('microsoftBinariesRedistributed = $false') &&
    releaseCandidate.includes('## WebView2: downloaded at install, not redistributed'),
  'synthetic-ftr-packaged-decode':
    ftrSmokeFixture.includes('FTR_AVI_TAG = 0x4180') &&
    releaseCandidate.includes('Generated synthetic FTR decode fixture') &&
    releaseWorkflow.includes('Smoke-test native FTR decoding and released encoders (macOS)') &&
    releaseWorkflow.includes('Smoke-test native FTR decoding and released encoders (Windows)') &&
    artifactInventory.includes("endsWith('.trm')") &&
    artifactInventory.includes('packaged-(?:dmg|archive|msi|nsis)'),
  'packaged-install-and-upgrade-validation':
    artifactInventory.includes('BINARY-CONTRACT.json') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-macos-dmg.json') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-windows-msi.json') &&
    releaseWorkflow.includes('RELEASE-INVENTORY-windows-nsis.json') &&
    releaseCandidate.toLowerCase().includes('upgrade an existing v1.0.2 installation'),
  'signing-notarization-and-updater-decision':
    releaseCandidate.includes('Verify Authenticode, Apple signing, notarization, Gatekeeper, SmartScreen') &&
    releaseWorkflow.includes('createUpdaterArtifacts: true') &&
    releaseWorkflow.includes('Build signed and notarized macOS packages') &&
    releaseWorkflow.includes('Remove Windows signing certificate before candidate execution') &&
    macPackagedSmoke.includes('EXPECT_PLATFORM_SIGNING'),
  'rust-advisory-exception-acceptance':
    ciWorkflow.includes('command: check advisories') &&
    advisoryPolicyFailures(denyPolicy, thirdPartyInventory, todayUtc).length === 0 &&
    releaseCandidate.includes('rerun `cargo deny check advisories` against the exact candidate source commit') &&
    gateBlockers
      .find(blocker => blocker?.id === 'rust-advisory-exception-acceptance')
      ?.evidenceNeeded?.some(item => item.includes('cargo deny check advisories')),
  'bundled-fonts-ofl-ledger':
    thirdPartyInventory.includes('## Bundled fonts') &&
    thirdPartyInventory.includes('SIL Open Font License 1.1') &&
    ['archivo-OFL.txt', 'fragment-mono-OFL.txt'].every(name =>
      existsSync(new URL(`../public/fonts/${name}`, import.meta.url)),
    ) &&
    releaseCandidate.includes('Archivo and Fragment Mono'),
  'codec-patent-review':
    thirdPartyInventory.includes('complete codec/patent review') &&
    thirdPartyInventory.includes('an open-source copyright license does not grant every patent'),
  'release-changelog-finalization':
    changelog.includes(`## [${version}]`) &&
    releaseCandidate.includes('replace the marker with the approved') &&
    releaseCandidate.includes('changelog heading whose date exactly matches the approved publication date'),
}
for (const [blockerId, isBoundToEvidence] of Object.entries(releaseGateEvidenceBindings)) {
  expect(gateBlockerById.has(blockerId), `the release gate must retain blocker ID ${blockerId}`)
  expect(isBoundToEvidence, `release blocker ${blockerId} is no longer tied to its repository evidence gate`)
}

const otherOpenGateBlockers = openGateBlockers.filter(blocker => blocker.id !== 'release-changelog-finalization')
const changelogIsDated = datedReleaseHeading.test(changelog)
const changelogGateIsOpen = gateBlockerById.get('release-changelog-finalization')?.status === 'open'
if (otherOpenGateBlockers.length > 0) {
  expect(
    !changelogIsDated,
    `the v${version} changelog must remain Unpublished while another publication blocker is open`,
  )
}
expect(
  changelogGateIsOpen === (!changelogIsDated || otherOpenGateBlockers.length > 0),
  'the changelog blocker may close only after the release heading is dated and every other blocker is closed',
)

// Both release smoke tests run the app's own trim and stereo limiter strings
// on the bundled FFmpeg, so an FFmpeg without `detection`/`window` or the
// limiter's `latency` option cannot ship and cut or shift audio.
const stereoLimiter = conversionSource.match(/const STEREO_PEAK_LIMITER: &str = "([^"]+)";/)?.[1]
const trimFilter = ffmpegSource.match(/"(silenceremove=[^"]+)"/)?.[1]?.replace('{}dB', '-50dB')
expect(
  stereoLimiter?.includes('latency=1') && trimFilter?.includes('detection=peak:window=0'),
  'conversion.rs STEREO_PEAK_LIMITER must use latency=1 and ffmpeg.rs trim must use detection=peak:window=0',
)
expect(
  stereoLimiter &&
    trimFilter &&
    releaseWorkflow.split(`-af '${trimFilter},${stereoLimiter}'`).length === 3,
  'release.yml must smoke-test the exact trim and stereo limiter filters on the macOS and Windows FFmpeg',
)
// Trim silence measures what it removes with a sample count, the detection
// and a second count, then removes that many samples by count; both smoke
// tests run the measuring filter and the removal filters as the app builds
// them (ffmpeg.rs leading_trim_measure_filter and leading_trim_filters).
const sampleCountStats = ffmpegSource.match(/const SAMPLE_COUNT_STATS: &str = "([^"]+)";/)?.[1]
const trimMeasureFilter =
  sampleCountStats && trimFilter && `astats@total=${sampleCountStats},${trimFilter},astats@kept=${sampleCountStats}`
const trimApplyFilters = [...(ffmpegSource.match(/fn leading_trim_filters[\s\S]*?\n}/)?.[0] ?? '').matchAll(/"([^"]+)"/g)]
  .map(match => match[1])
  .join(',')
  .replace('{samples}', '1')
expect(
  trimMeasureFilter && releaseWorkflow.split(`-af '${trimMeasureFilter}'`).length === 3,
  'release.yml must smoke-test the exact trim measuring filter (ffmpeg.rs leading_trim_measure_filter) on the macOS and Windows FFmpeg',
)
expect(
  trimApplyFilters === 'asetpts=N/SR/TB,atrim=start_sample=1,asetpts=PTS-STARTPTS' &&
    releaseWorkflow.split(`-af '${trimApplyFilters}'`).length === 3,
  'release.yml must smoke-test the exact trim removal filters (ffmpeg.rs leading_trim_filters) on the macOS and Windows FFmpeg',
)

// Fade's fade-out is placed from a decoded-length pass; both smoke tests run
// its exact filter so an FFmpeg without astats cannot ship.
const decodedLengthFilter = ffmpegSource.match(/const DECODED_LENGTH_FILTER: &str =\s*"([^"]+)";/)?.[1]
expect(
  decodedLengthFilter && releaseWorkflow.split(`-af '${decodedLengthFilter}'`).length === 3,
  'release.yml must smoke-test the exact decoded-length filter (ffmpeg.rs DECODED_LENGTH_FILTER) on the macOS and Windows FFmpeg',
)

// Self-hosted runners have no Node on PATH, so every job that runs `node`
// must install it with actions/setup-node in that same job.
const workflowJobs = source => {
  const body = source.split(/^jobs:\s*$/m)[1] ?? ''
  return body
    .split(/^(?= {2}[A-Za-z0-9_-]+:\s*$)/m)
    .filter(chunk => /^ {2}[A-Za-z0-9_-]+:\s*$/m.test(chunk.split('\n')[0]))
    .map(chunk => ({ name: chunk.split('\n')[0].trim().replace(/:$/, ''), text: chunk }))
}
for (const [file, source] of [
  ['release.yml', releaseWorkflow],
  ['ci.yml', ciWorkflow],
  ['promote-draft.yml', promoteDraftWorkflow],
  ['publish-release.yml', publishReleaseWorkflow],
]) {
  for (const job of workflowJobs(source)) {
    const runsNode = /(^|[\s&(])node\s+(scripts\/|-p\b|--|@)/m.test(job.text)
    expect(
      !runsNode || job.text.includes('actions/setup-node@'),
      `${file} job "${job.name}" runs node but never sets it up with actions/setup-node (self-hosted runners have no Node on PATH)`,
    )
  }
}

if (failures.length > 0) {
  console.error('Release contract check failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}

console.log(
  `Release contract OK for v${version} (${releaseGate.status}; ${openGateBlockers.length} open publication blockers)`,
)
