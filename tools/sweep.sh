#!/bin/bash
# usage: sweep.sh base.js 'json' label opponents...
base=$1; js=$2; label=$3; shift 3
f=/tmp/var_$label.js; echo "globalThis.__Q=$js;globalThis.__P=$js;" > $f; cat $base >> $f
res=""
for opp in "$@"; do r=$(node duel.mjs $f $opp ${N:-12} | grep -o '([0-9.]*%)' ); res="$res $(basename $opp):$r"; done
h=$(node local-test.mjs $f --rules s3 --seeds ${N:-12} --vs brawler,holder,hunter --quiet 2>&1 | grep -o 'win rate [0-9.]*%')
echo "$label $js | house $h |$res"
