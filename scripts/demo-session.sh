#!/bin/sh
# A made-up session for the README screenshots. Every name here is fictional.
E=$(printf '\033')
P="${E}[1;38;2;143;184;255m~/code/aurora-api${E}[0m ${E}[38;2;123;216;143mmain${E}[0m ${E}[1;38;2;255;177;92m❯${E}[0m"
printf '%s git status --short\n' "$P"
printf ' %sM%s src/routes/orbits.ts\n' "${E}[33m" "${E}[0m"
printf ' %sA%s src/routes/orbits.test.ts\n' "${E}[32m" "${E}[0m"
printf '%s?? %sdocs/launch-notes.md\n\n' "${E}[31m" "${E}[0m"
printf '%s npm test\n\n' "$P"
printf ' %s✓%s src/routes/orbits.test.ts %s(12 tests)%s 41ms\n' "${E}[32m" "${E}[0m" "${E}[2m" "${E}[0m"
printf ' %s✓%s src/lib/telemetry.test.ts %s(8 tests)%s 18ms\n' "${E}[32m" "${E}[0m" "${E}[2m" "${E}[0m"
printf ' %s✓%s src/lib/stars.test.ts %s(5 tests)%s 9ms\n\n' "${E}[32m" "${E}[0m" "${E}[2m" "${E}[0m"
printf ' %sTest Files%s  %s3 passed%s (3)\n' "${E}[2m" "${E}[0m" "${E}[1;32m" "${E}[0m"
printf '      %sTests%s  %s25 passed%s (25)\n\n' "${E}[2m" "${E}[0m" "${E}[1;32m" "${E}[0m"
printf '%s ls\n' "$P"
printf '%sdocs%s  %snode_modules%s  %ssrc%s  package.json  README.md  tsconfig.json\n\n' "${E}[1;34m" "${E}[0m" "${E}[1;34m" "${E}[0m" "${E}[1;34m" "${E}[0m"
printf '%s ' "$P"
