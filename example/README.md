# React Native resolver example

This app imports a platform-specific component, a TypeScript alias and a PNG logo. The generic component displays a failure label if the platform selection is wrong.

## Verify the bundles

Complete the [workspace setup](../CONTRIBUTING.md#set-up-the-baseline) first. From the repository root, run the library build before starting the example.

```sh
yarn prepare
yarn example bundle:android
yarn example bundle:ios
```

`yarn example bundle` runs both checks. Each builds a production JS bundle, reads its source map and checks that only the requested platform component and the alias target are present. A temporary entry point loads the real app and adds a 1x/2x image pair. The check compares both copies and the app logo with their source files. Inspect the results under `example/build/bundles/<platform>/`. The extra images are only used by these checks.

## Launch the app

Use JDK 17 and the Android SDK for Android. For iOS, use macOS with Xcode and CocoaPods. From `example/`, run `bundle install` and `bundle exec pod install --project-directory=ios`. Check that `ios/.xcode.env.local` points to a working Node executable. This baseline tracks an old machine-specific path. Keep any local replacement out of commits.

From the repository root, start Metro with `yarn example start`. In another terminal run `yarn example android` or `yarn example ios`. After changing the library, rerun `yarn prepare` and restart Metro.

| Check | Android | iOS |
| --- | --- | --- |
| Image and title | Logo and `react-native-oxc` | Logo and `react-native-oxc` |
| Platform | `PlatformSpecific: ✅ Android` | `PlatformSpecific: ✅ iOS` |
| Alias | `TSConfigAlias: ✅ resolved` | `TSConfigAlias: ✅ resolved` |

A fallback label, missing image or missing alias fails the smoke check. For a release check, stop Metro and launch a release build so it uses the embedded Hermes bundle.

### Baseline release checks

The React Native 0.75.2 native projects predate current SDKs. These commands reproduce the arm64 emulator and simulator builds from `example/` after installing the dependencies above. Set `SIMULATOR_UDID` to an available iPhone simulator.

```sh
(cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a)
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell am start -n oxc.example/.MainActivity
```

On an Android API 37 emulator with 16 KB pages the app required compatibility mode. This run does not establish native 16 KB support.

```sh
(cd ios && xcodebuild -workspace OxcExample.xcworkspace -scheme OxcExample \
  -configuration Release -destination "platform=iOS Simulator,id=$SIMULATOR_UDID" \
  -derivedDataPath ../build/ios IPHONEOS_DEPLOYMENT_TARGET=15.1 \
  CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES build)
xcrun simctl install "$SIMULATOR_UDID" build/ios/Build/Products/Release-iphonesimulator/OxcExample.app
xcrun simctl launch "$SIMULATOR_UDID" oxc.example
```

Use a booted simulator for the launch. Xcode 27.3 required the temporary deployment-target override above. The [native project upgrade](../ROADMAP.md#03-upgrade-the-toolchain-and-example) is scheduled for 0.3.
