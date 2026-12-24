# Measured provider costs

Model: deepseek-flash
Peak/off-peak used: peak cache-hit $0.006/M input, cache-miss $0.3/M input, $1.2/M output; off-peak multiplier 0.5.
Target: $0.0001 per complete reading ($1 per 10,000), including every provider call.

## Overall by architecture and requested length

| Architecture/variant | Readings | Calls/read | Input | Cached | Output | Words | $/reading peak | $/reading off-peak | $/10k peak | $/10k off-peak | Meets target peak | Meets target off-peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| A/production | 30 | 2 | 425 | 38 | 73 | 320 | $0.0002043796 | $0.0001021898 | $2.0438 | $1.0219 | no | no |
| B/80 | 30 | 2 | 1286 | 905 | 139 | 87 | $0.0002864072 | $0.0001432036 | $2.8641 | $1.432 | no | no |
| C/80 | 30 | 1 | 1106 | 905 | 106 | 82 | $0.0001928672 | $0.0000964336 | $1.9287 | $0.9643 | no | yes |
| B/140 | 30 | 2 | 1286 | 905 | 204 | 139 | $0.0003642372 | $0.0001821186 | $3.6424 | $1.8212 | no | no |
| C/140 | 30 | 1 | 1106 | 905 | 174 | 137 | $0.0002743872 | $0.0001371936 | $2.7439 | $1.3719 | no | no |
| B/220 | 30 | 2 | 1286 | 905 | 290 | 211 | $0.0004681872 | $0.0002340936 | $4.6819 | $2.3409 | no | no |
| C/220 | 30 | 1 | 1106 | 905 | 266 | 212 | $0.0003847872 | $0.0001923936 | $3.8479 | $1.9239 | no | no |

## Primary comparison by spread type

Primary comparison is A at production length, B at 140 words and C at 140 words.

| Spread | A peak $/10k | B 140 peak $/10k | C 140 peak $/10k | A off-peak $/10k | B 140 off-peak $/10k | C 140 off-peak $/10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| sentence-5 | $2.1654 | $3.6784 | $2.8114 | $1.0827 | $1.8392 | $1.4057 |
| comprehensive | $1.9857 | $3.9808 | $3.1128 | $0.9928 | $1.9904 | $1.5564 |
| grand-tableau | $2.7064 | $4.2749 | $3.2309 | $1.3532 | $2.1375 | $1.6155 |
| sentence-3 | $1.98 | $3.5313 | $2.6386 | $0.99 | $1.7656 | $1.3193 |
| single-card | $1.602 | $3.3538 | $2.3968 | $0.801 | $1.6769 | $1.1984 |
| daily-card | $1.875 | $3.4708 | $2.5678 | $0.9375 | $1.7354 | $1.2839 |
