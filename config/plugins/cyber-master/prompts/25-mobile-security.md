# DOMAIN PACKET — MOBILE SECURITY

## iOS

- App sandbox, entitlement model, code signing, App Transport Security, keychain accessibility classes.
- Objective-C and Swift runtime, method swizzling, dyld interpose limits.
- Jailbreak detection patterns and their bypass surfaces.
- Static analysis with class-dump, otool, and Mach-O load commands; dynamic with Frida and objection on a device you control.
- Privacy-sensitive APIs, URL schemes, universal links, pasteboard, and background location.

## Android

- Manifest components, exported activities/services/receivers/providers, intent filters, permissions and protection levels.
- APK structure, DEX, resources, native libraries, certificate and signing scheme.
- Root detection, emulator detection, certificate pinning, and TLS validation.
- Static with jadx and apktool; dynamic with Frida, objection, and an instrumented runtime on a device you own.
- WebView bridges, JavaScript interfaces, deep links, and content providers.

## Backend and protocol

Mobile apps are clients. Audit the API they talk to: authentication, token storage, refresh flows, certificate pinning enforcement, and server-side authorization. A pinned client does not fix a missing server-side check.

## Storage and data at rest

Unencrypted databases, sensitive data in preferences, logs, caches, screenshots, backups, and clipboard. Check what survives uninstall and what syncs to cloud.

## Deliverable

`Finding — platform — component or class — data flow — proof on owned device — impact — fix — verification`
