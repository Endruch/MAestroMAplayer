<p align="center"><img src="docs/images/logo.png" width="140" alt="MAestro Player"></p>

<h1 align="center">MAestro Player</h1>

<p align="center"><b>Multiroom player card for Music Assistant in Home Assistant.</b></p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5?style=for-the-badge&logo=homeassistantcommunitystore&logoColor=white" alt="HACS Custom"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2024.8%2B-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white" alt="Home Assistant 2024.8+">
  <a href="https://music-assistant.io"><img src="https://img.shields.io/badge/Music%20Assistant-required-6E56CF?style=for-the-badge" alt="Music Assistant"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Endruch/MAestroMAplayer?style=for-the-badge&color=C3B1D5" alt="License"></a>
</p>

<p align="center"><img src="docs/images/badge-popup.png" width="460" alt="MAestro Player"></p>

Lovelace card for Music Assistant players: playback, queue, library, search, multiroom grouping with per-room volume, lyrics, Music Assistant 10-band equalizer with genre-based presets, amplifier power control. A compact badge variant is provided for the dashboard header.

## Contents

- [Installation](#installation)
- [Features](#features)
- [Limitations](#limitations)
- [Configuration reference](#configuration-reference)
- [Support the project](#support-the-project)

## Installation

### Requirements

- Home Assistant 2024.8 or newer
- [Music Assistant](https://music-assistant.io) and its Home Assistant integration
- [HACS](https://hacs.xyz)

### Install from HACS

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Endruch&repository=MAestroMAplayer&category=integration)

1. Open **HACS → ⋮ → Custom repositories**, add `https://github.com/Endruch/MAestroMAplayer`, category **Integration**.
2. Download **MAestro Player**.
3. Restart Home Assistant.
4. Add the integration:

   [![Open your Home Assistant instance and start setting up MAestro Player.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=maestro_player)

   or **Settings → Devices & services → Add integration → MAestro Player**. The config flow has no fields.

5. Add the card **MAestro Player** or the badge **MAestro Player (badge)** to a dashboard.

The integration registers the frontend resources. Manual resource entries are not required.

## Features

### Player

<p align="center"><img src="docs/images/player.png" width="520" alt="Player"></p>

- Artwork background with blur and overlay, or a solid palette background.
- Play, pause, previous, next, shuffle, repeat all, repeat one.
- Volume with mute. With grouped rooms the main slider controls the group.
- Music Assistant favorite toggle for the current track.
- Music source name of the current track.
- Indicator for playback in other rooms.

### Track info and lyrics

<p align="center"><img src="docs/images/info.png" width="520" alt="Track info"></p>

Synchronized lyrics with the current line highlighted. Artist, album and track descriptions when provided by Music Assistant.

### DSP and equalizer

<p align="center"><img src="docs/images/dsp.png" width="520" alt="DSP and equalizer"></p>

- Music Assistant 10-band equalizer with preamp.
- Built-in presets, manual adjustment, and **Auto** mode that selects a preset from the genre of each track.
- With grouped rooms the settings apply to every group member.
- DSP on/off and reset to flat.

### Multiroom

<p align="center"><img src="docs/images/multiroom.png" width="520" alt="Multiroom"></p>

- Group and ungroup rooms.
- Per-room volume and now-playing state for ungrouped rooms.
- Room selection for control from the same card, stored per device.
- Per-room power entity, switched on when the room joins the group.

### Music library and search

<p align="center"><img src="docs/images/library.png" width="520" alt="Music library"></p>

- Tabs: favorites, recently played, most played, playlists, artists, albums, tracks, radio, podcasts, audiobooks.
- Music Assistant source tabs with folder browsing.
- Play now, play next, add to queue end, play or queue a folder.

<p align="center"><img src="docs/images/search.png" width="520" alt="Search"></p>

Search across the Music Assistant library and all connected sources, with a source filter stored per device.

### Queue

<p align="center"><img src="docs/images/queue.png" width="520" alt="Queue"></p>

Upcoming tracks with reorder by drag, remove, favorite and jump to track.

### Power control

<p align="center"><img src="docs/images/power.png" width="520" alt="Power button"></p>

Power control for an amplifier or receiver. Supported domains: `media_player`, `switch`, `input_boolean`, `light`, `fan`.

Power off applies to the selected player only. The player is removed from its multiroom group, or paused if ungrouped, then the power entity is switched off. Other group members continue playing.

While the power entity is off, the card is blurred. The power button and the multiroom button remain active.

### Color palettes

<p align="center"><img src="docs/images/themes.png" alt="Color palettes"></p>

Fifteen palettes, eight dark and seven light, shared by all MAestro cards. Identifiers are listed in the [configuration reference](#card).

### Badge

<p align="center"><img src="docs/images/badge.png" width="274" alt="Badge"></p>

Compact header player: artwork, title, artist, progress line, play/pause, next. Tap opens the full player in a popup with the DSP, library and queue sections.

## Limitations

- Music Assistant groups only players of the same type, for example AirPlay with AirPlay. The card reports players that cannot be grouped.
- DSP settings do not require administrator access. The user must have control permission for every affected player.
- `library_limit` applies to library and history tabs. Favorites use a fixed 25 items per media type. Source browsing is capped at 500 items.
- The editor **Overlay** control sets `shade_top` and `shade_bottom` to one value. `show_info` and separate `shade_top` / `shade_bottom` values are YAML only.

## Configuration reference

All options except those listed under [Limitations](#limitations) are available in the visual card editor.

### Card

```yaml
type: custom:maestro-player-card
entity: media_player.living_room
```

| Option | Type | Default | Description |
|---|---|---|---|
| `entity` | entity | **required** | Music Assistant `media_player` the card controls by default |
| `show_power` | boolean | `true` if `power_entity` is set | Power button. Without `power_entity` no button is shown |
| `power_entity` | entity | | `media_player`, `switch`, `input_boolean`, `light` or `fan` behind the power button |
| `show_previous` | boolean | `true` | "Previous" button |
| `show_eq` | boolean | `true` | DSP button |
| `show_source` | boolean | `true` | Library button |
| `show_queue` | boolean | `true` | Queue button |
| `show_source_name` | boolean | `true` | Music source name under the title |
| `show_info` | boolean | `true` | Track info and lyrics button |
| `dsp_inline` | boolean | `false` | DSP panel shown under the player |
| `library_inline` | boolean | `false` | Library shown under the player |
| `queue_inline` | boolean | `false` | 5-row queue shown under the player |
| `theme` | string | `pearl_linen` | Color palette |
| `artwork` | boolean | `true` | Artwork as the card background |
| `blur` | number | `2` | Artwork blur in px, 0 to 40 |
| `shade_top` | number | `0.3` light, `0.25` dark | Overlay at the top of the card, 0 to 1 |
| `shade_bottom` | number | `0.6` | Overlay at the bottom of the card, 0 to 1 |
| `source_tabs` | list | all except `podcast`, `audiobook` | Library tabs in order. Music Assistant sources are added as `prov:<instance_id>` |
| `library_limit` | number | `50` | Items per request for library and history tabs, 5 to 500 |
| `provider_tabs` | boolean | `true` | Add all Music Assistant sources as tabs while `source_tabs` is not set |
| `show_multiroom` | boolean | `true` | Multiroom button and panel |
| `players` | list | all | Players available for grouping |
| `sync_group_volume` | boolean | `true` | Main volume slider controls the group |
| `power_entities` | map | | Power entity per room, `player: power entity` |
| `icons` | map | | Custom icons, `key: image path` |

Library tab values: `favorites`, `recent`, `frequent`, `playlist`, `artist`, `album`, `track`, `radio`, `podcast`, `audiobook`.

Palette values: `night_sage`, `velvet_lilac`, `blue_hour`, `dusty_rose`, `warm_taupe`, `milk_sage`, `lilac_mist`, `cloud_blue`, `peach_veil`, `rose_milk`, `deep_lagoon`, `plum_haze`, `apricot_dusk`, `pistachio_cream`, `pearl_linen`.

Icon keys: `queue`, `info`, `play`, `pause`, `next`, `previous`, `shuffle`, `repeat`, `repeat_one`, `volume`, `mute`, `multiroom`, `source`, `dsp`, `power`.

### Badge

```yaml
type: custom:maestro-player-badge
entity: media_player.living_room
```

| Option | Type | Default | Description |
|---|---|---|---|
| `entity` | entity | **required** | Music Assistant `media_player` |
| `power_entity` | entity | | Power entity |
| `show_next` | boolean | `true` | "Next" button |
| `show_artist` | boolean | `true` | Artist line |
| `show_seek` | boolean | `true` | Progress line |
| `artwork` | boolean | `true` | Artwork as the background |
| `theme` | string | `pearl_linen` | Color palette |
| `popup_dsp` | boolean | `true` | DSP in the popup player |
| `popup_library` | boolean | `true` | Library in the popup player |
| `popup_queue` | boolean | `true` | Queue in the popup player |

## Support the project

<a href="https://buymeacoffee.com/migli"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
