# Measured provider costs

Model: deepseek-flash
Peak/off-peak used: peak cache-hit $0.006/M input, cache-miss $0.3/M input, $1.2/M output; off-peak multiplier 0.5.
Target: $0.0001 per complete reading ($1 per 10,000), including every provider call.

## Overall by architecture and requested length

| Architecture/variant | Readings | Calls/read | Input | Cached | Output | Words | $/reading peak | $/reading off-peak | $/10k peak | $/10k off-peak | Meets target peak | Meets target off-peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| A/production | 30 | 2 | 425 | 72 | 72 | 319 | $0.0001925836 | $0.0000962918 | $1.9258 | $0.9629 | no | yes |
| B/80 | 30 | 2 | 1321 | 922 | 141 | 87 | $0.0002943196 | $0.0001471598 | $2.9432 | $1.4716 | no | no |
| C/80 | 30 | 1 | 1141 | 905 | 108 | 83 | $0.0002056672 | $0.0001028336 | $2.0567 | $1.0283 | no | no |
| B/140 | 30 | 2 | 1321 | 917 | 205 | 140 | $0.000371964 | $0.000185982 | $3.7196 | $1.8598 | no | no |
| C/140 | 30 | 1 | 1141 | 905 | 175 | 138 | $0.0002863072 | $0.0001431536 | $2.8631 | $1.4315 | no | no |
| B/220 | 30 | 2 | 1320 | 918 | 298 | 218 | $0.0004840705 | $0.0002420352 | $4.8407 | $2.4204 | no | no |
| C/220 | 30 | 1 | 1141 | 905 | 269 | 209 | $0.0003991117 | $0.0001995559 | $3.9911 | $1.9956 | no | no |

## Primary comparison by spread type

Primary comparison is A at production length, B at 140 words and C at 140 words.

| Spread | A peak $/10k | B 140 peak $/10k | C 140 peak $/10k | A off-peak $/10k | B 140 off-peak $/10k | C 140 off-peak $/10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| sentence-5 | $2.0853 | $3.9364 | $2.8858 | $1.0426 | $1.9682 | $1.4429 |
| comprehensive | $1.9588 | $3.6844 | $3.0568 | $0.9794 | $1.8422 | $1.5284 |
| grand-tableau | $1.7956 | $3.8444 | $3.0809 | $0.8978 | $1.9222 | $1.5405 |
| sentence-3 | $1.9093 | $3.6774 | $2.8211 | $0.9547 | $1.8387 | $1.4105 |
| single-card | $1.626 | $3.3808 | $2.6998 | $0.813 | $1.6904 | $1.3499 |
| daily-card | $1.887 | $3.5908 | $2.6518 | $0.9435 | $1.7954 | $1.3259 |
