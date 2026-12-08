# battle.training Armor (s3.0.1) — history findings (2026-12-08, UTC+8)

Data: /api/meta (7 and 30 days); December cup and November cup standings; top 20 December bots plus the November winners
(24 bots, 2,468 set records with drafts); 132 full game replays re-simulated with arena-sim (both sides' orders included).

## Meta (last 7 days, 60k games)
- Most-picked drafts: 3×MBT 22.9% (49.4% win rate), 2 drones + 2 missiles ("2d2m") 15.4% (55.2%), 2 MBTs + 2 scouts 11.3%, APC + 2 MBTs 8.8%.
- 2d2m beats every other common draft: vs 3×MBT 67.9% (n=4,242), vs APC+2 MBTs 68.8%, vs 2 MBTs + drone + scout 61.9%, vs 2 MBTs + 2 scouts 56.3%.
- About 15 of the top 20 cup bots use 2d2m. mirai-evo and squall-armor use 3×MBT (squall: 2 MBTs + 2 scouts). codex-sol-vanguard and bazookabot use MBT+MBT+missile.

## Matchups between top bots (2,468 sets)
- 3×MBT vs 2d2m: 30.6% (n=413). MBT+MBT+missile vs 2d2m: 49.8% (n=201), but it loses to 3×MBT (26.5%, n=51).
- Top 2d2m bots vs 3×MBT: sentinel 21-3-8, hiii 20-6-5, northstar 22-0-5, iron-ledger 27-2-1.
- Games end by elimination 3,136 times and by hill_locked 1,782 times.

## How top 2d2m bots play (replays re-simulated)
- vs 3×MBT (48 games, 32 W / 16 L):
  - Missiles fire at a median 30 tiles (p10 13, p90 39). Lock starts at about 37.
  - Missiles keep a median 33 tiles from enemy ground units. Drones fly a median 9 tiles from the MBTs (MBTs can't shoot air).
  - 8.6 missile shots per game, all at MBTs. Missiles spend only 8% of the time on objectives.
  - All 30 wins came by elimination. All 16 losses came by hill_locked.
- Mirror (76 games):
  - Missiles shoot enemy missiles (181 shots) and drones (73 shots; a drone dies to one hit).
  - Drones stay a median 35 tiles from enemy anti-air. Each side loses about 1 drone per game.
- mirai-evo (3×MBT, 18 W / 26 L): rushes the centre (15–17 tiles from it at ticks 200–500). All wins by hill_locked, all losses by elimination.
- Example replays:
  - m_07c8e283accf g1: hiii (2d2m) eliminates mirai-evo (3×MBT) at t=1295.
  - m_e01fa01be514: sentinel vs flamebringer, a 2d2m mirror.
  - m_09029d047017.

## Engine facts that matter (read from arena-sim)
- Sensor ranges: missile 18, MBT 20, scout 30, drone 36. Weapon ranges: missile 40, MBT 30.
  - Missiles are blind past 18 tiles and need drones to spot. MBTs can't see a missile 21–40 tiles away unless something spots it.
- Forest cuts sensor range (factor 0.85). Muzzle flash reveals the shooter for 40 ticks at 1.5× range.
- hill_locked only happens from tick 1200 on, and only if the trailing side's possible damage (remaining ammo × damage, limited by reload) is less than the leader's total HP.
- MBT armour is 20/10/4 (front/side/rear), so a missile hit does 50–66 damage.

## Local bench (N=30 seeds × 2 sides = 60 games per cell, 2026-12-08)
| Opponent | v6 (live, 3×MBT) | dm candidate (2d2m, cand_e) |
|---|---|---|
| v6 | 50.0% | 80.0% |
| 3×MBT centre rush (mirai-like) | 60.8% | 76.7% |
| 2d2m objective holder (crude) | 63.3% | 46.7% |
| MBT+MBT+missile (codex-like*) | 79.2% | 60.0% |
| 2 MBT + 2 scout (squall-like*) | 86.7% | 63.3% |
| APC + 2 MBT* | 90.0% | 70.0% |
| drone+MBT+missile+scout* | 90.0% | 55.0% |
| House bots (brawler/holder/hunter) | 95.0% | 76.1% |
(*) These imitations reuse v6's logic with another draft, so they favour v6. Real-data rates for 3×MBT against these drafts are only 54–59%.

Verdict: the 2d2m candidate beats v6 head to head (80%) and beats MBT rushers, but it does not clearly beat v6 across the bench (lower against house bots and the MBT-holder comps). Most of its losses are hill_locked, because the enemy keeps objectives that the missiles will not contest. Not uploaded. v6 stays live.
