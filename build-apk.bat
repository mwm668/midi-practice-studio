@echo off
setlocal enabledelayedexpansion

set "SDK=%LOCALAPPDATA%\Android\Sdk"
set "PLATFORM=%SDK%\platforms\android-28\android.jar"
set "BT=%SDK%\build-tools\30.0.3"
set "PROJ=%~dp0android"
set "BUILD=%PROJ%\build"
set "ASSETS=%BUILD%\assets\www"

:: Locate javac (JDK 8 - 17)
set "JAVAC="
for /f "delims=" %%i in ('where javac 2^>nul') do set "JAVAC=%%i"
if "%JAVAC%"=="" (
  for /d %%d in ("C:\Program Files\Eclipse Adoptium\jdk*" "C:\Program Files\Java\jdk*" "C:\Program Files\Microsoft\jdk*" "C:\Program Files\Android\Android Studio\jbr") do (
    if exist "%%d\bin\javac.exe" set "JAVAC=%%d\bin\javac.exe"
  )
)
if "%JAVAC%"=="" (
  echo [ERROR] No JDK ^(javac.exe^) found. Install JDK 17 first:
  echo   winget install EclipseAdoptium.Temurin.17.JDK
  pause
  exit /b 1
)

for %%i in ("%JAVAC%") do set "JDKBIN=%%~dpi"
set "KEYTOOL=%JDKBIN%keytool.exe"

echo Using javac: %JAVAC%
if exist "%BUILD%" rmdir /s /q "%BUILD%"
mkdir "%BUILD%\gen" "%BUILD%\obj" "%BUILD%\dex" "%ASSETS%\js"

:: Copy web app into APK assets
copy /y "%~dp0index.html" "%ASSETS%\" >nul
copy /y "%~dp0styles.css" "%ASSETS%\" >nul
copy /y "%~dp0manifest.json" "%ASSETS%\" >nul
copy /y "%~dp0sw.js" "%ASSETS%\" >nul
copy /y "%~dp0js\*.js" "%ASSETS%\js\" >nul

:: Compile AndroidManifest + resources
"%BT%\aapt2.exe" link -o "%BUILD%\base.apk" --manifest "%PROJ%\AndroidManifest.xml" -I "%PLATFORM%" --java "%BUILD%\gen" -A "%BUILD%\assets"
if errorlevel 1 goto :fail

:: Compile Java
"%JAVAC%" -source 1.8 -target 1.8 -bootclasspath "%PLATFORM%" -d "%BUILD%\obj" "%PROJ%\src\com\musicapp\midipractice\MainActivity.java" "%BUILD%\gen\com\musicapp\midipractice\R.java"
if errorlevel 1 goto :fail

:: Convert .class to .dex
dir /s /b "%BUILD%\obj\*.class" > "%BUILD%\classes.txt"
call "%BT%\d8.bat" --release --output "%BUILD%\dex" --lib "%PLATFORM%" @"%BUILD%\classes.txt"
if errorlevel 1 goto :fail

:: Add classes.dex into base.apk
powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip=[System.IO.Compression.ZipFile]::Open('%BUILD%\base.apk','Update'); [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,'%BUILD%\dex\classes.dex','classes.dex') | Out-Null; $zip.Dispose()"

:: Align and sign APK
"%BT%\zipalign.exe" -f 4 "%BUILD%\base.apk" "%BUILD%\aligned.apk"
if errorlevel 1 goto :fail

if not exist "%PROJ%\debug.keystore" (
  "%KEYTOOL%" -genkeypair -v -keystore "%PROJ%\debug.keystore" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Debug,O=Android,C=US"
)

call "%BT%\apksigner.bat" sign --ks "%PROJ%\debug.keystore" --ks-pass pass:android --out "%~dp0MidiPracticeStudio.apk" "%BUILD%\aligned.apk"
if errorlevel 1 goto :fail

echo.
echo [SUCCESS] Built %~dp0MidiPracticeStudio.apk
echo Copy MidiPracticeStudio.apk to your Galaxy S10+ and tap to install!
pause
exit /b 0

:fail
echo [FAILED] Build failed.
pause
exit /b 1
