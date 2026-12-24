Set-Location $PSScriptRoot
$env:PYTHONPATH = "$PSScriptRoot\.deps;$env:PYTHONPATH"
if (!(Test-Path dist/index.html)) {
    npm.cmd ci
    if ($LASTEXITCODE) { exit 1 }
    npm.cmd run build
    if ($LASTEXITCODE) { exit 1 }
}
$python = if (Test-Path .venv\Scripts\python.exe) { ".\.venv\Scripts\python.exe" } else { "python" }
& $python -m uvicorn server:api --host 127.0.0.1 --port 8765
