# Install the command-line tools the Windows jobs use when the runner lacks
# them. A Running Man VM is new for each job and its image has Git, Node.js
# and the C++ build tools, but not PowerShell 7, jq or 7-Zip.
#
# Runs in Windows PowerShell 5.1, because `shell: pwsh` steps cannot start
# until this has finished. Each download is checked against a pinned SHA-256.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Get-Pinned([string]$Url, [string]$Sha256, [string]$OutFile) {
  Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $OutFile
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $OutFile).Hash
  if ($actual -ne $Sha256) { throw "$Url does not match its reviewed SHA-256 (got $actual)" }
}

function Install-Msi([string]$Path) {
  $process = Start-Process -Wait -PassThru -FilePath msiexec.exe -ArgumentList '/i', "`"$Path`"", '/qn', '/norestart'
  # 3010: installed, and wants a restart.
  if ($process.ExitCode -notin 0, 3010) { throw "msiexec exited with $($process.ExitCode) for $Path" }
}

function Add-ToPath([string]$Directory, [string]$Program) {
  if (-not (Test-Path -LiteralPath (Join-Path $Directory $Program) -PathType Leaf)) {
    throw "$Program was not installed in $Directory"
  }
  Add-Content -LiteralPath $env:GITHUB_PATH -Value $Directory -Encoding UTF8
}

$tools = Join-Path $env:RUNNER_TEMP 'depoaudio-runner-tools'
New-Item -ItemType Directory -Force -Path $tools | Out-Null

if (-not (Get-Command pwsh.exe -ErrorAction SilentlyContinue)) {
  $msi = Join-Path $tools 'powershell.msi'
  Get-Pinned 'https://github.com/PowerShell/PowerShell/releases/download/v7.6.11/PowerShell-7.6.11-win-x64.msi' `
    '630c66f5d33cc658b30a3d1df597da9a02324a8704f4a912d20a99a09ab9db87' $msi
  Install-Msi $msi
  Add-ToPath (Join-Path $env:ProgramFiles 'PowerShell\7') 'pwsh.exe'
}

if (-not (Get-Command jq.exe -ErrorAction SilentlyContinue)) {
  Get-Pinned 'https://github.com/jqlang/jq/releases/download/jq-1.8.2/jq-windows-amd64.exe' `
    'a6fc67fedaf9128a3309a1e2ebb8b986aeccf70122ee46d2cb4849e423f0c627' (Join-Path $tools 'jq.exe')
  Add-ToPath $tools 'jq.exe'
}

if (-not (Get-Command 7z.exe -ErrorAction SilentlyContinue)) {
  $msi = Join-Path $tools '7zip.msi'
  Get-Pinned 'https://github.com/ip7z/7zip/releases/download/26.06/7z2606-x64.msi' `
    '6dc822569e777d9a3ecd5ffcbc22b55600af87e6c5d9810a64e8566cf5a4af9f' $msi
  Install-Msi $msi
  Add-ToPath (Join-Path $env:ProgramFiles '7-Zip') '7z.exe'
}
