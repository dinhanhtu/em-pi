#!/bin/sh
# Compacts the routine's session once before each new pass. agy and claude have no compact command in print mode, so it is skipped there.
set -eu
case "${EM_OPT_AGENT:-omp}" in agy | claude) exit 0 ;; esac
exec omp --resume "$1" -p "/compact"
