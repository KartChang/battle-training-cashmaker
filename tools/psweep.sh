#!/bin/bash
# usage: psweep.sh base.js 'json' label  -> one line summary (parallel per opponent). N seeds (x2 sides)
base=$1; js=$2; label=$3; N=${N:-30}
f=/tmp/var_$label.js; echo "globalThis.__Q=$js;globalThis.__P=$js;" > $f; cat $base >> $f
OPP="bench/v6.js bench/imit_3mbt_mirai.js bench/imit_2d2m_crude.js tools/sparring-missile-drone.js experimental/dm-2d2m-candidate.js bench/imit_mmm_codex.js bench/imit_mmss_squall.js bench/imit_apcmm.js"
tmp=$(mktemp -d)
for o in $OPP; do (node tools/duel.mjs $f $o $N ${START:-101} | grep -o '([0-9.]*%)' | tr -d '()%' > $tmp/$(basename $o .js)) & done
(node local-test.mjs $f --rules s3 --seeds $N --vs brawler,holder,hunter --quiet 2>&1 | grep -o 'win rate [0-9.]*%' | grep -o '[0-9.]*' > $tmp/house) &
wait
line="$label"; sum=0; n=0
for o in $OPP house; do b=$(basename $o .js); v=$(cat $tmp/$b); line="$line $b:$v"; sum=$(awk "BEGIN{print $sum+$v}"); n=$((n+1)); done
echo "$line | avg $(awk "BEGIN{printf \"%.1f\", $sum/$n}") | $js"
rm -rf $tmp
