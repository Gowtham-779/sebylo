param([string]$Makensis='makensis.exe')
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$payload=New-Item -ItemType Directory -Force payload
New-Item -ItemType Directory -Force '..\dist','dependencies' | Out-Null
Copy-Item ..\docs\* -Destination $payload -Recurse -Force
Copy-Item Sebylo.exe.config,Sebylo.ico -Destination $payload -Force
$package='dependencies\webview2.zip'
if(!(Test-Path $package)){Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' -OutFile $package}
Expand-Archive -LiteralPath $package -DestinationPath dependencies\webview2 -Force
Copy-Item dependencies\webview2\lib\net462\Microsoft.Web.WebView2.Core.dll,dependencies\webview2\lib\net462\Microsoft.Web.WebView2.WinForms.dll,dependencies\webview2\build\native\x64\WebView2Loader.dll -Destination $payload
Copy-Item dependencies\webview2\LICENSE.txt -Destination payload\WebView2-License.txt
Copy-Item dependencies\webview2\NOTICE.txt -Destination payload\WebView2-Notice.txt
if(!(Test-Path MicrosoftEdgeWebview2Setup.exe)){Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile MicrosoftEdgeWebview2Setup.exe}
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ /out:payload\Sebylo.exe /win32icon:converter.ico /win32manifest:app.manifest /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll /reference:System.IO.Compression.dll /reference:payload\Microsoft.Web.WebView2.Core.dll /reference:payload\Microsoft.Web.WebView2.WinForms.dll Converter.cs
if($LASTEXITCODE){throw 'Compilation failed'}
& $Makensis setup.nsi
if($LASTEXITCODE){throw 'Installer compilation failed'}
