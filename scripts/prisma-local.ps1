param(
  [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
  [string[]]$PrismaArgs,
  [string]$EnvFile = ".env.local"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $EnvFile)) {
  throw "Environment file not found: $EnvFile"
}

Get-Content -LiteralPath $EnvFile | ForEach-Object {
  $line = $_.Trim()
  if (-not $line -or $line.StartsWith("#")) {
    return
  }

  $match = [regex]::Match($line, "^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$")
  if (-not $match.Success) {
    return
  }

  $name = $match.Groups[1].Value
  $value = $match.Groups[2].Value.Trim()

  if (
    ($value.StartsWith('"') -and $value.EndsWith('"')) -or
    ($value.StartsWith("'") -and $value.EndsWith("'"))
  ) {
    $value = $value.Substring(1, $value.Length - 2)
  }

  [Environment]::SetEnvironmentVariable($name, $value, "Process")
}

if (-not $env:DATABASE_URL) {
  if ($env:POSTGRES_PRISMA_URL) {
    $env:DATABASE_URL = $env:POSTGRES_PRISMA_URL
  } elseif ($env:POSTGRES_URL) {
    $env:DATABASE_URL = $env:POSTGRES_URL
  } elseif ($env:POSTGRES_URL_NON_POOLING) {
    $env:DATABASE_URL = $env:POSTGRES_URL_NON_POOLING
  }
}

if (-not $env:DIRECT_URL) {
  if ($env:DATABASE_URL -notmatch "pooler") {
    $env:DIRECT_URL = $env:DATABASE_URL
  } elseif ($env:POSTGRES_URL_NON_POOLING) {
    $env:DIRECT_URL = $env:POSTGRES_URL_NON_POOLING
  } elseif ($env:DATABASE_URL_UNPOOLED) {
    $env:DIRECT_URL = $env:DATABASE_URL_UNPOOLED
  } elseif ($env:POSTGRES_URL_NO_SSL) {
    $env:DIRECT_URL = $env:POSTGRES_URL_NO_SSL
  }
}

if (-not $env:DATABASE_URL) {
  throw "DATABASE_URL is not set in $EnvFile and no Postgres fallback variable was found."
}

if (-not $env:DIRECT_URL) {
  throw "DIRECT_URL is not set. For Neon, set DIRECT_URL to the unpooled/direct connection string."
}

if (-not $PrismaArgs -or $PrismaArgs.Count -eq 0) {
  throw "Pass Prisma arguments after the script name, for example: migrate status"
}

npx.cmd prisma @PrismaArgs
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
