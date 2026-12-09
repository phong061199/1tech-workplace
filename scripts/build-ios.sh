#!/usr/bin/env bash
set -e

echo "=== 1Office Workplace - iOS Build Script ==="

# 1. Check Xcode
if ! command -v xcodebuild &> /dev/null; then
    echo "Error: xcodebuild is not installed or not in PATH. Please run this script on macOS with Xcode installed."
    exit 1
fi

# 2. Build web bundle
echo "==> Building web production bundle..."
npm run build

# 3. Sync to iOS
echo "==> Syncing Capacitor iOS..."
npx cap sync ios

# 4. Compile Xcode Release Archive
echo "==> Compiling Xcode Release Archive..."
cd ios/App
rm -rf build/
mkdir -p build

PROJECT_ARG="-project App.xcodeproj"
if [ -d "App.xcworkspace" ]; then
  PROJECT_ARG="-workspace App.xcworkspace"
fi

xcodebuild clean archive \
  $PROJECT_ARG \
  -scheme App \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath ./build/1Office.xcarchive \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY=""

# 5. Packaging IPA
echo "==> Packaging IPA file..."
cd build
mkdir -p Payload
cp -r 1Office.xcarchive/Products/Applications/App.app Payload/
zip -qr9 1Office-Workplace-Release.ipa Payload
rm -rf Payload

echo "==> Build complete! Output IPA: $(pwd)/1Office-Workplace-Release.ipa"
ls -lh 1Office-Workplace-Release.ipa
