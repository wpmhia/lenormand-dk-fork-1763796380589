# Measured provider costs

Model: deepseek-flash
Peak/off-peak used: peak cache-hit $0.006/M input, cache-miss $0.3/M input, $1.2/M output; off-peak multiplier 0.5.
Target: $0.0001 per complete reading ($1 per 10,000), including every provider call.

## Overall by architecture and requested length

| Architecture/variant | Readings | Calls/read | Input | Cached | Output | Words | $/reading peak | $/reading off-peak | $/10k peak | $/10k off-peak | Meets target peak | Meets target off-peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| A/production | 30 | 2 | 425 | 72 | 69 | 316 | $0.0001891036 | $0.0000945518 | $1.891 | $0.9455 | no | yes |
| B/80 | 30 | 2 | 1323 | 922 | 133 | 82 | $0.0002849996 | $0.0001424998 | $2.85 | $1.425 | no | no |
| C/80 | 30 | 1 | 1143 | 913 | 103 | 77 | $0.0001987384 | $0.0000993692 | $1.9874 | $0.9937 | no | yes |
| B/140 | 30 | 2 | 1323 | 922 | 196 | 134 | $0.0003615196 | $0.0001807598 | $3.6152 | $1.8076 | no | no |
| C/140 | 30 | 1 | 1143 | 913 | 169 | 136 | $0.0002776584 | $0.0001388292 | $2.7766 | $1.3883 | no | no |
| B/220 | 30 | 2 | 1323 | 926 | 292 | 214 | $0.0004747952 | $0.0002373976 | $4.748 | $2.374 | no | no |
| C/220 | 29 completed, 1 failed | 1 | 1143 | 914 | 265 | 213 | $0.0003920992 | $0.0001960496 | $3.921 | $1.9605 | no | no |

## Primary comparison by spread type

Primary comparison is A at production length, B at 140 words and C at 140 words.

| Spread | A peak $/10k | B 140 peak $/10k | C 140 peak $/10k | A off-peak $/10k | B 140 off-peak $/10k | C 140 off-peak $/10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| sentence-5 | $2.1117 | $3.6481 | $2.8888 | $1.0558 | $1.824 | $1.4444 |
| comprehensive | $1.7668 | $3.5354 | $2.7929 | $0.8834 | $1.7677 | $1.3964 |
| grand-tableau | $1.7596 | $4.2074 | $3.1919 | $0.8798 | $2.1037 | $1.596 |
| sentence-3 | $1.886 | $3.5689 | $2.7176 | $0.943 | $1.7845 | $1.3588 |
| single-card | $1.602 | $3.3808 | $2.6518 | $0.801 | $1.6904 | $1.3259 |
| daily-card | $1.803 | $3.5728 | $2.5228 | $0.9015 | $1.7864 | $1.2614 |
