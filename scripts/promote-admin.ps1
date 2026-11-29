$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $projectRoot "supabase-config.js"
if (-not (Test-Path -LiteralPath $configPath)) {
  throw "Tidak menemukan supabase-config.js di folder proyek."
}

$configText = Get-Content -Raw -LiteralPath $configPath
$projectUrl = [regex]::Match($configText, 'url:\s*"([^"]+)"').Groups[1].Value.TrimEnd("/")
if ($projectUrl -notmatch '^https://[^/]+$') {
  throw "Project URL Supabase belum valid di supabase-config.js."
}

$email = (Read-Host "Email akun yang akan diberi peran admin").Trim()
if ($email -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') {
  throw "Format email tidak valid."
}

$secureSecret = $null
$secretPointer = [IntPtr]::Zero
$secretKey = $null
$headers = $null
try {
  $secureSecret = Read-Host "Secret API key Supabase (input tersembunyi; awalan sb_secret_)" -AsSecureString
  $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureSecret)
  $secretKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
  if (-not $secretKey.StartsWith("sb_secret_", [StringComparison]::Ordinal)) {
    throw "Gunakan secret API key baru yang berawalan sb_secret_. Jangan gunakan publishable key."
  }

  $headers = @{ apikey = $secretKey }
  $userAgent = "RuangInfoAdminSetup/1.0 (PowerShell local admin tool)"
  $perPage = 100
  $page = 1
  $targetUser = $null

  do {
    $usersUrl = "$projectUrl/auth/v1/admin/users?page=$page&per_page=$perPage"
    $response = Invoke-RestMethod -Method Get -Uri $usersUrl -Headers $headers -UserAgent $userAgent -TimeoutSec 30
    $users = @($response.users)
    $targetUser = $users | Where-Object { $_.email -and $_.email.Equals($email, [StringComparison]::OrdinalIgnoreCase) } | Select-Object -First 1
    if ($targetUser -or $users.Count -lt $perPage) { break }
    $page++
  } while ($true)

  if (-not $targetUser) {
    throw "Akun dengan email itu belum ditemukan. Buat akun melalui website terlebih dahulu, lalu jalankan skrip ini lagi."
  }

  $appMetadata = @{}
  if ($targetUser.app_metadata) {
    foreach ($property in $targetUser.app_metadata.PSObject.Properties) {
      $appMetadata[$property.Name] = $property.Value
    }
  }
  $appMetadata["role"] = "admin"
  $body = @{ app_metadata = $appMetadata } | ConvertTo-Json -Depth 20 -Compress
  $userUrl = "$projectUrl/auth/v1/admin/users/$($targetUser.id)"
  $updatedUser = Invoke-RestMethod -Method Put -Uri $userUrl -Headers $headers -UserAgent $userAgent -ContentType "application/json" -Body $body -TimeoutSec 30

  if ($updatedUser.app_metadata.role -ne "admin") {
    throw "Permintaan selesai, tetapi respons Supabase belum menunjukkan peran admin. Periksa akun di Dashboard."
  }
  Write-Output "Peran admin berhasil diberikan kepada $email. Keluar lalu masuk kembali di website agar peran baru terbaca."
} finally {
  if ($secretPointer -ne [IntPtr]::Zero) {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
  }
  if ($secureSecret) { $secureSecret.Dispose() }
  $secretKey = $null
  $headers = $null
}
