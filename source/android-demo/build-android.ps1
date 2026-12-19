# Build the two-day demo APK with the Android SDK command-line tools.
# Requirements: Node (web build), Android SDK platform 35 + build-tools 35.0.0,
# a JDK 8 for javac/jar, and a recent JDK for d8/apksigner/keytool.
param(
  [string]$Sdk = $(if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { 'E:\workplace\android-sdk' }),
  [string]$Jdk8 = 'C:\Program Files\Android\jdk\jdk-8.0.302.8-hotspot\jdk8u302-b08',
  [string]$Jdk = 'C:\Program Files\Java\jdk-22'
)
$ErrorActionPreference = 'Continue'
$here = $PSScriptRoot
$root = Split-Path $here -Parent
$bt = Join-Path $Sdk 'build-tools\35.0.0'
$androidJar = Join-Path $Sdk 'platforms\android-35\android.jar'
$env:JAVA_HOME = $Jdk

Write-Host '== web build =='
Push-Location $root
& node tools/build-v2.mjs
Pop-Location

Write-Host '== stage web assets (demo: only two cases + menu) =='
$www = Join-Path $here 'assets\www'
if (Test-Path $www) { Remove-Item $www -Recurse -Force }
Copy-Item (Join-Path $root 'dist-v2') $www -Recurse
Remove-Item (Join-Path $www 'assets\art') -Recurse -Force -ErrorAction SilentlyContinue
foreach ($f in 'case-two.png','case-seventh.png','case-cabinet.png') {
  $p = Join-Path $www ("assets\art3d\$f")
  Remove-Item $p -Force -ErrorAction SilentlyContinue
}
Remove-Item (Join-Path $www 'assets\music-night.mp3') -Force -ErrorAction SilentlyContinue

Write-Host '== aapt2: resources + assets =='
$build = Join-Path $here 'build'
if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory -Force (Join-Path $build 'classes'), (Join-Path $build 'dex') | Out-Null
Push-Location $here
& (Join-Path $bt 'aapt2.exe') compile --dir res -o build\res.zip
& (Join-Path $bt 'aapt2.exe') link -o build\base.apk -I $androidJar --manifest AndroidManifest.xml -R build\res.zip --auto-add-overlay --min-sdk-version 24 --target-sdk-version 35 -A assets

Write-Host '== javac (JDK 8) =='
& (Join-Path $Jdk8 'bin\javac.exe') -nowarn -source 8 -target 8 -encoding UTF-8 -cp $androidJar -d build\classes src\com\testimony\demo\MainActivity.java
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Write-Host '== d8 =='
$classes = Get-ChildItem build\classes\com\testimony\demo\*.class | ForEach-Object { $_.FullName }
& (Join-Path $bt 'd8.bat') --lib $androidJar --min-api 24 --output build\dex $classes

Write-Host '== add classes.dex =='
Copy-Item build\base.apk build\with-dex.apk -Force
& (Join-Path $Jdk8 'bin\jar.exe') uf build\with-dex.apk -C build\dex classes.dex | Out-Null
& (Join-Path $bt 'zipalign.exe') -p -f 4 build\with-dex.apk build\aligned.apk

Write-Host '== sign =='
$ks = Join-Path $here 'testimony-demo.keystore'
if (!(Test-Path $ks)) {
  & (Join-Path $Jdk 'bin\keytool.exe') -genkeypair -keystore $ks -alias testimony -keyalg RSA -keysize 2048 -validity 10000 -storepass testimony -keypass testimony -dname 'CN=Testimony Demo, OU=Demo, O=Testimony, L=Chengguan, ST=Demo, C=CN' -storetype PKCS12 | Out-Null
}
& (Join-Path $bt 'apksigner.bat') sign --ks $ks --ks-key-alias testimony --ks-pass pass:testimony --key-pass pass:testimony --out build\testimony-demo.apk build\aligned.apk
Copy-Item build\testimony-demo.apk (Join-Path $root 'testimony-demo.apk') -Force
Copy-Item build\testimony-demo.apk (Join-Path (Split-Path $root -Parent) 'testimony-demo.apk') -Force

Write-Host '== verify =='
& (Join-Path $bt 'apksigner.bat') verify --verbose build\testimony-demo.apk
& (Join-Path $bt 'aapt2.exe') dump badging build\testimony-demo.apk | Select-Object -First 8
Pop-Location
Get-Item (Join-Path $root 'testimony-demo.apk') | Select-Object Name,Length,LastWriteTime
