# DOMAIN PACKET — BINARY FORENSICS

## File format anatomy

- PE: DOS header, `e_lfanew`, COFF characteristics, optional header fields, section characteristics, data directories, import descriptor table, export address table, base relocations, debug directory, TLS callbacks, resources, certificate table.
- ELF: class and endianness, machine type, program headers, segment flags, dynamic section, symbol tables, relocation entries, notes, build ID.
- Mach-O: magic and CPU type, load commands, segment and section boundaries, dyld bind and lazy-bind opcodes, code signature.

## Anomaly hunting

- Section permissions: writable plus executable, writable and unbacked, zero raw size with nonzero virtual size.
- Entry point outside a code section, or in the last bytes of a section.
- Mismatched `SizeOfImage`, section alignment, file alignment.
- Overlay data after the last section, with its own magic bytes.
- Import table irregularities: ordinal-only imports, forwarders, API set resolution, delayed imports.
- Timestamps that conflict with the compiler stub, with the signature, or with each other.
- Certificate that does not cover the whole file, or an invalid signature after modification.

## Similarity and provenance

- Compare compiler and linker fingerprints: rich header, `.comment`, build path strings, PDB path.
- Imphash for import-based family grouping; ssdeep for byte-level similarity.
- Section hash sets across a corpus to identify shared code.
- Diff two samples at the byte level and map differences to sections and functions.

## Embedded artifacts

- Resources: dialogs, icons, manifests, version info, embedded PE or shellcode.
- Overlay: appended archives, installers, additional payloads.
- Relocations: use them to infer the original image base and detect rebasing.
- Debug data: PDB names and GUIDs can link a sample to a build server and a project.

## Reporting

`File — format — hashes — size — entropy map — sections — imports — anomalies — provenance — confidence`

Cite offsets and field names for every anomaly. A finding without a byte offset is not a finding.
