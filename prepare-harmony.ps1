$ErrorActionPreference = 'Stop'
$raw = Join-Path $PSScriptRoot 'harmony/entry/src/main/resources/rawfile'
$media = Join-Path $PSScriptRoot 'harmony/entry/src/main/resources/base/media'
New-Item -ItemType Directory -Path $raw, $media -Force | Out-Null
foreach ($file in @('index.html', 'styles.css', 'reference.css', 'engine.js', 'app.js')) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot "web/$file") -Destination $raw
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'web/media') -Destination $raw -Recurse -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'harmony/AppScope/resources/base/media/clock_icon.png') -Destination $media
