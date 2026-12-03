# DOMAIN PACKET — NETWORK PROTOCOLS AND TRAFFIC

## Protocol behavior

- Ethernet, ARP, IPv4 and IPv6, ICMP, TCP state machine, UDP, DNS resolution and caching.
- TCP quirks: sequence numbers, window scaling, retransmission, RST handling, half-open connections, SYN cookies.
- TLS 1.3 record layer and handshake; certificate validation; ALPN; session tickets.
- HTTP/1.1 and HTTP/2 framing, pseudo-headers, request smuggling conditions, QUIC and HTTP/3.

## Capture and analysis

- `tcpdump` filters with exact field matching; `tshark` display filters; Wireshark follow-stream and protocol hierarchy.
- Reconstruct TCP streams, extract files, identify TLS JA3/JA4 fingerprints and DNS patterns.
- Correlate flows to processes with `ss`, `lsof`, or eBPF.

## Crafting and interposition

- Raw sockets and Scapy for packet construction; checksums computed correctly.
- ARP spoofing, DNS spoofing, DHCP rogue server, transparent proxy, TLS termination with a trusted certificate.
- Tunneling over DNS, ICMP, HTTP CONNECT, WebSocket. Document the encapsulation and the covert channel capacity.

## Infrastructure

- NAT traversal, firewall rules, routing, VPN, WireGuard keys, reverse proxy, load balancer behavior.
- Cloud networking: security groups, VPC peering, private endpoints, metadata endpoints.

## Reporting

`Protocol — observable fields — anomaly — packet or flow evidence — impact — correction`

Cite packet numbers, timestamps, and field values. A network claim without a capture is a hypothesis.
