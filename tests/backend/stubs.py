import importlib
import logging
import sys
import types
from pathlib import Path

sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parents[2] / "custom_components"
PKG = "maestro_player"


def _module(name, **attrs):
    mod = sys.modules.get(name)
    if mod is None:
        mod = types.ModuleType(name)
        mod.__path__ = []
        sys.modules[name] = mod
    mod.__dict__.update(attrs)
    parent, _, child = name.rpartition(".")
    if parent:
        setattr(_module(parent), child, mod)
    return mod


class HomeAssistantError(Exception):
    pass


class Unauthorized(HomeAssistantError):
    def __init__(self, entity_id=None, **_kw):
        super().__init__(f"Unauthorized: {entity_id}")
        self.entity_id = entity_id


class Marker:
    def __init__(self, *args, **kwargs):
        self.args = args
        self.kwargs = kwargs


class Store:
    def __init__(self, hass, version, key):
        self.hass = hass
        self.key = key

    async def async_load(self):
        return self.hass.storage.get(self.key)

    def async_delay_save(self, data, delay=0):
        self.hass.storage[self.key] = data()
        self.hass.saves += 1


def async_track_state_change_event(hass, entity_ids, action):
    entry = (tuple(entity_ids), action)
    hass.trackers.append(entry)

    def unsub():
        if entry in hass.trackers:
            hass.trackers.remove(entry)

    return unsub


def async_dispatcher_connect(hass, signal, target):
    entry = (signal, target)
    hass.dispatchers.append(entry)

    def unsub():
        if entry in hass.dispatchers:
            hass.dispatchers.remove(entry)

    return unsub


class EventType:
    QUEUE_ITEMS_UPDATED = "queue_items_updated"
    QUEUE_UPDATED = "queue_updated"
    MEDIA_ITEM_ADDED = "media_item_added"
    MEDIA_ITEM_UPDATED = "media_item_updated"
    MEDIA_ITEM_DELETED = "media_item_deleted"
    FAVORITE_UPDATED = "favorite_updated"


def install():
    if "homeassistant.exceptions" in sys.modules:
        return
    passthrough = lambda *_a, **_k: (lambda fn: fn)
    _module("voluptuous", Required=Marker, Optional=Marker, Exclusive=Marker, In=Marker, Any=Marker)
    _module(
        "homeassistant.components.websocket_api",
        websocket_command=passthrough,
        async_response=lambda fn: fn,
        async_register_command=lambda *_a, **_k: None,
        event_message=lambda msg_id, data: {"id": msg_id, "type": "event", "event": data},
        ERR_UNAUTHORIZED="unauthorized",
        ActiveConnection=object,
    )
    _module("homeassistant.auth.permissions.const", POLICY_CONTROL="control", POLICY_READ="read")
    _module("homeassistant.core", HomeAssistant=object, Event=object, callback=lambda fn: fn)
    _module("homeassistant.exceptions", HomeAssistantError=HomeAssistantError, Unauthorized=Unauthorized)
    _module("homeassistant.helpers.config_validation", entity_id=str, empty_config_schema=lambda _d: None)
    _module("homeassistant.helpers.entity_registry", async_get=lambda hass: hass.registry)
    _module("homeassistant.helpers.event", async_track_state_change_event=async_track_state_change_event)
    _module("homeassistant.helpers.storage", Store=Store)
    _module("homeassistant.helpers.dispatcher", async_dispatcher_connect=async_dispatcher_connect)
    _module("homeassistant.config_entries", SIGNAL_CONFIG_ENTRY_CHANGED="config_entry_changed")
    _module("music_assistant_models.enums", EventType=EventType)


def load(name):
    install()
    if PKG not in sys.modules:
        pkg = types.ModuleType(PKG)
        pkg.__path__ = [str(ROOT / PKG)]
        sys.modules[PKG] = pkg
    logging.getLogger(PKG).setLevel(logging.CRITICAL)
    return importlib.import_module(f"{PKG}.{name}")
