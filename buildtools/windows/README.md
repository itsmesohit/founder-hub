# Windows helper for Founder Hub Desktop 2.10.1

This directory contains FounderOperator 2.10.0, an optional component with a separate version. It replaces the old helper project in the original source ZIP. The dashboard and worker are unchanged. The installer does not contain this helper. Ordinary task management, research and code review do not require it.

## Operating limits

The two routines are inventory and editor-check. The latter works only in the helper's disposable test editor and needs an operator to start it. It checks the active window, process and stop state. It uses fixed sample text. It cannot automate an arbitrary application or run a general shell.

## Rebuild and check

Work in a clean copy. In this directory install the SDK pinned by global.json from a trusted distribution. Review Dependencies.json, Source/packages.lock.json and Notices before restoring. Use a trusted package source. Keep Signing-input separate from any installed application.

~~~text
dotnet restore Source/FounderOperator.csproj --locked-mode -r win-x64
dotnet publish Source/FounderOperator.csproj -c Release --no-restore -r win-x64 -o Signing-input
dotnet run --project Tests/Checks.csproj -- Signing-input
node Tests/Compatibility.mjs ../.. Signing-input
~~~

The first test reads the unsigned PE and checks bundle contents and signature policy. The second exercises denial cases in the actual desktop worker with a stub launcher. Neither command executes the unsigned Windows helper. On Linux SDK 8.0.428 the unsigned single-file output has SHA-256 3a427dc8aef4e7a45b9f64ce537331690a95a33f504dfd177f4896088fe40950. A matching hash alone cannot establish trust.

## Before enabling the routine

Keep it disabled until publisher review, signing and a dedicated Windows test. Verify the final publisher, timestamp and trust chain. Recompute the digest after signing. Use a separate standard Windows test account with a controlled working directory and no outbound network for this program. See worker/computer-guide.txt at the project root for the exact routine policy. Check the helper's active window, focus loss, lock screen, operator override, DPI, multiple displays and child termination on the actual device. Stop if any unintended window is affected. Leave Windows protections enabled.

The application and installer require independent review and signing. No readiness check or build receipt changes permissions, authorizes a launch or proves these Windows behaviors.
