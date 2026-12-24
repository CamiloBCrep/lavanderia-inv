param(
  [switch]$NoStopProcs,
  [switch]$SmokeTest,
  [switch]$SkipVerify
)

$root = $PSScriptRoot
$target = Join-Path $root 'target'
$jar = Join-Path $target 'lavanderia-inv.jar'
$tarOut = Join-Path $root 'lavanderia-inv.tar.gz'

function Fail([string]$msg) {
  Write-Host "ERROR: $msg" -ForegroundColor Red
  exit 1
}

foreach ($p in @((Join-Path $root 'mvnw.cmd'), (Join-Path $root 'pom.xml'), (Join-Path $root 'frontend'))) {
  if (-not (Test-Path -LiteralPath $p)) { Fail "No se encontro $p" }
}

$frontNm = Join-Path $root 'frontend\node_modules'
$procs = Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq 'esbuild.exe' -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($frontNm, [StringComparison]::OrdinalIgnoreCase)) -or
  ($_.Name -eq 'node.exe' -and $_.CommandLine -and $_.CommandLine.IndexOf($root, [StringComparison]::OrdinalIgnoreCase) -ge 0) -or
  ($_.Name -eq 'java.exe' -and $_.CommandLine -and ($_.CommandLine -match 'spring-boot:run' -or $_.CommandLine -match 'lavanderia-inv\.jar'))
}

if ($procs) {
  $list = ($procs | ForEach-Object { "$($_.Name)($($_.ProcessId))" }) -join ', '
  if ($NoStopProcs) { Fail "Procesos que bloquean: $list. Cierralos o ejecuta sin -NoStopProcs." }
  Write-Host "Deteniendo procesos: $list"
  $procs | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}

Write-Host "Ejecutando mvnw clean package..."
Push-Location $root
try {
  & (Join-Path $root 'mvnw.cmd') clean package
  $code = $LASTEXITCODE
} finally {
  Pop-Location
}
if ($code -ne 0) { Fail "Fallo el build de Maven (exit $code)" }
if (-not (Test-Path -LiteralPath $jar)) { Fail "No se genero $jar" }

if (Test-Path -LiteralPath $tarOut) { Remove-Item -LiteralPath $tarOut -Force }
& tar -czf $tarOut -C $target 'lavanderia-inv.jar'
if ($LASTEXITCODE -ne 0) { Fail "Fallo tar (exit $LASTEXITCODE)" }

if (-not $SkipVerify) {
  $entries = @(& tar -tzf $tarOut)
  if ($LASTEXITCODE -ne 0) { Fail "No se pudo leer el tar" }
  if ($entries.Count -ne 1 -or $entries[0].Trim() -ne 'lavanderia-inv.jar') {
    Fail "Contenido inesperado del tar: $($entries -join ', ')"
  }
}

if ($SmokeTest) {
  $smokeError = $null
  $port = if ($env:PORT) { $env:PORT } else { '8080' }
  $base = "http://localhost:$port"
  $id = [guid]::NewGuid().ToString('N')
  $outLog = Join-Path $env:TEMP "lavanderia-smoke-$id.out.log"
  $errLog = Join-Path $env:TEMP "lavanderia-smoke-$id.err.log"
  $proc = $null
  try {
    $proc = Start-Process -FilePath 'java' -ArgumentList '-jar', $jar -WorkingDirectory $root -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru -ErrorAction Stop
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Seconds 1
      if ($proc.HasExited) { break }
      try {
        $r = Invoke-WebRequest -Uri "$base/" -UseBasicParsing -TimeoutSec 2
        if ($r.StatusCode -eq 200) { $ready = $true; break }
      } catch { }
    }
    if (-not $ready) {
      $smokeError = "El jar no respondio en $base"
    } else {
      $smokeFail = $false
      foreach ($u in @('/api/planillas/filtros', '/', '/detalle')) {
        try {
          $r = Invoke-WebRequest -Uri "$base$u" -UseBasicParsing -TimeoutSec 15
          if ($r.StatusCode -eq 200) { Write-Host "SMOKE OK   $u -> 200" }
          else { Write-Host "SMOKE FAIL $u -> $($r.StatusCode)"; $smokeFail = $true }
        } catch {
          Write-Host "SMOKE FAIL $u -> $($_.Exception.Message)"; $smokeFail = $true
        }
      }
      if ($smokeFail) { $smokeError = 'Smoke test fallo' }
    }
  } catch {
    $smokeError = "Smoke test error: $($_.Exception.Message)"
  } finally {
    $killIds = @()
    if ($proc) { $killIds += [int]$proc.Id }
    Get-CimInstance Win32_Process -Filter "Name='java.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($jar) } | ForEach-Object { $killIds += [int]$_.ProcessId }
    $killIds = $killIds | Sort-Object -Unique
    foreach ($killId in $killIds) { Stop-Process -Id $killId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 500
    Remove-Item -LiteralPath $outLog, $errLog -Force -ErrorAction SilentlyContinue
  }
  if ($smokeError) { Fail $smokeError }
}

$jarSize = (Get-Item -LiteralPath $jar).Length
$tarSize = (Get-Item -LiteralPath $tarOut).Length
$jarHash = (Get-FileHash -LiteralPath $jar -Algorithm SHA256).Hash
$tarHash = (Get-FileHash -LiteralPath $tarOut -Algorithm SHA256).Hash

Write-Host ''
Write-Host "Paquete listo: $tarOut"
Write-Host "Jar: $jarSize bytes  SHA256 $jarHash"
Write-Host "Tar: $tarSize bytes  SHA256 $tarHash"
exit 0
