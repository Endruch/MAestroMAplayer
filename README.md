<p align="center"><img src="images/logo.png" width="140" alt="MAestro Player"></p>

<h1 align="center">MAestro Player</h1>

<p align="center"><b>Multiroom player cards for Music Assistant in Home Assistant: dashboard card, full-screen kiosk card and badge.</b></p>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5?style=for-the-badge&logo=homeassistantcommunitystore&logoColor=white" alt="HACS Custom"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2024.8%2B-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white" alt="Home Assistant 2024.8+">
  <a href="https://music-assistant.io"><img src="https://img.shields.io/badge/Music%20Assistant-required-6E56CF?style=for-the-badge" alt="Music Assistant"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Endruch/MAestroMAplayer?style=for-the-badge&color=C3B1D5" alt="License"></a>
</p>

MAestro Player is a Home Assistant integration with Lovelace cards for controlling Music Assistant players. It includes two cards and a badge:

- **MAestro Player**: a dashboard card with playback controls, queue management, library browsing, search, synchronized lyrics and multiroom grouping with per-room volume.
- **MAestro Kiosk**: a full-screen player card for a dedicated dashboard or a wall-mounted tablet in kiosk mode.
- **MAestro Player (badge)**: a compact player for the dashboard badge area that opens the full player in a popup.

The cards expose Music Assistant's 10-band equalizer with manual adjustment and genre-based automatic presets; automatic preset switching runs server-side and does not require an open dashboard. Amplifier or receiver power is controlled through Home Assistant entities. All communication with Music Assistant goes through the bundled integration; no tokens or direct connection are required. The cards are configured in the visual editor and support 15 color palettes with artwork-based backgrounds.

<p align="center"><img src="images/overview.webp" alt="MAestro Player card, MAestro Kiosk with Reel-to-reel and Cassette skins"></p>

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
4. Add the integration: **Settings → Devices & services → Add integration → MAestro Player**.

    [![Open your Home Assistant instance and start setting up MAestro Player.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=maestro_player)

5. Add the card **MAestro Player**, the card **MAestro Kiosk** or the badge **MAestro Player (badge)** to a dashboard.

## Card configuration

```yaml
type: custom:maestro-player-card
entity: media_player.living_room
power:
  entity: switch.amplifier
library:
  tabs: [favorites, recent, playlist, album, radio]
queue:
  mode: section
appearance:
  theme: blue_hour
  blur: 30
  overlay: auto
```

| Option | Default | Description |
|---|---|---|
| `entity` | **required** | Music Assistant `media_player` entity controlled by default. |
| `player.<item>` | `true` | Player element visibility. Items: `volume`, `mute`, `info`, `source_name`, `artist`, `seek`, `spectrum`, `time`, `previous`, `next`, `shuffle`, `repeat`, `favorite`. `spectrum` and `time` require `seek`. |
| `power.entity` | — | Entity controlled by the power button. Domains: `media_player`, `switch`, `input_boolean`, `light`, `fan`. |
| `power.enabled` | `true` if `power.entity` is set | Power button visibility. While the device is off, the player is blurred and only the power button is active. |
| `dsp.mode` | `button` | DSP panel placement. `hidden`: disabled. `button`: opens over the player. `section`: permanent block below the player. |
| `dsp.collapsible` | `true` | Section collapse arrow. Applies to `mode: section`. |
| `library.mode` | `button` | Library placement. Values as `dsp.mode`. |
| `library.collapsible` | `true` | Section collapse arrow. Applies to `mode: section`. |
| `library.tabs` | `favorites`, `recent`, `frequent`, `playlist`, `artist`, `album`, `track`, `radio` and all Music Assistant sources | Library tabs in display order. Values: `favorites`, `recent`, `frequent`, `playlist`, `artist`, `album`, `track`, `radio`, `podcast`, `audiobook`, `prov:<instance_id>`. If omitted, new Music Assistant sources are added automatically. |
| `library.limit` | `50` | Items loaded per library or history tab. Range: `5`–`500`. |
| `queue.mode` | `library` | Queue placement. `hidden`: disabled. `library`: Queue button inside the library. `section`: list below the player. |
| `queue.collapsible` | `true` | Section collapse arrow. Applies to `mode: section`. |
| `multiroom.enabled` | `true` | Multiroom button and panel. |
| `multiroom.players` | All Music Assistant players | Players available for grouping. The button is hidden while only one player is available. |
| `multiroom.sync_volume` | `true` | Main volume slider controls the whole group. `false`: main player only. |
| `multiroom.power` | — | Power entity per room, switched together with the room in the multiroom panel. Format: `player: power entity`. |
| `appearance.theme` | `pearl_linen` | Color palette. Values: `night_sage`, `velvet_lilac`, `blue_hour`, `dusty_rose`, `warm_taupe`, `milk_sage`, `lilac_mist`, `cloud_blue`, `peach_veil`, `rose_milk`, `deep_lagoon`, `plum_haze`, `apricot_dusk`, `pistachio_cream`, `pearl_linen`. |
| `appearance.artwork` | `true` | Current track artwork as the card background. `false`: plain palette background. |
| `appearance.blur` | `30` | Artwork blur strength. Range: `0` (sharp)–`100` (color wash). |
| `appearance.overlay` | `auto` | Artwork overlay. `auto`: opacity selected per artwork for text contrast. Number `0`–`1`: fixed opacity, `1` is solid palette color. |



## Kiosk card

<p align="center"><img src="images/kiosk-reel.jpg" width="49%" alt="MAestro Kiosk, Reel-to-reel skin"> <img src="images/kiosk-cassette.jpg" width="49%" alt="MAestro Kiosk, Cassette skin"></p>

`custom:maestro-kiosk` is a full-screen player for a dedicated dashboard or a wall-mounted tablet running in kiosk mode. It uses the same backend and Music Assistant connection as the player card and fills the whole screen with one layout.

Layout and controls:

- Skins: **Cassette** (track title, artist and music source on the cassette label, turning reels during playback) and **Reel-to-reel** (turning reels, tube display with title, artist and source, reel box shelf for the library, notepad playlist).
- Two VU meters, tape counter, seek bar with elapsed time and track length.
- Transport row: favorite, shuffle, previous, play/pause, next, repeat.
- Equalizer: DSP on/off, automatic preset by genre, preset selector and 10-band equalizer with preamp.
- Multiroom panel: room list with grouping, per-room volume and per-room power. With a single player or multiroom disabled, the left side shows the track info, library or playlist instead.
- Volume knob, mute and track info buttons.
- Right side: two sections, each holding one or more views (track info, library, playlist) switched with tabs.
- Power button for the amplifier or receiver.

Display modes:

- `panel`: the card is rendered inside the dashboard view. In a view of type **Panel (single card)** it fills the whole view.
- `fullscreen`: the card covers the Home Assistant header and sidebar. Holding the logo for 0.8 s shows or hides the Home Assistant interface. For administrators a settings button opens the card editor.

Orientation follows the screen shape by default and switches between landscape and portrait layouts when the tablet is rotated. It can also be fixed to one orientation.

Screensaver: after the configured inactivity time, the card shows a black screen with a clock, date, weather and the list of playing rooms. The screensaver does not start while music is playing. When it starts, the power entity is switched off. Touching the screen returns to the player.

```yaml
type: custom:maestro-kiosk
entity: media_player.living_room
mode: fullscreen
orientation: auto
right_top: [info]
right_bottom: [library, playlist]
power:
  entity: switch.amplifier
multiroom:
  players: [media_player.kitchen, media_player.bedroom]
screensaver: true
screensaver_timeout: 5
weather: weather.home
weather_show: [icon, temperature, condition, forecast]
```

| Option | Default | Description |
|---|---|---|
| `entity` | **required** | Music Assistant `media_player` entity controlled by default. |
| `skin` | `cassette` | Visual skin. Values: `cassette`, `reel`. |
| `mode` | `panel` | Display mode. `panel`: inside the dashboard view. `fullscreen`: covers the Home Assistant interface, toggled by holding the logo. Applies to the player and the screensaver. |
| `orientation` | `auto` | Layout orientation. `auto`: follows the screen shape. `portrait`, `landscape`: fixed. |
| `info` | `true` | Track info view (lyrics, artist, album and track descriptions). |
| `right_top` | `[info]` | Views in the top right section. Values: `info`, `library`, `playlist`. Several views are switched with tabs. Each view belongs to one section. |
| `right_bottom` | `[library, playlist]` | Views in the bottom right section. Values as `right_top`. |
| `left` | `info` | View shown on the left side in place of the room list when only one player is available or multiroom is disabled. Values as `right_top`. |
| `power.entity` | — | Entity controlled by the power button. Domains: `media_player`, `switch`, `input_boolean`, `light`, `fan`. While the device is off, the screensaver is shown and only power and rooms are active. |
| `library.tabs` | as player card | Library tabs in display order. Values as `library.tabs` of the player card. |
| `library.limit` | `50` | Items loaded per library or history tab. Range: `5`–`500`. |
| `multiroom.enabled` | `true` | Multiroom panel. |
| `multiroom.players` | All Music Assistant players | Players available for grouping. |
| `multiroom.sync_volume` | `true` | Volume knob controls the whole group. `false`: main player only. |
| `multiroom.power` | — | Power entity per room. Format: `player: power entity`. |
| `screensaver` | `true` | Screensaver with clock, weather and playing rooms. |
| `screensaver_timeout` | `5` | Minutes of inactivity before the screensaver starts. `0`: only when the player is switched off. |
| `screensaver_date` | `true` | Date under the clock. Time and date format follow the Home Assistant user profile. |
| `weather` | first `weather` entity | Weather entity for the screensaver. |
| `weather_show` | `[icon, temperature, condition]` | Weather details. Values: `icon`, `temperature`, `condition`, `high_low`, `humidity`, `wind`, `forecast` (5 days). |

## Badge configuration

```yaml
type: custom:maestro-player-badge
entity: media_player.living_room
power_entity: switch.amplifier
theme: blue_hour
```

| Option | Default | Description |
|---|---|---|
| `entity` | **required** | Music Assistant `media_player` entity. |
| `power_entity` | — | Entity controlled by the power button. Domains: `media_player`, `switch`, `input_boolean`, `light`, `fan`. |
| `show_next` | `true` | "Next" button. |
| `show_artist` | `true` | Artist line. |
| `show_seek` | `true` | Progress line. |
| `artwork` | `true` | Current track artwork as the badge background. |
| `theme` | `pearl_linen` | Color palette. Values as `appearance.theme`. |
| `popup` | `true` | Tap action. `true`: full player in a popup. `false`: Home Assistant more-info dialog. |
| `popup_dsp` | `true` | DSP as a section in the popup. |
| `popup_library` | `true` | Library as a section in the popup. |
| `popup_queue` | `true` | Queue as a section in the popup. |

## Support the project

<a href="https://buymeacoffee.com/migli"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
