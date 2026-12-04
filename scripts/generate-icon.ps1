Add-Type -AssemblyName System.Drawing

$W = 1024
$H = 1024
$cx = 512.0
$cy = 512.0

$bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

# Rounded tile shape
$pad = 36
$rw = $W - ($pad * 2)
$rad = 210.0
$d = $rad * 2.0
$tilePath = New-Object System.Drawing.Drawing2D.GraphicsPath
$tilePath.AddArc($pad, $pad, $d, $d, 180, 90)
$tilePath.AddArc($pad + $rw - $d, $pad, $d, $d, 270, 90)
$tilePath.AddArc($pad + $rw - $d, $pad + $rw - $d, $d, $d, 0, 90)
$tilePath.AddArc($pad, $pad + $rw - $d, $d, $d, 90, 90)
$tilePath.CloseFigure()

# Subtle matte slate-obsidian studio surface (no loud gradients)
$bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  [System.Drawing.PointF]::new(0, $pad),
  [System.Drawing.PointF]::new(0, $W - $pad),
  [System.Drawing.Color]::FromArgb(255, 32, 35, 42),
  [System.Drawing.Color]::FromArgb(255, 19, 21, 26)
)
$g.FillPath($bgBrush, $tilePath)

# Crisp 1-stop subtle top rim border
$rimPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 255, 255, 255), 4.0)
$g.SetClip($tilePath)
$g.DrawPath($rimPen, $tilePath)

# Subtle architectural drafting grid (very quiet)
$gridPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(14, 255, 255, 255), 2.0)
$g.DrawLine($gridPen, [float]$cx, [float]$pad, [float]$cx, [float]($W - $pad))
$g.DrawLine($gridPen, [float]$pad, [float]$cy, [float]($W - $pad), [float]$cy)
$g.DrawEllipse($gridPen, [float]($cx - 310), [float]($cy - 310), 620, 620)

# 4 bold, clean Viewfinder Brackets ("Snap")
$offWhite = [System.Drawing.Color]::FromArgb(255, 236, 238, 242)
$mutedSilver = [System.Drawing.Color]::FromArgb(140, 203, 213, 225)
$penBracket = New-Object System.Drawing.Pen($offWhite, 34.0)
$penBracket.StartCap = [System.Drawing.Drawing2D.LineCap]::Square
$penBracket.EndCap = [System.Drawing.Drawing2D.LineCap]::Square
$penBracket.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Miter

$bOut = 278.0
$bArm = 108.0
foreach ($sx in @(-1, 1)) {
  foreach ($sy in @(-1, 1)) {
    $xCorner = $cx + $sx * $bOut
    $yCorner = $cy + $sy * $bOut
    $pts = @(
      [System.Drawing.PointF]::new($xCorner - $sx * $bArm, $yCorner),
      [System.Drawing.PointF]::new($xCorner, $yCorner),
      [System.Drawing.PointF]::new($xCorner, $yCorner - $sy * $bArm)
    )
    $g.DrawLines($penBracket, $pts)
  }
}

# Inner precision Audit Ring (broken arc + crisp tick marks)
$penRing = New-Object System.Drawing.Pen($offWhite, 28.0)
$penRing.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$penRing.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$ringR = 148.0
# Draw a clean 285-degree open aperture arc
$g.DrawArc($penRing, [float]($cx - $ringR), [float]($cy - $ringR), [float]($ringR * 2), [float]($ringR * 2), -25, 285)

# Crisp radial degree ticks on the open quadrant
$penTick = New-Object System.Drawing.Pen($mutedSilver, 10.0)
for ($deg = 272; $deg -le 322; $deg += 16) {
  $rad = $deg * [Math]::PI / 180.0
  $x1 = $cx + [Math]::Cos($rad) * ($ringR - 14)
  $y1 = $cy + [Math]::Sin($rad) * ($ringR - 14)
  $x2 = $cx + [Math]::Cos($rad) * ($ringR + 14)
  $y2 = $cy + [Math]::Sin($rad) * ($ringR + 14)
  $g.DrawLine($penTick, [float]$x1, [float]$y1, [float]$x2, [float]$y2)
}

# Precision diagonal audit needle pointing toward the open quadrant + center pivot
$penNeedle = New-Object System.Drawing.Pen($offWhite, 22.0)
$penNeedle.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$penNeedle.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$needleAng = -55.0 * [Math]::PI / 180.0
$g.DrawLine(
  $penNeedle,
  [float]($cx),
  [float]($cy),
  [float]($cx + [Math]::Cos($needleAng) * 142.0),
  [float]($cy + [Math]::Sin($needleAng) * 142.0)
)

# Single restrained signal dot (warm vermilion-amber #ef6b4a) at target pip & clean center
$accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 239, 107, 74))
$pipX = $cx + [Math]::Cos($needleAng) * 146.0
$pipY = $cy + [Math]::Sin($needleAng) * 146.0
$g.FillEllipse($accentBrush, [float]($pipX - 24), [float]($pipY - 24), 48, 48)

$centerBrush = New-Object System.Drawing.SolidBrush($offWhite)
$g.FillEllipse($centerBrush, [float]($cx - 26), [float]($cy - 26), 52, 52)

$g.ResetClip()
$g.Dispose()
$bgBrush.Dispose(); $rimPen.Dispose(); $gridPen.Dispose()
$penBracket.Dispose(); $penRing.Dispose(); $penTick.Dispose(); $penNeedle.Dispose()
$accentBrush.Dispose(); $centerBrush.Dispose(); $tilePath.Dispose()

function Save-Size([int]$sz, [string]$outFile) {
  $out = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $go = [System.Drawing.Graphics]::FromImage($out)
  $go.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $go.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $go.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $go.DrawImage($bmp, 0, 0, $sz, $sz)
  $out.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
  $go.Dispose(); $out.Dispose()
}

$assetsDir = 'c:\Users\alexn\Desktop\APPS\SnapAudit\assets'
Save-Size 256 "$assetsDir\icon.png"
Save-Size 48 "$assetsDir\icon48.png"
Save-Size 32 "$assetsDir\icon32.png"
Save-Size 16 "$assetsDir\icon16.png"
$bmp.Dispose()
Write-Output "Generated clean precision SnapAudit icon"
