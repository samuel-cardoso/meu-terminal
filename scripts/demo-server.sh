#!/bin/sh
# A made-up dev server log for the README screenshots. Every name here is fictional.
E=$(printf '\033')
printf '\n> aurora-api@0.4.0 dev\n> vite\n\n'
printf '  %sVITE v7.1.0%s  %sready in 412 ms%s\n\n' "${E}[1;32m" "${E}[0m" "${E}[2m" "${E}[0m"
printf '  %s➜%s  %sLocal%s:   %shttp://localhost:5173/%s\n' "${E}[32m" "${E}[0m" "${E}[1m" "${E}[0m" "${E}[36m" "${E}[0m"
printf '  %s➜  Network: use --host to expose%s\n\n' "${E}[2m" "${E}[0m"
printf '%s10:42:07%s %s[vite]%s hmr update %s/src/routes/orbits.ts%s\n' "${E}[2m" "${E}[0m" "${E}[36m" "${E}[0m" "${E}[2m" "${E}[0m"
exec sleep 600
