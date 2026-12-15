param(
  [string]$PostgresBin = 'C:/Program Files/PostgreSQL/18/bin'
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$validationRoot = Join-Path $projectRoot ('tmp/db-validation/run-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $validationRoot -Force | Out-Null
$dataPath = Join-Path $validationRoot 'pgdata'
$initdb = Join-Path $PostgresBin 'initdb.exe'
$postgres = Join-Path $PostgresBin 'postgres.exe'
& $initdb -D $dataPath -U design_validator -A trust --no-locale --encoding=UTF8
if ($LASTEXITCODE -ne 0) { throw 'Could not initialize isolated test cluster.' }

# Stand-alone backend: no listening socket, no existing service/database touched.
# -j uses blank lines as delimiters; remove blank lines inside PL/pgSQL bodies.
function Invoke-DesignSql([string]$Sql, [string]$LogName) {
  $inputSql = $Sql -replace '(?m)^\s*\r?\n',''
  $priorPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $result = $inputSql | & $postgres --single -j -D $dataPath postgres 2>&1
  $code = $LASTEXITCODE
  $ErrorActionPreference = $priorPreference
  $result | Set-Content (Join-Path $validationRoot $LogName)
  $combined = $result | Out-String
  if ($code -ne 0 -or $combined -match '\b(ERROR|FATAL|PANIC):') {
    throw "SQL validation failed. See $validationRoot/$LogName`n$combined"
  }
  return $combined
}
$migrationSql = @('001_initial_schema.sql','002_financial_guards.sql','003_reference_data.sql') |
  ForEach-Object { Get-Content (Join-Path $PSScriptRoot $_) -Raw }
$migrationResult = Invoke-DesignSql ($migrationSql -join "`n") 'migrations.log'
$testResult = Invoke-DesignSql (Get-Content (Join-Path $PSScriptRoot 'tests/invariants.sql') -Raw) 'invariants.log'
if ($testResult -notmatch 'passed_scenarios = "(\d+)"') { throw 'No regression result count found.' }
$scenarioCount = $Matches[1]
$catalogSql = "SELECT count(*) AS table_count FROM information_schema.tables WHERE table_schema='sales' AND table_type='BASE TABLE'; SELECT count(*) AS remaining_documents FROM sales.documents;"
$catalogResult = Invoke-DesignSql $catalogSql 'catalog.log'
if ($catalogResult -notmatch 'remaining_documents = "0"') { throw 'Test fixtures were not rolled back.' }
Write-Output "$scenarioCount regression scenarios passed; fixtures rolled back. Logs: $validationRoot"
Write-Output 'No database server was started. Temporary cluster retained for inspection.'
