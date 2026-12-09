# Overhaul attempt 2026-12-09 (UTC+8)
Research:
- Docs: api.battle.training/llms.txt, docs/controller-api.md, /api/rules s3.0.1, /api/meta (7d, 60k games).
- Meta: 2d2m field-weighted win 58.8% vs 3xMBT 49.2%; 2d2m vs 3xMBT 67.9%. Top 10 cup: 8 use 2 drones + 2 missiles.
- Engine: hill_locked needs lead > remaining possible points AND trailer's ammo*dmg potential < leader HP. Missile resupply at spawn 1 round/2s. Forest cuts sensor x0.85 per tile -> drones can't spot forest campers.
- Public bots cloned to ext/ (nakuya8110 rank 66 MIT, minglun-liu, maxdrive, maya-vanguard, chenchen, qingshan, jemy, pine-ridge, mdeg). Write-ups: github.com/stokacc989-lang/battle-training-bot README ("local clones lie", real scrimmages), xiaozhiops.hashnode.dev, github.com/gggghf/minglun-liu-tank.
Findings:
- cand_e (2d2m) losses are ~all hill_locked with both missiles alive and 6+ ammo unused (passive vs campers in forest).
- Per-map: 2d2m loses badly on forested-centre maps (cForest>=0.3), slightly better on open nature.
- My edits v8a..v8h (hunt enemy-held objectives, per-missile objective assignment, tight drone spotting, safe fields): all worse than cand_e locally.
Local N=30 (60 games/opp): see F_v7.txt F_cande.txt F_sw30.txt. Field avg excl self: v7 84.1, cand_e 71.1, sw30 77.5; h2h vs v7: cand_e 76.7, sw30 76.7.
Real scrimmages (lab bot cashmaker-lab = cand_e, same seed/opponent pairs): scrims.jsonl, scres.py.

## Result (2026-12-09 ~18:05 UTC+8)
- Real paired scrimmages (27 opponents x seed pairs, 54 games each, seeds 424242 city + 3528655151 forested nature):
  v8-dm (cand_e) 27/54 = 50.0% vs v7-halt40 21/54 = 38.9%; lab better in 10 pairs, worse in 4, equal 13. See results/scrim_results.txt.
- Local h2h v8-dm vs v7: 76.7% (60 games). Local clone field avg: v7 84.1 vs v8-dm 71.1 (clones are mostly weak public bots and v7-logic imitations).
- Decision: uploaded v8-dm (ver_8a55b466b69a) as the cashmaker cup version. v7 kept at experimental/v7-halt40.js.
