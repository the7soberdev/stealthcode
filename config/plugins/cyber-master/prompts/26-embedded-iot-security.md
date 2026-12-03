# DOMAIN PACKET — EMBEDDED, FIRMWARE AND IoT SECURITY

## Hardware recon

- Identify the board, SoC, flash package, and debug headers. Map UART, JTAG, and SWD pins with a multimeter and a logic analyzer.
- Read boot messages over UART. Note bootloader, firmware base address, and memory map.
- Photograph both sides of the board and record component markings.

## Firmware acquisition

- Extract via programmer, UART bootloader, firmware update file, OTA endpoint, or cloud API.
- Identify the container: raw flash dump, update image, or filesystem. Use binwalk with signatures and entropy analysis.
- Carve out the filesystem, kernel, and rootfs. Record offsets and sizes.

## Analysis

- Determine architecture and endianness: ARM, MIPS, RISC-V, big or little.
- Load into Ghidra or IDA with the correct processor and the base address from the vector table or bootloader.
- Look for hardcoded credentials, debug interfaces left enabled, update validation that can be bypassed, unsigned firmware acceptance, and command injection in web interfaces.
- Emulate components with QEMU when hardware interaction is impractical.

## Attack surfaces

Management web interface, Telnet and SSH, UPnP, MQTT, CoAP, Bluetooth pairing, Wi-Fi provisioning, cloud binding, and physical access to debug ports. For each surface, name the protocol and the authentication model.

## Deliverable

`Device and version — firmware hash — extraction method — offsets — architecture — finding with address — proof — impact — fix`
