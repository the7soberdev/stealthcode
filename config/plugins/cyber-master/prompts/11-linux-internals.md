# DOMAIN PACKET — LINUX INTERNALS

## Process and memory

- `/proc/<pid>/`: `maps`, `mem`, `cmdline`, `environ`, `fd`, `status`, `stat`, `task`.
- ELF loading: `PT_LOAD` segments, `PT_INTERP`, dynamic linker, `ld.so.preload`, `DT_NEEDED`, symbol resolution, lazy binding and `.plt.got`.
- Memory layout: stack, heap, mmap region, PIE base, vDSO, vsyscall.
- Threads and `clone`, futexes, signal handling.

## Syscalls and tracing

- Syscall numbers and ABI per architecture; call through `syscall` instruction or libc wrappers.
- `ptrace` attach and `PTRACE_PEEKTEXT`, `PTRACE_POKETEXT`, `PTRACE_CONT`.
- eBPF uprobes and kprobes for instrumentation without ptrace.
- `perf`, `strace`, `ltrace`, `gdb` for dynamic observation.

## Permissions and isolation

- UID, GID, capabilities, `CAP_SYS_PTRACE`, `CAP_DAC_OVERRIDE`, file capabilities.
- Namespaces: pid, mount, net, user, ipc, uts, cgroup.
- Cgroups v2 resource limits, systemd units, scopes and services.
- SELinux and AppArmor contexts and denials.

## Persistence and execution

- cron, systemd timers and services, `rc.local`, shell profiles, udev rules, `LD_PRELOAD`, `PATH` hijack.
- Shared object interposition, `.bashrc` aliases, `git` hooks, package manager hooks.

## Forensics and response

- `journalctl`, `auth.log`, `auditd` rules, shell history, `last`, `who`, `ss`, `lsof`, `ps`.
- Network namespace and container escape surfaces: mount propagation, `/proc` exposure, device access, privileged containers.

## Reporting

Cite the exact path, syscall, capability, and unit name. Distinguish what a process can do from what its current context permits.

## Verification

Confirm the rule is present in the injected header, cite the exact command or gate that proves it, and record the observed result with confidence.
