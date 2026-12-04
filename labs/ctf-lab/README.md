# CTF lab — offline challenges

Six challenges, all artifacts generated locally. No live target, no remote
service, no downloaded binary. `challenges.md` holds the full problem set with
setup, solve commands, and answers.

## Authorization fields

| Field | Value |
|---|---|
| Target | `labs/ctf-lab/work/` — files you generate here |
| Authority | You own the machine; every artifact is synthetic |
| Window | Any. Fully offline |
| Stop | `rm -rf labs/ctf-lab/work`, plus the blue-lab cleanup below |

## Start

```bash
mkdir -p labs/ctf-lab/work
```

Open [`challenges.md`](challenges.md). Each challenge is independent except
where it explicitly reuses another lab's build or logs.

| # | Challenge | Skill | Needs |
|---|---|---|---|
| 1 | Slipstream | repeating-key XOR, known plaintext | python3 |
| 2 | Crackme takeover | static and dynamic reversing | gcc, gdb, binutils |
| 3 | DNS needle | pcap parsing, base32 | python3, tshark |
| 4 | Log pivot | log triage, correlation | python3 |
| 5 | Stacked layers | base64, hex, reversal | base64, xxd, rev |
| 6 | Offline union | SQL injection against SQLite | python3 |

Challenge 2 builds from `labs/reverse-lab/`; challenge 4 seeds from
`labs/blue-lab/`.

## Suggested workflow

1. Pick one challenge and read its Objective and Setup.
2. Run the setup block exactly as written, then verify the artifact exists
   (`ls -l labs/ctf-lab/work/`).
3. Solve without reading the Answer block. Record the command and the result.
4. Compare against the Answer only after you have a candidate.
5. Do the Stretch item if you want the extra rep.

This is a practice range, not a benchmark: the answers are deterministic
because the artifacts are generated from fixed seeds and fixed keys.

## Scoring

Track six lines, one per challenge:

```
1 slipstream   <flag>   <command that produced it>
2 crackme      <password>   access granted / exit 0
3 dns          <flag>   tshark field + base32
4 log pivot    <ip> <user> <timestamp>
5 stacked      <flag>   pipeline
6 union        <flag>   payload
```

A challenge counts as solved when the command is recorded and the output
matches. There is no server-side scoreboard.

## Isolation

Nothing in this lab opens a socket. The only network-adjacent artifact is the
pcap file, which is a static byte string parsed by `tshark`. If you want a
container boundary anyway:

```bash
docker run --rm -it --network none -v "$PWD/labs/ctf-lab:/lab" \
  -w /lab python:3.12-alpine sh
```

## Stop and cleanup

```bash
rm -rf labs/ctf-lab/work
bash labs/blue-lab/seed.sh --clean     # only if you ran challenge 4
rm -rf labs/reverse-lab/bin            # only if you ran challenge 2
```

Verify nothing is left:

```bash
ls labs/ctf-lab/work 2>/dev/null || echo "work dir clean"
```
