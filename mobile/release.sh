#!/usr/bin/env bash
set -euo pipefail
umask 077
studio="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
platform="${1:-}"
output="${2:-}"
if [[ ( "$platform" != "ios" && "$platform" != "android" ) || "$output" != /* ]]; then
  echo "Usage : bash mobile/release.sh ios|android /chemin/absolu/nouveau" >&2
  exit 2
fi

if [[ "$platform" == "ios" ]]; then
  : "${IOS_TEAM_ID:?Équipe Apple requise}"
  : "${IOS_PROFILE_NAME:?Profil de distribution installé requis}"
  : "${IOS_EXPORT_OPTIONS_PLIST:?Fichier ExportOptions.plist requis}"
  command -v xcodebuild >/dev/null
  method="$(plutil -extract method raw "$IOS_EXPORT_OPTIONS_PLIST")"
  destination="$(plutil -extract destination raw "$IOS_EXPORT_OPTIONS_PLIST")"
  [[ "$method" == "app-store-connect" && "$destination" == "export" ]] || {
    echo "Export local App Store Connect requis." >&2
    exit 2
  }
  bundle_id="$(node "$studio/set-ios-target.mjs" --print-bundle-id)"
  plist_team="$(plutil -extract teamID raw "$IOS_EXPORT_OPTIONS_PLIST")"
  profile="$(plutil -extract provisioningProfiles json -o - "$IOS_EXPORT_OPTIONS_PLIST" |
    node -e 'process.stdout.write(JSON.parse(require("node:fs").readFileSync(0,"utf8"))[process.argv[1]] || "")' "$bundle_id")"
  [[ "$plist_team" == "$IOS_TEAM_ID" && "$profile" == "$IOS_PROFILE_NAME" ]] || {
    echo "Équipe Apple ou profil d’export incohérent avec le studio." >&2
    exit 2
  }
  [[ -d "$studio/ios/App/App.xcodeproj" ]]
  node "$studio/set-ios-target.mjs"
  mkdir -m 700 "$output"
  cd "$studio/ios/App"
  xcodebuild -project App.xcodeproj -scheme App -configuration Release \
    -destination 'generic/platform=iOS' -archivePath "$output/App.xcarchive" \
    "DEVELOPMENT_TEAM=$IOS_TEAM_ID" CODE_SIGN_STYLE=Manual "PROVISIONING_PROFILE_SPECIFIER=$IOS_PROFILE_NAME" \
    'CODE_SIGN_IDENTITY=Apple Distribution' archive
  xcodebuild -exportArchive -archivePath "$output/App.xcarchive" \
    -exportOptionsPlist "$IOS_EXPORT_OPTIONS_PLIST" -exportPath "$output/export"
  compgen -G "$output/export/*.ipa" >/dev/null
else
  : "${ANDROID_UPLOAD_KEYSTORE:?Keystore de téléversement requis}"
  : "${ANDROID_UPLOAD_ALIAS:?Alias de téléversement requis}"
  : "${ANDROID_UPLOAD_STOREPASS:?Mot de passe du keystore requis}"
  : "${ANDROID_UPLOAD_KEYPASS:?Mot de passe de la clé requis}"
  : "${ANDROID_UPLOAD_SHA256:?Empreinte SHA-256 de la clé de téléversement requise}"
  [[ "$ANDROID_UPLOAD_KEYSTORE" == /* && -r "$ANDROID_UPLOAD_KEYSTORE" ]]
  [[ -f "$studio/android/gradlew" ]]
  command -v jarsigner >/dev/null
  command -v keytool >/dev/null
  if ! command -v zipalign >/dev/null || ! command -v apksigner >/dev/null; then
    sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
    [[ -n "$sdk" ]] || { echo "Android SDK Build Tools requis." >&2; exit 2; }
    for tools in "$sdk"/build-tools/*; do
      if [[ -x "$tools/zipalign" && -x "$tools/apksigner" ]]; then
        selected_tools="$tools"
      fi
    done
    [[ -n "${selected_tools:-}" ]] || { echo "zipalign et apksigner introuvables." >&2; exit 2; }
    export PATH="$selected_tools:$PATH"
  fi
  expected="$(printf '%s' "$ANDROID_UPLOAD_SHA256" | tr -d ':' | tr '[:lower:]' '[:upper:]')"
  key_fingerprint="$(keytool -J-Duser.language=en -list -v -alias "$ANDROID_UPLOAD_ALIAS" \
    -keystore "$ANDROID_UPLOAD_KEYSTORE" -storepass:env ANDROID_UPLOAD_STOREPASS |
    awk '/SHA256:/ && !found {print $2; found=1}' | tr -d ':')"
  [[ "$expected" =~ ^[A-F0-9]{64}$ && "$key_fingerprint" == "$expected" ]] || {
    echo "Empreinte de la clé Android inattendue. Aucune compilation lancée." >&2
    exit 2
  }
  mkdir -m 700 "$output"
  cd "$studio/android"
  bash ./gradlew --no-daemon :app:bundleRelease :app:assembleRelease
  unsigned="$studio/android/app/build/outputs/bundle/release/app-release.aab"
  bundle="$output/app-release.aab"
  jarsigner -keystore "$ANDROID_UPLOAD_KEYSTORE" -storepass:env ANDROID_UPLOAD_STOREPASS \
    -keypass:env ANDROID_UPLOAD_KEYPASS -signedjar "$bundle" "$unsigned" "$ANDROID_UPLOAD_ALIAS"
  verification="$(LC_ALL=C jarsigner -J-Duser.language=en -verify "$bundle")"
  grep -Fq 'jar verified.' <<< "$verification"
  fingerprint="$(keytool -J-Duser.language=en -printcert -jarfile "$bundle" |
    awk '/SHA256:/ && !found {print $2; found=1}' | tr -d ':')"
  [[ "$fingerprint" == "$expected" ]] || {
    echo "Empreinte de la signature Android inattendue. Conserver le fichier pour contrôle." >&2
    exit 1
  }
  unsigned_apk="$studio/android/app/build/outputs/apk/release/app-release-unsigned.apk"
  aligned_apk="$output/app-release-aligned.apk"
  apk="$output/app-release.apk"
  zipalign -P 16 -f 4 "$unsigned_apk" "$aligned_apk"
  apksigner sign --ks "$ANDROID_UPLOAD_KEYSTORE" --ks-key-alias "$ANDROID_UPLOAD_ALIAS" \
    --ks-pass env:ANDROID_UPLOAD_STOREPASS --key-pass env:ANDROID_UPLOAD_KEYPASS \
    --out "$apk" "$aligned_apk"
  zipalign -c -P 16 4 "$apk"
  apk_verification="$(apksigner verify --print-certs "$apk")"
  apk_fingerprint="$(awk '/^Signer #[0-9]+ certificate SHA-256 digest:/ {print $NF}' <<< "$apk_verification" |
    tr -d ':' | tr '[:lower:]' '[:upper:]')"
  [[ "$apk_fingerprint" == "$expected" ]] || {
    echo "Empreinte de la signature APK inattendue." >&2
    exit 1
  }
  rm -- "$aligned_apk"
fi
