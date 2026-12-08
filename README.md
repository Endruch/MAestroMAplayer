<p align="center"><img src="docs/images/logo.png" width="140" alt="MAestro Player"></p>

<h1 align="center">MAestro Player</h1>

<p align="center"><b>A multiroom player for Music Assistant.</b></p>

**A multiroom player for Music Assistant.**

One card controls all Music Assistant players: it groups rooms, sets the volume of each one and shows what is playing in the other rooms. A separate power button turns your amplifier or receiver on and off.

![MAestro Player](docs/images/player.png)

### Player panels

- **Track info** — lyrics with the current line highlighted, artist and album descriptions.
- **DSP & equalizer** — Music Assistant's 10-band equalizer, preamp and ready-made presets.
- **Multiroom** — per-room volume, grouping rooms together and what is playing elsewhere.
- **Music library** — favorites, recently and most played, playlists, albums, artists, tracks and radio.

![Player panels](docs/images/player-panels.png)

## Installation

1. HACS → ⋮ → **Custom repositories** → add `https://github.com/Endruch/MAestroMAplayer`, category **Integration**.
2. Find **MAestro Player** in HACS and install it.
3. Restart Home Assistant.
4. **Settings → Devices & services → Add integration → MAestro Player.**

The card then appears in the card picker of any dashboard. No resources need to be added manually.

## Requirements

| Card | What it needs |
|---|---|
| **Player** | Music Assistant and its Home Assistant integration. |

## Support the project

If you enjoy MAestro Player, you can support its development — it helps the project grow and new cards to appear.

<a href="https://buymeacoffee.com/migli"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
