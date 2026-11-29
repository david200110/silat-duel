# Silat Duel

[![Silat Duel](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
[![Rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/david200110/silat-duel/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
[![Reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/david200110/silat-duel/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)

A two-player pencak silat fighting game for the
[best two-player fighting game bounty](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200).
Two original fighters — **Bara**, the Red Striker, and **Bayu**, the Wind Kicker —
duel at dusk in an Indonesian village alun-alun, under the temple and the torches.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). Two players, one keyboard:

| | Player 1 — Bara | Player 2 — Bayu |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Crouch | S | ↓ |
| Block | hold A (away from opponent) | hold ← (away from opponent) |
| Light attack | F | , |
| Heavy attack | G | . |
| Special (50 meter) | H | / |

Mouse: click the menu buttons (Start, How to Play, Rematch). `P` pauses,
`M` mutes, `Enter` starts and rematches.

## The fight

- **Best of 3 rounds**, 60-second clock; a round ends by KO or by more health
  when time runs out.
- **Light / heavy / special** attacks with different reach, speed, damage and
  recovery; a low crouch kick and a jumping kick; blocking (hold away) stops
  the damage but not the chip.
- **Meter** builds as you land and take hits. At 50 meter your special is
  ready: Bara's *Pukulan Api* (Flame Fist) and Bayu's *Tendangan Angin*
  (Wind Kick), long lunging strikes.
- **Feel**: hitstop freezes the frame on every landed blow, sparks fly, the
  screen shakes on heavies, and a gong sounds on the KO.
- **Original art and sound**: every sprite is drawn in code on a canvas
  (no borrowed assets), and every sound — struck-metal hits, the round gong,
  the gamelan-inspired pentatonic loop — is synthesized live with WebAudio.

## Structure

```
game/
  index.html        the page: a full-screen canvas
  src/
    main.js         boot, the fixed-step loop, screens, menus
    config.js       stage size, physics, move data
    fighters.js     Bara and Bayu: state machine and combat rules
    match.js        rounds, timer, hitstop, shake, sparks, KO flow
    input.js        two-player keyboard + mouse
    render.js       fighters, HUD, banners, menus
    arena.js        the dusk alun-alun: temple, banyan, torches, batik
    audio.js        WebAudio: hits, gong, gamelan loop
    shots.js        deterministic scenes for the screenshots
    random.js       seeded RNG
```

Screenshot scenes are staged with `?shot=start|fight|special|winner&seed=N`
(see `shots.json`).

## Hand-in

`main.ts` (Node, standard library only) copies `game/` and `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see `LICENSE`.
