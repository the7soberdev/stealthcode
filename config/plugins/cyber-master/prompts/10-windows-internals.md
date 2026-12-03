# DOMAIN PACKET — WINDOWS INTERNALS

## Core structures

- PEB and TEB: module lists, process parameters, heap pointers, loader data. Access through `GsGet/FsGetNative` in WinDbg or `__readgsqword` in C.
- Handles and objects: handle table, object header, object type, `ObReferenceObjectByHandle`.
- Processes and threads: `EPROCESS`, `ETHREAD`, `ListEntry` traversal, `ActiveProcessLinks`.
- Tokens: primary versus impersonation, token privileges, integrity levels, restricted tokens.

## Mechanisms

- Process creation: `CreateProcess*` internals, the parent-child relation, blocklist and mitigation policies.
- DLL loading: search order, known DLLs, API sets, SxS manifests, `LdrLoadDll`.
- Registry: hives, keys, values, transaction logs, last-write time, transaction registry keys.
- WMI and COM: event subscriptions, `Win32_Process` creation, DCOM objects.
- Scheduled tasks and services: triggers, principals, service DLLs, `svchost` groups.

## Security components

- AMSI scanning and bypass surfaces, ETW and `EtwEventWrite`, Sysmon, Defender exclusions.
- UAC: consent prompt, auto-elevate, token splitting.
- Credential Guard, LSASS protection, WDigest settings, DPAPI.
- Code signing, certificate chains, and Authenticode timestamps.

## Kernel

- Driver model: `DriverEntry`, IRP dispatch, `IoGetCurrentIrpStackLocation`, completion routines.
- Minifilters: altitude, callbacks, instance setup.
- Callbacks: process notify, thread notify, image load, registry notify.
- WinDbg commands: `!process`, `!thread`, `!handle`, `!object`, `!analyze -v`, `lm`, `!chkimg`.

## Injection and execution techniques

`VirtualAllocEx` plus `WriteProcessMemory` plus `CreateRemoteThread`, `NtCreateThreadEx`, reflective DLL loading, process hollowing, APC injection, COM hijack, DLL search order hijack.

## Reporting

Name the exact API, structure field, registry path, and offset. A Windows claim without a structure and an address is not a claim.
