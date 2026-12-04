Add-Type -AssemblyName System.Drawing

$W = 1024
$H = 1024
$cx = 512.0
$cy = 512.0
$rng = New-Object System.Random(7731)

$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

# 1. Deep midnight indigo-navy background (#0d1024) with subtle woodcut grain
$g.Clear([System.Drawing.Color]::FromArgb(255, 13, 16, 36))
$grainLight = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(14, 232, 228, 217))
$grainDark = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(18, 5, 6, 15))
for ($i = 0; $i -lt 6000; $i++) {
  $gx = $rng.Next(0, $W)
  $gy = $rng.Next(0, $H)
  $gs = $rng.Next(1, 3)
  if ($rng.NextDouble() -gt 0.5) { $g.FillRectangle($grainLight, $gx, $gy, $gs, $gs) }
  else { $g.FillRectangle($grainDark, $gx, $gy, $gs, $gs) }
}

$ivory = [System.Drawing.Color]::FromArgb(245, 236, 232, 220)
$ivoryMid = [System.Drawing.Color]::FromArgb(185, 228, 224, 214)
$ivorySoft = [System.Drawing.Color]::FromArgb(115, 220, 216, 206)
$darkMask = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(250, 12, 14, 32))

$penSharp = New-Object System.Drawing.Pen($ivory, 2.2)
$penMed = New-Object System.Drawing.Pen($ivory, 3.0)
$penMid = New-Object System.Drawing.Pen($ivoryMid, 1.8)
$penSoft = New-Object System.Drawing.Pen($ivorySoft, 1.5)

# 2. Outer radial sunburst halo (120 crisp hairline rays)
$numRays = 120
for ($i = 0; $i -lt $numRays; $i++) {
  $ang = ($i * 2.0 * [Math]::PI) / $numRays
  $rIn = 180.0
  $rOut = 435.0 + ($rng.NextDouble() * 16.0 - 8.0)
  $x1 = [float]($cx + [Math]::Cos($ang) * $rIn)
  $y1 = [float]($cy + [Math]::Sin($ang) * $rIn)
  $x2 = [float]($cx + [Math]::Cos($ang) * $rOut)
  $y2 = [float]($cy + [Math]::Sin($ang) * $rOut)
  $g.DrawLine($penMid, $x1, $y1, $x2, $y2)
}

# 3. Central distressed woodcut square with high-contrast lightning fractures
$sqHalf = 225.0
$sqRect = New-Object System.Drawing.RectangleF(($cx - $sqHalf), ($cy - $sqHalf), ($sqHalf * 2), ($sqHalf * 2))
$g.FillRectangle($darkMask, $sqRect)
$g.SetClip($sqRect)
for ($b = 0; $b -lt 44; $b++) {
  $bx = ($cx - $sqHalf) + $rng.NextDouble() * ($sqHalf * 2)
  $by = ($cy - $sqHalf)
  $p = if ($b % 4 -eq 0) { $penSharp } elseif ($b % 2 -eq 0) { $penMid } else { $penSoft }
  for ($seg = 0; $seg -lt 20; $seg++) {
    $nx = $bx + ($rng.NextDouble() * 36.0 - 18.0)
    $ny = $by + 22.0 + ($rng.NextDouble() * 10.0)
    $g.DrawLine($p, [float]$bx, [float]$by, [float]$nx, [float]$ny)
    $bx = $nx; $by = $ny
  }
}
$g.ResetClip()
$g.DrawRectangle($penMid, $sqRect.X, $sqRect.Y, $sqRect.Width, $sqRect.Height)

# 4. Crisp separated ray bundles originating from 6 engraved compass nodes on the armillary frame
$bundles = @(
  @{ x = $cx - 190; y = $cy - 180; gx = 0.7; gy = -0.7; aStart = 2.65; aEnd = 3.55; count = 11 },
  @{ x = $cx + 190; y = $cy - 180; gx = 0.7; gy = 0.7; aStart = -0.42; aEnd = 0.48; count = 11 },
  @{ x = $cx - 245; y = $cy + 20; gx = 0.1; gy = 1.0; aStart = 2.38; aEnd = 3.22; count = 10 },
  @{ x = $cx + 245; y = $cy + 20; gx = 0.1; gy = 1.0; aStart = -0.08; aEnd = 0.76; count = 10 },
  @{ x = $cx - 125; y = $cy + 220; gx = 1.0; gy = 0.2; aStart = 1.65; aEnd = 2.45; count = 9 },
  @{ x = $cx + 125; y = $cy + 220; gx = 1.0; gy = -0.2; aStart = 0.70; aEnd = 1.48; count = 9 }
)
foreach ($b in $bundles) {
  for ($k = 0; $k -lt $b.count; $k++) {
    $t = ($k / ($b.count - 1.0)) - 0.5
    $sx = $b.x + $b.gx * ($t * 20.0)
    $sy = $b.y + $b.gy * ($t * 20.0)
    $a = $b.aStart + ($b.aEnd - $b.aStart) * ($k / ($b.count - 1.0))
    $ex = $sx + [Math]::Cos($a) * 760.0
    $ey = $sy + [Math]::Sin($a) * 760.0
    $g.DrawLine($penSharp, [float]$sx, [float]$sy, [float]$ex, [float]$ey)
  }
}

# 5. Engraved Classical Armillary Sphere (interlocking hatched celestial bands)
function Draw-TiltedOrbit([double]$rx, [double]$ry, [double]$rotDeg) {
  $state = $g.Save()
  $g.TranslateTransform([float]$cx, [float]$cy)
  $g.RotateTransform([float]$rotDeg)
  $g.DrawEllipse($penSharp, [float](-$rx), [float](-$ry), [float]($rx * 2), [float]($ry * 2))
  $g.DrawEllipse($penSoft, [float](-$rx + 10), [float](-$ry + 8), [float](($rx - 10) * 2), [float](($ry - 8) * 2))
  $g.Restore($state)
}
Draw-TiltedOrbit 248 112 36
Draw-TiltedOrbit 248 112 -36
Draw-TiltedOrbit 228 84 0
Draw-TiltedOrbit 96 228 0

# Main engraved astrolabe ring with chiaroscuro hatching
$ringPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$ringPath.AddEllipse([float]($cx - 172), [float]($cy - 172), 344, 344)
$ringPath.AddEllipse([float]($cx - 134), [float]($cy - 134), 268, 268)
$g.FillPath($darkMask, $ringPath)
$g.SetClip($ringPath)
for ($a = 0; $a -lt 360; $a += 2) {
  $rad = $a * [Math]::PI / 180.0
  $light = 0.5 + 0.5 * [Math]::Cos($rad + 2.35)
  $alpha = [int](65 + 185 * $light)
  $pRing = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb($alpha, 236, 232, 220), 2.3)
  $x1 = $cx + [Math]::Cos($rad) * 134
  $y1 = $cy + [Math]::Sin($rad) * 134
  $x2 = $cx + [Math]::Cos($rad) * 172
  $y2 = $cy + [Math]::Sin($rad) * 172
  $g.DrawLine($pRing, [float]$x1, [float]$y1, [float]$x2, [float]$y2)
  $pRing.Dispose()
}
$g.ResetClip()
$g.DrawEllipse($penMed, [float]($cx - 172), [float]($cy - 172), 344, 344)
$g.DrawEllipse($penMed, [float]($cx - 134), [float]($cy - 134), 268, 268)
$ringPath.Dispose()

# Small engraved diamond pins at the 6 bundle anchor points
foreach ($b in $bundles) {
  $dPts = @(
    [System.Drawing.PointF]::new($b.x, $b.y - 10),
    [System.Drawing.PointF]::new($b.x + 10, $b.y),
    [System.Drawing.PointF]::new($b.x, $b.y + 10),
    [System.Drawing.PointF]::new($b.x - 10, $b.y)
  )
  $g.FillPolygon($darkMask, $dPts)
  $g.DrawPolygon($penMed, $dPts)
}

# Central Engraved Shield / Eye-of-the-Astrolabe (high-contrast silver hatching)
$eyeGp = New-Object System.Drawing.Drawing2D.GraphicsPath
$eyeGp.AddBezier(
  [System.Drawing.PointF]::new($cx - 115, $cy),
  [System.Drawing.PointF]::new($cx - 55, $cy - 78),
  [System.Drawing.PointF]::new($cx + 55, $cy - 78),
  [System.Drawing.PointF]::new($cx + 115, $cy)
)
$eyeGp.AddBezier(
  [System.Drawing.PointF]::new($cx + 115, $cy),
  [System.Drawing.PointF]::new($cx + 55, $cy + 78),
  [System.Drawing.PointF]::new($cx - 55, $cy + 78),
  [System.Drawing.PointF]::new($cx - 115, $cy)
)
$eyeGp.CloseFigure()
$g.FillPath($darkMask, $eyeGp)
$g.SetClip($eyeGp)
# Curved horizontal copperplate shading inside sclera
for ($y = -80; $y -le 80; $y += 5) {
  $alpha = [int](110 + 130 * (1.0 - [Math]::Abs($y) / 90.0))
  $pEye = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb($alpha, 236, 232, 220), 1.8)
  $g.DrawBezier(
    $pEye,
    [System.Drawing.PointF]::new($cx - 125, $cy + $y),
    [System.Drawing.PointF]::new($cx - 40, $cy + $y * 0.72),
    [System.Drawing.PointF]::new($cx + 40, $cy + $y * 0.72),
    [System.Drawing.PointF]::new($cx + 125, $cy + $y)
  )
  $pEye.Dispose()
}
$g.ResetClip()
$g.DrawPath($penMed, $eyeGp)
$eyeGp.Dispose()

# Engraved Iris & Pupil with fine radial engraving lines
$g.FillEllipse($darkMask, [float]($cx - 46), [float]($cy - 46), 92, 92)
for ($a = 0; $a -lt 48; $a++) {
  $rad = $a * 2.0 * [Math]::PI / 48.0
  $g.DrawLine($penSharp, [float]($cx + [Math]::Cos($rad) * 18), [float]($cy + [Math]::Sin($rad) * 18), [float]($cx + [Math]::Cos($rad) * 45), [float]($cy + [Math]::Sin($rad) * 45))
}
$g.DrawEllipse($penMed, [float]($cx - 46), [float]($cy - 46), 92, 92)
$g.FillEllipse($darkMask, [float]($cx - 18), [float]($cy - 18), 36, 36)
$g.DrawEllipse($penSharp, [float]($cx - 18), [float]($cy - 18), 36, 36)
$specBrush = New-Object System.Drawing.SolidBrush($ivory)
$g.FillEllipse($specBrush, [float]($cx - 10), [float]($cy - 10), 9, 9)
$specBrush.Dispose()

$g.Dispose()

function Save-Rounded([int]$sz, [string]$outFile) {
  $out = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $go = [System.Drawing.Graphics]::FromImage($out)
  $go.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $go.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $go.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = [float]($sz * 0.20)
  $d = $r * 2
  $pad = [int][Math]::Round($sz * 0.03)
  $rw = $sz - ($pad * 2)
  $gp.AddArc($pad, $pad, $d, $d, 180, 90)
  $gp.AddArc($pad + $rw - $d, $pad, $d, $d, 270, 90)
  $gp.AddArc($pad + $rw - $d, $pad + $rw - $d, $d, $d, 0, 90)
  $gp.AddArc($pad, $pad + $rw - $d, $d, $d, 90, 90)
  $gp.CloseFigure()
  $go.SetClip($gp)
  $destRect = New-Object System.Drawing.Rectangle($pad, $pad, $rw, $rw)
  $srcRect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
  $go.DrawImage($bmp, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $out.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
  $go.Dispose(); $gp.Dispose(); $out.Dispose()
}

$assetsDir = 'c:\Users\alexn\Desktop\APPS\SnapAudit\assets'
Save-Rounded 256 "$assetsDir\icon.png"
Save-Rounded 48 "$assetsDir\icon48.png"
Save-Rounded 32 "$assetsDir\icon32.png"
Save-Rounded 16 "$assetsDir\icon16.png"
$bmp.Dispose()
Write-Output "Rendered copperplate Astrolabe Eye icon"
