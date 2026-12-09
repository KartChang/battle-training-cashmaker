#!/bin/bash
# usage: bench.sh cand.js label  (N seeds x 2 sides per opponent, same seeds)
f=$1; label=$2; N=${N:-30}; S=${START:-101}
OPP="v7.js v6.js cand_e.js bench/imit_2d2m_crude.js bench/imit_3mbt_mirai.js bench/imit_mmm_codex.js bench/imit_mmss_squall.js bench/imit_apcmm.js bench/imit_dmms.js field/maxdrive.js field/mayavanguard.js field/chenchen.js field/qingshan.js field/jemy.js field/pineridge.js field/mdeg.js field/nakuya.js field/minglun.js"
tmp=$(mktemp -d)
run(){ node duel.mjs $f $1 $N $S > $tmp/$(basename $1 .js) 2>&1; }
export -f run 2>/dev/null
for o in $OPP; do echo $o; done | xargs -P 8 -I{} bash -c "node duel.mjs $f {} $N $S > $tmp/\$(basename {} .js) 2>&1"
for h in brawler holder hunter; do node local-test.mjs $f --rules s3 --seeds $N --vs $h --quiet > $tmp/house_$h 2>&1 & done; wait
out="== $label ($(date +%H:%M))"
for o in $OPP; do b=$(basename $o .js); p=$(grep -o '([0-9.]*%)' $tmp/$b | tr -d '()%'); r=$(grep -o '{.*}' $tmp/$b); out="$out\n$b $p $r"; done
for h in brawler holder hunter; do out="$out\nhouse_$h $(grep -o 'win rate [0-9.]*%' $tmp/house_$h | grep -o '[0-9.]*')"; done
echo -e "$out"; rm -rf $tmp
