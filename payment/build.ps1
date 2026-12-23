param([switch]$NoSms)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$sdk="$env:LOCALAPPDATA\Android\Sdk"
$tools="$sdk\build-tools\36.0.0"
$jar="$sdk\platforms\android-36\android.jar"
function Invoke-BuildStep($exe) {
 & $exe @args
 if ($LASTEXITCODE) { throw "$exe failed" }
}
New-Item -ItemType Directory -Force out/classes | Out-Null
Invoke-BuildStep javac -encoding UTF-8 --release 8 -cp $jar -d out/classes src/main/java/org/anandakanan/payments/Main.java src/main/java/org/anandakanan/payments/Match.java
Invoke-BuildStep jar cf out/app.jar -C out/classes .
Invoke-BuildStep java -cp "$tools\lib\d8.jar" com.android.tools.r8.D8 --lib $jar --min-api 26 --output out out/app.jar
$manifest='AndroidManifest.xml'
$apk='AnandaKanan.apk'
if ($NoSms) {
 $manifest='out/AndroidManifest.xml'
 $apk='AnandaKanan-NoSMS.apk'
 (Get-Content AndroidManifest.xml | Where-Object {$_ -notmatch 'READ_SMS'}) -replace 'package="org.anandakanan.payments"', 'package="org.anandakanan.manual"' -replace 'name=".Main"', 'name="org.anandakanan.payments.Main"' -replace 'Ananda Kanan Pay','Ananda Kanan Manual' | Set-Content $manifest -Encoding utf8
}
Invoke-BuildStep "$tools\aapt2.exe" compile --dir src/main/res -o out/resources.zip
Invoke-BuildStep "$tools\aapt2.exe" link --version-code 2 --version-name 1.1 --min-sdk-version 26 --target-sdk-version 36 -I $jar --manifest $manifest -o out/base.apk out/resources.zip
Invoke-BuildStep jar uf out/base.apk -C out classes.dex
Invoke-BuildStep "$tools\zipalign.exe" -f 4 out/base.apk out/aligned.apk
if (!(Test-Path preview.jks)) {
 Invoke-BuildStep keytool -genkeypair -alias preview -keystore preview.jks -storepass android -keypass android -dname 'CN=Local Preview' -keyalg RSA -validity 3650
}
Invoke-BuildStep java -jar "$tools\lib\apksigner.jar" sign --ks preview.jks --ks-pass pass:android --out $apk out/aligned.apk
Invoke-BuildStep java -jar "$tools\lib\apksigner.jar" verify --verbose $apk
Invoke-BuildStep "$tools\aapt2.exe" dump permissions $apk


