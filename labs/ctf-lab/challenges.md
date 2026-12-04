# CTF lab — local offline challenges

Six self-contained challenges. Every artifact is generated on this machine from
the commands below; there is no remote target, no live service, and no
downloaded binary. Flags use the `SC{...}` prefix and are authored for this lab.

## Authorization fields

| Field | Value |
|---|---|
| Target | Files under `labs/ctf-lab/work/`, generated locally |
| Authority | You own the machine; all artifacts are synthetic |
| Window | Any. Work offline |
| Stop | `rm -rf labs/ctf-lab/work` and `bash labs/blue-lab/seed.sh --clean` |

## Setup

```bash
mkdir -p labs/ctf-lab/work
```

Challenges 1, 3, 5, and 6 write their own artifacts. Challenge 2 reuses the
reverse-lab build. Challenge 4 reuses the blue-lab corpus.

| # | Challenge | Skill | Artifact |
|---|---|---|---|
| 1 | Slipstream | repeating-key XOR, known plaintext | `work/slipstream.bin` |
| 2 | Crackme takeover | static/dynamic reversing | `work/crackme` |
| 3 | DNS needle | pcap parsing, base32 | `work/dns-exfil.pcap` |
| 4 | Log pivot | log triage, correlation | `../blue-lab/logs/auth.json` |
| 5 | Stacked layers | base64, hex, reversal | `work/stacked.b64` |
| 6 | Offline union | SQL injection against SQLite | `work/shop.db`, `work/vuln_query.py` |

---

## 1. Slipstream

**Objective.** `work/slipstream.bin` is XOR-encrypted with a repeating ASCII
key. The plaintext begins with the header `SC-LAB:` followed by the flag.
Recover the key and the flag.

**Setup.**

```bash
python3 - <<'PY'
header = b"SC-LAB:"
flag = b"SC{x0r_1s_n0t_crypt0}"
key = b"c0bble!"
data = header + flag
open("labs/ctf-lab/work/slipstream.bin", "wb").write(
    bytes(b ^ key[i % len(key)] for i, b in enumerate(data)))
PY
```

**Hint.** Header length equals key length. Recover the key byte by byte with
known plaintext, then decrypt the whole file.

**Solve.**

```bash
python3 - <<'PY'
data = open("labs/ctf-lab/work/slipstream.bin", "rb").read()
header = b"SC-LAB:"
key = bytes(data[i] ^ header[i] for i in range(len(header)))
plain = bytes(b ^ key[i % len(key)] for i, b in enumerate(data))
print("key:", key.decode())
print("plain:", plain.decode())
PY
```

**Answer.**

```
key:   c0bble!
plain: SC-LAB:SC{x0r_1s_n0t_crypt0}
```

**Stretch.** Recover the key without the header, assuming only the `SC{`
prefix and a 7-byte key. The remaining four key bytes need a printable-output
filter; there is more than one candidate, so rank them by English-like output.

---

## 2. Crackme takeover

**Objective.** Build the crackme from `labs/reverse-lab/` and recover the
password. Success is `access granted` with exit code 0.

**Setup.**

```bash
bash labs/reverse-lab/build.sh
cp labs/reverse-lab/bin/crackme labs/ctf-lab/work/crackme
```

**Solve.** Use the full path in `labs/reverse-lab/solve.md`. The short version:

```bash
objdump -s -j .rodata labs/ctf-lab/work/crackme | head -6
python3 -c 'print("".join(chr(b ^ 0x5A) for b in [0x28,0x69,0x2c,0x69,0x28,0x6f,0x69,0x77,0x37,0x69]))'
labs/ctf-lab/work/crackme r3v3r53-m3; echo "exit=$?"
```

**Answer.** Password `r3v3r53-m3`; the binary prints `access granted`, exit 0.

**Stretch.** Solve `crackme-stripped` without the symbol table, then patch the
failure jump to `NOP` and confirm `wrong` is accepted. Both are documented in
`solve.md`.

---

## 3. DNS needle

**Objective.** `work/dns-exfil.pcap` contains one DNS query. The first label
is lowercase base32 of the flag (padding stripped). Recover the flag from the
capture.

**Setup.** Writes a minimal valid pcap: Ethernet + IPv4 + UDP + DNS query.

```bash
python3 - <<'PY'
import base64, socket, struct

flag = b"SC{dns_1s_n0t_4_tunn3l}"
label = base64.b32encode(flag).decode().rstrip("=").lower()
qname = f"{label}.exfil.lab"

def dns_query(qid, name):
    parts = name.split(".")
    q = b"".join(bytes([len(p)]) + p.encode() for p in parts) + b"\x00"
    return struct.pack("!HHHHHH", qid, 0x0100, 1, 0, 0, 0) + q + struct.pack("!HH", 1, 1)

def frame(payload, src="192.0.2.10", dst="192.0.2.53"):
    udp = struct.pack("!HHHH", 40000, 53, 8 + len(payload), 0) + payload
    total = 20 + len(udp)
    ip = struct.pack("!BBHHHBBH4s4s", 0x45, 0, total, 1, 0, 64, 17, 0,
                     socket.inet_aton(src), socket.inet_aton(dst))
    s = 0
    for i in range(0, len(ip), 2):
        s += (ip[i] << 8) + (ip[i + 1] if i + 1 < len(ip) else 0)
    s = (s >> 16) + (s & 0xFFFF)
    s += s >> 16
    ip = ip[:10] + struct.pack("!H", (~s) & 0xFFFF) + ip[12:]
    eth = b"\xaa\xbb\xcc\xdd\xee\xff" + b"\x11\x22\x33\x44\x55\x66" + struct.pack("!H", 0x0800)
    return eth + ip + udp

pkt = frame(dns_query(0x1337, qname))
ghdr = struct.pack("<IHHiIII", 0xA1B2C3D4, 2, 4, 0, 0, 65535, 1)
rec = struct.pack("<IIII", 1759576000, 0, len(pkt), len(pkt))
open("labs/ctf-lab/work/dns-exfil.pcap", "wb").write(ghdr + rec + pkt)
print("wrote pcap, qname:", qname)
PY
```

**Solve.**

```bash
q=$(tshark -r labs/ctf-lab/work/dns-exfil.pcap -Y 'dns.flags.response == 0' \
    -T fields -e dns.qry.name | head -1)
label=${q%%.*}
python3 -c 'import base64,sys; l=sys.argv[1].upper(); l+="="*((8-len(l)%8)%8); print(base64.b32decode(l).decode())' "$label"
```

**Answer.** `SC{dns_1s_n0t_4_tunn3l}`

**Stretch.** Extract the destination IP and UDP source port from the same
capture (`-e ip.dst -e udp.srcport`). Both are fixed in the generator, so the
values are checkable.

---

## 4. Log pivot

**Objective.** Using the blue-lab corpus, find the source IP that produced six
or more failed SSH logins and then a successful login inside five minutes.
Report the IP, the account, and the success timestamp.

**Setup.**

```bash
bash labs/blue-lab/seed.sh
```

**Solve.**

```bash
python3 - <<'PY'
import collections, datetime as dt, json, pathlib
rows = [json.loads(l) for l in
        pathlib.Path("labs/blue-lab/logs/auth.json").read_text().splitlines() if l.strip()]
fails = collections.defaultdict(list)
for r in rows:
    if r["event"]["action"] == "ssh_login" and r["event"]["outcome"] == "failure":
        fails[r["source"]["ip"]].append(
            dt.datetime.fromisoformat(r["@timestamp"].replace("Z", "+00:00")))
for r in rows:
    if r["event"]["action"] != "ssh_login" or r["event"]["outcome"] != "success":
        continue
    ip, t = r["source"]["ip"], dt.datetime.fromisoformat(r["@timestamp"].replace("Z", "+00:00"))
    recent = [x for x in fails.get(ip, []) if 0 <= (t - x).total_seconds() <= 300]
    if len(recent) >= 6:
        print(ip, r["user"]["name"], r["@timestamp"], "failures_in_window=", len(recent))
PY
```

**Answer.**

```
203.0.113.42 root 2026-12-04T09:10:12Z failures_in_window= 8
```

The `198.51.100.77` burst has only three failures and must not appear.

**Stretch.** Rebuild the same result from `auth.log` with `grep`, then write the
Sigma rule in `labs/blue-lab/README.md` against the JSON view and confirm the
threshold matches.

---

## 5. Stacked layers

**Objective.** `work/stacked.b64` is base64 of the hex encoding of a reversed
flag. Peel the layers.

**Setup.**

```bash
python3 - <<'PY'
import base64
flag = b"SC{lay3rs_0n_lay3rs}"
open("labs/ctf-lab/work/stacked.b64", "wb").write(
    base64.b64encode(flag[::-1].hex().encode()))
PY
```

**Solve.**

```bash
base64 -d labs/ctf-lab/work/stacked.b64 | xxd -r -p | rev; echo
```

**Answer.** `SC{lay3rs_0n_lay3rs}`

**Stretch.** Add a third layer (for example ROT13 on the hex string) and solve
it with `tr 'A-Za-z' 'N-ZA-Mn-za-m'` in the pipeline.

---

## 6. Offline union

**Objective.** `work/vuln_query.py` builds a SQL query by string interpolation
against `work/shop.db`. Leak the row in the `secrets` table. The query only
returns `name` and `email` for a matching user.

**Setup.**

```bash
python3 - <<'PY'
import os, sqlite3
p = "labs/ctf-lab/work/shop.db"
if os.path.exists(p):
    os.remove(p)
conn = sqlite3.connect(p)
conn.execute("CREATE TABLE users(name TEXT, email TEXT)")
conn.executemany("INSERT INTO users VALUES (?,?)",
                 [("alice", "alice@example.lab"), ("bob", "bob@example.lab")])
conn.execute("CREATE TABLE secrets(username TEXT, secret TEXT)")
conn.execute("INSERT INTO secrets VALUES ('admin', 'SC{un10n_b4s3d_l34k}')")
conn.commit()
conn.close()
print("built", p)
PY

cat > labs/ctf-lab/work/vuln_query.py <<'PY'
import sqlite3, sys

name = sys.argv[1] if len(sys.argv) > 1 else "alice"
conn = sqlite3.connect("labs/ctf-lab/work/shop.db")
query = f"SELECT name, email FROM users WHERE name = '{name}'"
print("query:", query)
for row in conn.execute(query):
    print(row)
PY
```

**Solve.**

```bash
python3 labs/ctf-lab/work/vuln_query.py "' UNION SELECT username, secret FROM secrets--"
```

**Answer.** The second printed row is `('admin', 'SC{un10n_b4s3d_l34k}')`.

**Stretch.** Write a parameterized version of the query with `?` and confirm
the payload is treated as a literal username.

---

## Cleanup

```bash
rm -rf labs/ctf-lab/work
bash labs/blue-lab/seed.sh --clean
rm -rf labs/reverse-lab/bin
docker compose -f labs/recon-lab/docker-compose.yml down -v --remove-orphans 2>/dev/null || true
```
