param(
  [string]$EnvFile = ".env.local"
)

& "$PSScriptRoot\prisma-local.ps1" migrate deploy -EnvFile $EnvFile
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
