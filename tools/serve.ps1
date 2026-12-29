# Serves this website on this computer only, using what Windows already has.
param([int]$Port = 8080, [switch]$NoBrowser)

$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.json' = 'application/json'; '.woff2' = 'font/woff2'; '.jpg' = 'image/jpeg'
  '.mp4' = 'video/mp4'; '.mp3' = 'audio/mpeg'; '.txt' = 'text/plain; charset=utf-8'
}

# Take the first free port.
$listener = $null
foreach ($try in $Port..($Port + 20)) {
  $candidate = New-Object System.Net.HttpListener
  $candidate.Prefixes.Add("http://localhost:$try/")
  try { $candidate.Start(); $listener = $candidate; $Port = $try; break } catch { $candidate.Close() }
}
if (-not $listener) { Write-Host 'No free port was found. Close other local servers and try again.'; exit 1 }

$address = "http://localhost:$Port/"
Write-Host ''
Write-Host "  Your website is running at $address"
Write-Host '  Keep this window open while you look at it. Close it to stop.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $address }

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $response = $context.Response
  try {
    $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if ($path -eq '' -or $path.EndsWith('/')) { $path += 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $path))
    $inside = $file.StartsWith($root.TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar)
    if (-not $inside -or -not [IO.File]::Exists($file)) { $response.StatusCode = 404; continue }

    $bytes = [IO.File]::ReadAllBytes($file)
    $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
    if (-not $type) { $type = 'application/octet-stream' }
    $response.ContentType = $type
    $response.Headers.Add('Cache-Control', 'no-cache')
    $response.Headers.Add('Accept-Ranges', 'bytes')
    $from = 0
    $to = $bytes.Length - 1
    # Browsers ask for video and sound in pieces.
    if ($context.Request.Headers['Range'] -match '^bytes=(\d+)-(\d*)$') {
      $from = [int]$Matches[1]
      if ($Matches[2]) { $to = [Math]::Min([int]$Matches[2], $to) }
      if ($from -gt $to) { $response.StatusCode = 416; continue }
      $response.StatusCode = 206
      $response.Headers.Add('Content-Range', "bytes $from-$to/$($bytes.Length)")
    }
    $response.ContentLength64 = $to - $from + 1
    if ($context.Request.HttpMethod -ne 'HEAD') { $response.OutputStream.Write($bytes, $from, $to - $from + 1) }
  } catch {
    # The browser went away in the middle of a file. The next request is fine.
  } finally {
    try { $response.Close() } catch { }
  }
}
