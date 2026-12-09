<p align="center"><img src="docs/images/logo.png" width="140" alt="MAestro Player"></p>

<h1 align="center">MAestro Player</h1>

<p align="center"><b>A multiroom player card for Music Assistant in Home Assistant.</b></p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5?style=for-the-badge&logo=homeassistantcommunitystore&logoColor=white" alt="HACS Custom"></a>
  <a href="https://github.com/Endruch/MAestroMAplayer/releases"><img src="https://img.shields.io/github/v/release/Endruch/MAestroMAplayer?style=for-the-badge&color=A8B9AF" alt="Release"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2024.8%2B-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white" alt="Home Assistant 2024.8+">
  <a href="https://music-assistant.io"><img src="https://img.shields.io/badge/Music%20Assistant-required-6E56CF?style=for-the-badge" alt="Music Assistant"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Endruch/MAestroMAplayer?style=for-the-badge&color=C3B1D5" alt="License"></a>
</p>

<p align="center"><img src="docs/images/player.png" alt="MAestro Player"></p>

MAestro Player is one card that controls every Music Assistant player in your home. It plays and queues music from your library, groups rooms and sets the volume of each one, shows lyrics and the track waveform, runs Music Assistant's 10-band equalizer with automatic presets by genre, and turns your amplifier or receiver on and off. A compact badge version fits into the dashboard header.

Everything is configured in the visual card editor, no YAML required. No dashboard resources need to be added by hand: the integration loads the card for you.

## Contents

- [Installation](#installation)
- [Features](#features)
  - [Player](#player)
  - [Waveform and progress](#waveform-and-progress)
  - [Track info and lyrics](#track-info-and-lyrics)
  - [DSP and equalizer](#dsp-and-equalizer)
  - [Multiroom](#multiroom)
  - [Music library](#music-library)
  - [Search](#search)
  - [Queue](#queue)
  - [Power button](#power-button)
  - [Color palettes](#color-palettes)
  - [Badge](#badge)
  - [Card editor](#card-editor)
- [YAML configuration](#yaml-configuration)
- [Support the project](#support-the-project)

## Installation

### Requirements

- Home Assistant 2024.8 or newer
- [Music Assistant](https://music-assistant.io) and its Home Assistant integration
- [HACS](https://hacs.xyz)

### Install from HACS

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Endruch&repository=MAestroMAplayer&category=integration)

1. Click the button above, or open **HACS → ⋮ → Custom repositories**, add `https://github.com/Endruch/MAestroMAplayer` and pick the category **Integration**.
2. Find **MAestro Player** in HACS and click **Download**.
3. Restart Home Assistant.
4. Add the integration:

   [![Open your Home Assistant instance and start setting up MAestro Player.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=maestro_player)

   or go to **Settings → Devices & services → Add integration → MAestro Player**. There is nothing to fill in.

5. Open any dashboard, click **Add card** and pick **MAestro Player**, or **Add badge** and pick **MAestro Player (badge)**.

The integration also lets every Home Assistant user, not only administrators, change the player's DSP settings.

## Features

### Player

<p align="center"><img src="docs/images/player.png" width="520" alt="Player"></p>

- Artwork as a blurred background with an adjustable overlay, or a clean card in the selected palette.
- Play, pause, previous, next, shuffle and repeat (all or one track).
- Volume slider with mute. When rooms are grouped, the main slider moves the whole group.
- Favorite button that adds or removes the current track from Music Assistant favorites.
- The name of the music source the track comes from.
- A hint when music is playing in other rooms.

| Setting | Where in the editor |
|---|---|
| Default player | Top of the editor |
| "Previous" button, DSP button, Library button, Queue button, music source name | **Buttons & elements** |
| Artwork as background, artwork blur, overlay | **Appearance** |

### Waveform and progress

<p align="center"><img src="docs/images/waveform.png" width="486" alt="Waveform"></p>

The progress bar shows the real waveform of the playing track. Tap or drag anywhere on it to seek. Radio streams show a live progress line instead.

### Track info and lyrics

<p align="center"><img src="docs/images/info.png" width="520" alt="Track info"></p>

The info button opens the lyrics of the current track with the current line highlighted, plus descriptions of the artist, the album and the track when Music Assistant has them.

### DSP and equalizer

<p align="center"><img src="docs/images/dsp.png" width="520" alt="DSP and equalizer"></p>

- Music Assistant's 10-band equalizer with preamp, right in the card.
- Ready-made presets: Flat, Classical, Club, Dance, Full Bass, Full Bass & Treble, Full Treble, Laptop / Headphones, Large Hall, Live, Party and more.
- **Auto** picks the preset from the genre of every track as it starts.
- When rooms are grouped, the equalizer is applied to the whole group.
- Turn DSP on or off with one switch, or reset it to flat.

| Setting | Where in the editor |
|---|---|
| Show the DSP button | **Buttons & elements → DSP button** |
| Show DSP under the player instead of behind a button | **Sections under the player → DSP** |

### Multiroom

<p align="center"><img src="docs/images/multiroom.png" width="520" alt="Multiroom"></p>

- Group and ungroup rooms with one tap.
- Volume of every room, and what is playing in rooms that are not grouped.
- Tap a room name to control that room from the same card. The choice is remembered on each device.
- A power entity for every room, so a room's amplifier switches on when it joins the group.
- Music Assistant syncs only players of the same type (for example AirPlay with AirPlay). The card tells you when two players can't be grouped.

| Setting | Where in the editor |
|---|---|
| Multiroom button | **Multiroom → Multiroom button** |
| Players you can group with (empty = all Music Assistant players) | **Multiroom** |
| Main volume moves the whole group | **Multiroom** |
| Power entity of each room | **Multiroom → Power: room name** |

### Music library

<p align="center"><img src="docs/images/library.png" width="520" alt="Music library"></p>

- Tabs for favorites, recently played, most played, playlists, artists, albums, tracks, radio, podcasts and audiobooks.
- Tabs for Music Assistant sources (local files, streaming services and so on), with folder browsing.
- Play now, play next, add to the end of the queue, or play and queue a whole folder.

| Setting | Where in the editor |
|---|---|
| Show the library button | **Buttons & elements → Library button** |
| Show the library under the player | **Sections under the player → Library** |
| Tabs and their order | **Sources → Tabs** |
| Items per tab | **Sources → Items per tab** |
| Add all Music Assistant sources automatically | **Sources** |

### Search

<p align="center"><img src="docs/images/search.png" width="520" alt="Search"></p>

Search the whole Music Assistant library and every connected source from the library panel. Results can be filtered by source, played right away or added to the queue. The selected sources are remembered on each device.

### Queue

<p align="center"><img src="docs/images/queue.png" width="520" alt="Queue"></p>

See what plays next, drag tracks to reorder them, remove them, mark them as favorites or jump to any track.

| Setting | Where in the editor |
|---|---|
| Show the queue button | **Buttons & elements → Queue button** |
| Show a 5-row queue under the player | **Sections under the player → Queue** |

### Power button

<p align="center"><img src="docs/images/power.png" width="520" alt="Power button"></p>

A power button for your amplifier or receiver. It works with a `media_player`, `switch`, `input_boolean` or `light` entity. While the power entity is off, the player is blurred and only the power button works.

| Setting | Where in the editor |
|---|---|
| Power button | Top of the editor |
| Entity for the power button | Appears after the power button is turned on |

### Color palettes

<p align="center"><img src="docs/images/themes.png" alt="Color palettes"></p>

Fifteen palettes, ten dark and five light, shared by all MAestro cards: Night Sage, Velvet Lilac, Blue Hour, Dusty Rose, Warm Taupe, Milk Sage, Lilac Mist, Cloud Blue, Peach Veil, Rose Milk, Deep Lagoon, Plum Haze, Apricot Dusk, Pistachio Cream and Pearl Linen.

Every button icon can be replaced with your own image in **Custom icons**.

### Badge

<p align="center"><img src="docs/images/badge.png" width="274" alt="Badge"></p>

A tiny pill player for the dashboard header: artwork, title, artist, a progress line, play/pause and next. Tap it to open the full player in a popup, with the DSP, library and queue sections right under the player.

<p align="center"><img src="docs/images/badge-popup.png" width="420" alt="Badge popup player"></p>

| Setting | Description |
|---|---|
| Music Assistant player | The player the badge controls |
| Receiver power | Optional power entity |
| "Next" button, artist line, progress line, artwork background | On by default |
| Color palette | Any of the 15 palettes |
| Player on tap | Which sections the popup shows: DSP, library, queue |

### Card editor

<p align="center"><img src="docs/images/editor.png" width="640" alt="Card editor"></p>

Every option of the card is in the visual editor, grouped into **Buttons & elements**, **Sections under the player**, **Appearance**, **Sources**, **Multiroom** and **Custom icons**.

## YAML configuration

The visual editor writes this YAML for you. You only need it if you prefer to edit cards by hand.

### Card

Minimal:

```yaml
type: custom:maestro-player-card
entity: media_player.living_room
```

Full example:

```yaml
type: custom:maestro-player-card
entity: media_player.living_room
show_power: true
power_entity: switch.amplifier
show_previous: true
show_eq: true
show_source: true
show_queue: true
show_source_name: true
dsp_inline: false
library_inline: false
queue_inline: false
theme: night_sage
artwork: true
blur: 2
shade_top: 0.25
shade_bottom: 0.6
source_tabs:
  - favorites
  - recent
  - frequent
  - playlist
  - artist
  - album
  - track
  - radio
library_limit: 50
provider_tabs: true
show_multiroom: true
players:
  - media_player.kitchen
  - media_player.bedroom
sync_group_volume: true
power_entities:
  media_player.kitchen: switch.kitchen_amplifier
  media_player.bedroom: media_player.bedroom_receiver
icons:
  play: /local/ma-player/play.svg
  pause: /local/ma-player/pause.svg
```

| Option | Type | Default | Description |
|---|---|---|---|
| `entity` | entity | **required** | Music Assistant `media_player` the card controls by default |
| `show_power` | boolean | `false` | Show the power button |
| `power_entity` | entity | | `media_player`, `switch`, `input_boolean` or `light` behind the power button |
| `show_previous` | boolean | `true` | "Previous" button |
| `show_eq` | boolean | `true` | DSP button |
| `show_source` | boolean | `true` | Library button |
| `show_queue` | boolean | `true` | Queue button |
| `show_source_name` | boolean | `true` | Name of the music source under the title |
| `show_info` | boolean | `true` | Track info and lyrics button |
| `show_spectrum` | boolean | `true` | Waveform in the progress bar |
| `dsp_inline` | boolean | `false` | DSP panel always shown under the player |
| `library_inline` | boolean | `false` | Library always shown under the player |
| `queue_inline` | boolean | `false` | 5-row queue always shown under the player |
| `theme` | string | `pearl_linen` | Color palette, see the list below |
| `artwork` | boolean | `true` | Artwork as the card background |
| `blur` | number | `2` | Artwork blur in px, 0 to 40 |
| `shade_top` | number | `0.3` light, `0.25` dark | Overlay at the top of the card, 0 to 1 |
| `shade_bottom` | number | `0.6` | Overlay at the bottom of the card, 0 to 1 |
| `source_tabs` | list | see example | Library tabs in order. Music Assistant sources are added as `prov:<instance_id>` |
| `library_limit` | number | `50` | Items per tab, 5 to 500 |
| `provider_tabs` | boolean | `true` | Add all Music Assistant sources as tabs while `source_tabs` is not set |
| `show_multiroom` | boolean | `true` | Multiroom button and panel |
| `players` | list | all | Players you can group with |
| `sync_group_volume` | boolean | `true` | The main volume slider moves the whole group |
| `power_entities` | map | | Power entity of each room, `player: power entity` |
| `icons` | map | | Custom icons, `key: image path` |

Library tab values: `favorites`, `recent`, `frequent`, `playlist`, `artist`, `album`, `track`, `radio`, `podcast`, `audiobook`.

Palette values: `night_sage`, `velvet_lilac`, `blue_hour`, `dusty_rose`, `warm_taupe`, `milk_sage`, `lilac_mist`, `cloud_blue`, `peach_veil`, `rose_milk`, `deep_lagoon`, `plum_haze`, `apricot_dusk`, `pistachio_cream`, `pearl_linen`.

Icon keys: `queue`, `info`, `play`, `pause`, `next`, `previous`, `shuffle`, `repeat`, `repeat_one`, `volume`, `mute`, `multiroom`, `source`, `dsp`, `power`.

### Badge

```yaml
type: custom:maestro-player-badge
entity: media_player.living_room
power_entity: switch.amplifier
show_next: true
show_artist: true
show_seek: true
artwork: true
theme: night_sage
popup_dsp: true
popup_library: true
popup_queue: true
```

| Option | Type | Default | Description |
|---|---|---|---|
| `entity` | entity | **required** | Music Assistant `media_player` |
| `power_entity` | entity | | Optional power entity |
| `show_next` | boolean | `true` | "Next" button |
| `show_artist` | boolean | `true` | Artist line |
| `show_seek` | boolean | `true` | Progress line |
| `artwork` | boolean | `true` | Artwork as the background |
| `theme` | string | `pearl_linen` | Color palette |
| `popup_dsp` | boolean | `true` | DSP in the popup player |
| `popup_library` | boolean | `true` | Library in the popup player |
| `popup_queue` | boolean | `true` | Queue in the popup player |

## Support the project

If you enjoy MAestro Player, you can support its development. It helps the project grow and new cards appear.

<a href="https://buymeacoffee.com/migli"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
