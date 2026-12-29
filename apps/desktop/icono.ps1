# Crea un .ico con varios tamaños a partir de un PNG.
param([string]$Source, [string]$Target)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$image = [System.Drawing.Image]::FromFile($Source)
$pictures = @(foreach ($size in 256, 64, 48, 32, 16) {
  $bitmap = New-Object System.Drawing.Bitmap $size, $size
  $pen = [System.Drawing.Graphics]::FromImage($bitmap)
  $pen.InterpolationMode = 'HighQualityBicubic'
  $pen.PixelOffsetMode = 'HighQuality'
  $pen.DrawImage($image, 0, 0, $size, $size)
  $memory = New-Object System.IO.MemoryStream
  $bitmap.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
  [pscustomobject]@{ Size = $size; Data = $memory.ToArray() }
})
$writer = New-Object System.IO.BinaryWriter ([System.IO.File]::Create($Target))
$writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$pictures.Count)
$offset = 6 + 16 * $pictures.Count
foreach ($p in $pictures) {
  $side = [byte]($p.Size % 256)
  $writer.Write($side); $writer.Write($side); $writer.Write([uint16]0)
  $writer.Write([uint16]1); $writer.Write([uint16]32)
  $writer.Write([uint32]$p.Data.Length); $writer.Write([uint32]$offset)
  $offset += $p.Data.Length
}
foreach ($p in $pictures) { $writer.Write([byte[]]$p.Data) }
$writer.Close()
