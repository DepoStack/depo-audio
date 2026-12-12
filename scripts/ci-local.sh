#!/usr/bin/env bash
# The one local CI command (platform plan section 10.2): `npm run ci:local`.
# Runs the same checks as .github/workflows/ci.yml, in order, and stops on the
# first failure. DepoAudio is public, so the hosted workflow stays on
# GitHub-hosted runners; this script is the same gate for a laptop or an
# offline run.
#   1. npm ci, npm audit --audit-level=high
#   2. zero learned-model check, JavaScript notices, release contract
#   3. lint, formatting, design tokens in sync
#   4. unit and characterization tests, build, bundle size budget
#   5. cargo-deny advisories, then bans/licenses/sources (cargo-deny required)
#   6. the committed Rust licence report is current, as the rust-license-report
#      job checks it: cargo-about at CI's pinned version (one already on PATH,
#      or CI's hash-checked release binary on Linux x86_64; anywhere else a
#      missing cargo-about fails the run before any step)
#   7. cargo clippy -D warnings, cargo fmt --check, cargo test (Tauri system
#      libraries and an ffmpeg/ffprobe on PATH required)
#   8. gitleaks over the full local history, as the hosted secret-scan job
#      does (CI builds v8.30.1). A missing gitleaks fails the run before any
#      step; set CI_LOCAL_SKIP_GITLEAKS=1 to skip the scan where it can't be
#      installed
#   9. evidence file .ci-evidence/<time>-<commit>.json (git-ignored), and the
#      CI-only checks this run cannot cover: the macOS and Windows compiles
#      and CodeQL
# Needs no secret. Network: the npm registry, crates.io, the RustSec advisory
# database, and GitHub releases when cargo-about is fetched. The release
# workflows are not run here.
set -euo pipefail
cd "$(dirname "$0")/.."
START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
STEPS=""
STAGED_SIDECARS=()
WORK_DIR=$(mktemp -d)
# Checks only the hosted workflows run (ci.yml rust-macos and rust-windows,
# codeql.yml), listed at the end of every run and in the evidence file.
CI_ONLY=('Rust (macOS compile)' 'Rust (Windows compile)' 'CodeQL')

# Same pinned cargo-about as ci.yml (rust-license-report) and release.yml
# (dependency-evidence); release-contract-check.mjs keeps them equal.
CARGO_ABOUT_VERSION='cargo-about 0.9.2'
CARGO_ABOUT_URL='https://github.com/EmbarkStudios/cargo-about/releases/download/0.9.2/cargo-about-0.9.2-x86_64-unknown-linux-musl.tar.gz'
CARGO_ABOUT_SIZE='6732751'
CARGO_ABOUT_SHA256='9099a59e820c38a68b9d65f300662a567d56562f9a10f6aa4c7e86c17c2566af'

cleanup() {
  for file in "${STAGED_SIDECARS[@]+"${STAGED_SIDECARS[@]}"}"; do rm -f "$file"; done
  rmdir src-tauri/binaries 2>/dev/null || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

finish() {
  mkdir -p .ci-evidence
  local commit branch file ci_only_json ci_only_text
  commit=$(git rev-parse HEAD 2>/dev/null || echo unknown)
  branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)
  ci_only_json=$(printf '"%s",' "${CI_ONLY[@]}")
  ci_only_text=$(printf '%s, ' "${CI_ONLY[@]}")
  file=".ci-evidence/$(date -u +%Y%m%dT%H%M%SZ)-${commit:0:12}.json"
  printf '{"repository":"depo-audio","commit":"%s","branch":"%s","result":"%s","os":"%s","node":"%s","npm":"%s","rustc":"%s","startedAt":"%s","endedAt":"%s","steps":[%s],"ciOnly":[%s]}\n' \
    "$commit" "$branch" "$1" "$(uname -sm)" "$(node -v)" "$(npm -v)" \
    "$(rustc --version 2>/dev/null || echo none)" "$START" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$STEPS" \
    "${ci_only_json%,}" >"$file"
  printf '\nNot run here (CI only): %s\n' "${ci_only_text%, }"
  echo "Evidence: $file"
}

step() { # name command...
  local name="$1" t0
  shift
  printf '\n== %s\n' "$name"
  t0=$(date +%s)
  if "$@"; then
    STEPS="${STEPS:+$STEPS,}{\"name\":\"$name\",\"status\":\"passed\",\"seconds\":$(($(date +%s) - t0))}"
  else
    STEPS="${STEPS:+$STEPS,}{\"name\":\"$name\",\"status\":\"failed\",\"seconds\":$(($(date +%s) - t0))}"
    finish failed
    exit 1
  fi
}

skip() {
  printf '\n== %s: skipped (%s)\n' "$1" "$2"
  STEPS="${STEPS:+$STEPS,}{\"name\":\"$1\",\"status\":\"skipped\",\"reason\":\"$2\"}"
}

missing() { # name message
  echo "ERROR: $2"
  STEPS="${STEPS:+$STEPS,}{\"name\":\"$1\",\"status\":\"failed\",\"reason\":\"not installed\"}"
  finish failed
  exit 1
}

require() { # tool hint
  command -v "$1" >/dev/null || missing "$1" "$1 is required ($2)"
}

# CI's pinned cargo-about release binary runs only on Linux x86_64; anywhere
# else the pinned version has to be installed already.
cargo_about_can_run() {
  [ "$(uname -sm)" = 'Linux x86_64' ] || [ "$(cargo about --version 2>/dev/null)" = "$CARGO_ABOUT_VERSION" ]
}
CARGO_ABOUT_HINT="$CARGO_ABOUT_VERSION is required on PATH (cargo install --locked cargo-about --version ${CARGO_ABOUT_VERSION#cargo-about }); CI's pinned release binary runs only on Linux x86_64"

# Use a cargo-about already on PATH at the pinned version. Otherwise fetch CI's
# pinned release binary (Linux x86_64 only) and check its size and SHA-256
# before running it, as ci.yml does.
ensure_cargo_about() {
  local archive="$WORK_DIR/cargo-about.tar.gz" extract="$WORK_DIR/cargo-about" bin
  if [ "$(cargo about --version 2>/dev/null)" = "$CARGO_ABOUT_VERSION" ]; then
    echo "Using the $CARGO_ABOUT_VERSION already installed"
    return 0
  fi
  if ! cargo_about_can_run; then
    echo "ERROR: $CARGO_ABOUT_HINT"
    return 1
  fi
  echo "Fetching $CARGO_ABOUT_VERSION from $CARGO_ABOUT_URL"
  mkdir -p "$extract" "$WORK_DIR/bin" || return 1
  curl --proto '=https' --tlsv1.2 -fL --retry 5 --retry-all-errors --retry-delay 2 \
    "$CARGO_ABOUT_URL" -o "$archive" || return 1
  [ "$(wc -c <"$archive" | tr -d ' ')" = "$CARGO_ABOUT_SIZE" ] || {
    echo "ERROR: the fetched cargo-about archive is not $CARGO_ABOUT_SIZE bytes"
    return 1
  }
  echo "$CARGO_ABOUT_SHA256  $archive" | sha256sum -c - || return 1
  tar -xzf "$archive" -C "$extract" || return 1
  bin=$(find "$extract" -type f -name cargo-about -print -quit)
  [ -n "$bin" ] || return 1
  install -m 0755 "$bin" "$WORK_DIR/bin/cargo-about" || return 1
  PATH="$WORK_DIR/bin:$PATH"
  cargo_about_is_pinned
}

cargo_about_is_pinned() {
  [ "$(cargo about --version 2>/dev/null)" = "$CARGO_ABOUT_VERSION" ] || {
    echo "ERROR: cargo runs $(cargo about --version 2>&1 | head -n 1), not $CARGO_ABOUT_VERSION; remove or replace the other cargo-about"
    return 1
  }
}

# ci.yml rust-license-report: a Cargo.lock change without a regenerated report
# fails here, not first in CI or in the release build.
rust_license_report_current() {
  local generated="$WORK_DIR/THIRD-PARTY-LICENSES.generated.html"
  cargo fetch --locked --manifest-path src-tauri/Cargo.toml || return 1
  cargo_about_is_pinned || return 1
  CARGO_NET_OFFLINE=true cargo about generate \
    --config about.toml \
    --manifest-path src-tauri/Cargo.toml \
    --locked --offline --fail \
    --output-file "$generated" \
    scripts/third-party-licenses.hbs || return 1
  node scripts/normalize-cargo-about-report.mjs --input "$generated" --output "$generated" || return 1
  cmp "$generated" src-tauri/resources/third-party/rust/THIRD-PARTY-LICENSES.html || {
    echo "ERROR: src-tauri/resources/third-party/rust/THIRD-PARTY-LICENSES.html is stale. Regenerate it with $CARGO_ABOUT_VERSION (see release.yml dependency-evidence)."
    return 1
  }
}

tokens_in_sync() {
  npm run tokens && git diff --exit-code src/styles/tokens.css
}

# tauri-build checks that the configured externalBin sidecars exist for the
# host target. Stage the system FFmpeg under the target-triple names when they
# are missing, as ci.yml does, and remove only the files staged here.
stage_sidecars() {
  local triple tool target
  triple=$(rustc -vV | sed -n 's/^host: //p')
  mkdir -p src-tauri/binaries
  for tool in ffmpeg ffprobe; do
    target="src-tauri/binaries/$tool-$triple"
    if [ ! -e "$target" ]; then
      cp "$(command -v "$tool")" "$target"
      STAGED_SIDECARS+=("$target")
    fi
  done
}

# Fail now rather than after the long steps. Passing means the secret scan
# ran, unless CI_LOCAL_SKIP_GITLEAKS=1 (exactly 1) says to skip it, for example
# on a machine where gitleaks can't be installed.
if [ "${CI_LOCAL_SKIP_GITLEAKS:-}" != 1 ]; then
  require gitleaks 'CI builds v8.30.1; or set CI_LOCAL_SKIP_GITLEAKS=1 to skip the secret scan'
fi
cargo_about_can_run || missing cargo-about "$CARGO_ABOUT_HINT"

step install npm ci
step npm-audit npm audit --audit-level=high
step models-check npm run models:check
step notices npm run notices:self-test
step notices-check npm run notices:check
step release-contract npm run release:check
step lint npm run lint
step format npm run format:check
step tokens tokens_in_sync
step test npm test
step build npm run build
step size npm run size:check

require cargo-deny 'cargo install --locked cargo-deny, or the 0.20.2 release binary CI uses'
step cargo-deny-advisories cargo deny --manifest-path src-tauri/Cargo.toml --locked --all-features check advisories
step cargo-deny-policy cargo deny --manifest-path src-tauri/Cargo.toml --locked --all-features check bans licenses sources
step cargo-about ensure_cargo_about
step rust-license-report rust_license_report_current

require ffmpeg 'tauri-build needs host sidecars; release builds use the pinned sidecars instead'
require ffprobe 'tauri-build needs host sidecars'
stage_sidecars
step clippy cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
step rustfmt cargo fmt --manifest-path src-tauri/Cargo.toml --all -- --check
step cargo-test cargo test --locked --manifest-path src-tauri/Cargo.toml

if [ "${CI_LOCAL_SKIP_GITLEAKS:-}" = 1 ]; then
  skip gitleaks 'CI_LOCAL_SKIP_GITLEAKS=1'
else
  step gitleaks gitleaks git --no-banner --redact --exit-code 1 --log-opts=--all .
fi

finish passed
echo 'ci:local passed'
