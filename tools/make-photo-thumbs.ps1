# Makes the small wall thumbnails for the Photos tab.
# Run after adding photos to pictures/infinity-scroll:
#   powershell -ExecutionPolicy Bypass -File tools\make-photo-thumbs.ps1
# Originals are never changed. A photo without a thumbnail still shows, just slower.
# It does not remove metadata: a phone photo can hold GPS, date and phone model, so strip that before adding it.
# Reads JPG, PNG and GIF. WebP and AVIF are skipped (Windows PowerShell cannot open them).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$source = Join-Path $PSScriptRoot '..\pictures\infinity-scroll'
$thumbs = Join-Path $source 'thumbs'
$maxHeight = 640   # twice the 320px row height, for sharp screens

New-Item -ItemType Directory -Force $thumbs | Out-Null
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$options = New-Object System.Drawing.Imaging.EncoderParameters 1
$options.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]82)
$turns = @{ 3 = 'Rotate180FlipNone'; 6 = 'Rotate90FlipNone'; 8 = 'Rotate270FlipNone' }

Get-ChildItem $source -File | Where-Object { $_.Extension -match '^\.(jpe?g|png|gif)$' } | ForEach-Object {
  $out = Join-Path $thumbs ($_.Name + '.jpg')
  if ((Test-Path -LiteralPath $out) -and (Get-Item -LiteralPath $out).LastWriteTime -ge $_.LastWriteTime) { return }

  $image = [System.Drawing.Image]::FromFile($_.FullName)
  $canvas = $null; $draw = $null; $edges = $null
  try {
    # Phones store portrait photos sideways plus a rotation tag
    if ($image.PropertyIdList -contains 0x112) {
      $turn = $turns[[int]$image.GetPropertyItem(0x112).Value[0]]
      if ($turn) { $image.RotateFlip($turn) }
    }
    # Whole photo, same shape, only smaller
    $scale = [Math]::Min(1.0, $maxHeight / $image.Height)
    $w = [int][Math]::Round($image.Width * $scale)
    $h = [int][Math]::Round($image.Height * $scale)
    $canvas = New-Object System.Drawing.Bitmap $w, $h
    $draw = [System.Drawing.Graphics]::FromImage($canvas)
    $draw.InterpolationMode = 'HighQualityBicubic'
    $draw.PixelOffsetMode = 'HighQuality'
    $edges = New-Object System.Drawing.Imaging.ImageAttributes
    $edges.SetWrapMode('TileFlipXY')   # keeps the border from darkening
    $box = New-Object System.Drawing.Rectangle 0, 0, $w, $h
    $draw.DrawImage($image, $box, 0, 0, $image.Width, $image.Height, 'Pixel', $edges)
    $canvas.Save($out, $jpeg, $options)
    Write-Output "made $($_.Name).jpg"
  } finally {
    foreach ($item in $edges, $draw, $canvas, $image) { if ($item) { $item.Dispose() } }
  }
}
