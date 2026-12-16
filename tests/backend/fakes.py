import asyncio
from types import SimpleNamespace


class State:
    def __init__(self, entity_id, state="idle", **attributes):
        self.entity_id = entity_id
        self.state = state
        self.attributes = attributes


class States:
    def __init__(self):
        self.data = {}

    def get(self, entity_id):
        return self.data.get(entity_id)


class Registry:
    def __init__(self):
        self.entries = {}

    @property
    def entities(self):
        return self.entries

    def async_get(self, entity_id):
        return self.entries.get(entity_id)


class ConfigEntries:
    def __init__(self):
        self.entries = {}

    def async_get_entry(self, entry_id):
        return self.entries.get(entry_id)

    def async_entries(self, domain):
        return [e for e in self.entries.values() if e.domain == domain]


class Services:
    def __init__(self, hass):
        self.hass = hass
        self.calls = []
        self.handler = None

    async def async_call(self, domain, service, data, blocking=False):
        self.calls.append((domain, service, dict(data)))
        if self.handler:
            self.handler(domain, service, data)
        await asyncio.sleep(0)

    def named(self, service):
        return [c[2] for c in self.calls if c[1] == service]


class Http:
    def __init__(self):
        self.paths = []

    async def async_register_static_paths(self, configs):
        self.paths.extend(configs)


class Resources:
    def __init__(self, items=(), fail=None):
        self.items = [dict(item) for item in items]
        self.fail = fail
        self.next_id = 100

    async def async_get_info(self):
        return {"resources": len(self.items)}

    def async_items(self):
        return list(self.items)

    async def async_delete_item(self, item_id):
        self.items = [item for item in self.items if item["id"] != item_id]

    async def async_create_item(self, data):
        if self.fail:
            raise self.fail
        self.next_id += 1
        self.items.append({"id": str(self.next_id), **data})

    def urls(self):
        return [item["url"] for item in self.items]


class Hass:
    def __init__(self):
        self.states = States()
        self.data = {}
        self.storage = {}
        self.saves = 0
        self.trackers = []
        self.dispatchers = []
        self.registry = Registry()
        self.config_entries = ConfigEntries()
        self.services = Services(self)
        self.http = Http()
        self.extra_js = []

    @property
    def loop(self):
        return asyncio.get_running_loop()

    async def async_add_executor_job(self, func, *args):
        return func(*args)

    def async_create_task(self, coro):
        return asyncio.get_running_loop().create_task(coro)

    def add_entry(self, mass, entry_id="ma"):
        self.config_entries.entries[entry_id] = SimpleNamespace(
            entry_id=entry_id, domain="music_assistant", runtime_data=SimpleNamespace(mass=mass)
        )

    def entry_changed(self, entry_id="ma"):
        entry = self.config_entries.entries.get(entry_id) or SimpleNamespace(entry_id=entry_id, domain="music_assistant")
        for signal, target in list(self.dispatchers):
            if signal == "config_entry_changed":
                target("updated", entry)

    def add_player(self, entity_id, state="idle", entry_id="ma", platform="music_assistant", **attrs):
        uid = "uid_" + entity_id.split(".", 1)[1]
        self.registry.entries[entity_id] = SimpleNamespace(
            entity_id=entity_id, platform=platform, config_entry_id=entry_id, unique_id=uid, hidden_by=None, disabled_by=None
        )
        attrs.setdefault("friendly_name", entity_id.split(".", 1)[1].replace("_", " ").title())
        attrs.setdefault("group_members", [entity_id])
        self.states.data[entity_id] = State(entity_id, state, **attrs)
        return uid

    def update(self, entity_id, state=None, **attrs):
        old = self.states.data[entity_id]
        new = State(entity_id, old.state if state is None else state, **{**old.attributes, **attrs})
        self.states.data[entity_id] = new
        event = SimpleNamespace(data={"entity_id": entity_id, "old_state": old, "new_state": new})
        for ids, action in list(self.trackers):
            if entity_id in ids:
                action(event)


class Mass:
    def __init__(self):
        self.calls = []
        self.responses = {}
        self.fail = {}
        self.subscribed = []
        self.unsubscribed = 0
        self.player_queues = SimpleNamespace(get=lambda qid: None)
        self.providers = []

    async def send_command(self, command, **kw):
        self.calls.append((command, kw))
        await asyncio.sleep(0)
        fail = self.fail.get(command)
        if isinstance(fail, BaseException):
            raise fail
        if callable(fail):
            err = fail(kw)
            if err is not None:
                raise err
        resp = self.responses.get(command)
        return resp(**kw) if callable(resp) else resp

    def subscribe(self, cb, event_filter):
        entry = (cb, event_filter)
        self.subscribed.append(entry)

        def unsub():
            self.unsubscribed += 1
            if entry in self.subscribed:
                self.subscribed.remove(entry)

        return unsub

    def handlers(self, event_type):
        return [cb for cb, f in self.subscribed if f == event_type or (isinstance(f, tuple) and event_type in f)]

    def sent(self, command):
        return [kw for c, kw in self.calls if c == command]

    def names(self):
        return [c for c, _ in self.calls]


class Connection:
    def __init__(self, allowed=None):
        self.results = []
        self.errors = []
        self.messages = []
        self.subscriptions = {}
        self.user = SimpleNamespace(
            permissions=SimpleNamespace(check_entity=lambda e, p: allowed is None or e in allowed)
        )

    def send_result(self, msg_id, result=None):
        self.results.append((msg_id, result))

    def send_error(self, msg_id, code, text):
        self.errors.append((msg_id, code, text))

    def send_message(self, message):
        self.messages.append(message)

    def context(self, _msg):
        return None

    @property
    def result(self):
        return self.results[-1][1] if self.results else None

    @property
    def error(self):
        return self.errors[-1][1:] if self.errors else None


class Speakers:
    def __init__(self, hass, refuse=(), refuse_once=()):
        self.hass = hass
        self.refuse = set(refuse)
        self.refuse_once = set(refuse_once)
        self.groups = {}
        hass.services.handler = self.handle

    def group(self, leader, *joined, state=None):
        self.groups[leader] = [leader, *joined]
        if state:
            for eid in self.groups[leader]:
                self._set(eid, state=state)
        self._sync()

    def _set(self, entity_id, **attrs):
        old = self.hass.states.data[entity_id]
        state = attrs.pop("state", old.state)
        self.hass.states.data[entity_id] = State(entity_id, state, **{**old.attributes, **attrs})

    def _leader_of(self, entity_id):
        return next((k for k, v in self.groups.items() if entity_id in v), None)

    def _remove(self, entity_id):
        leader = self._leader_of(entity_id)
        if leader is None:
            return
        if leader == entity_id:
            for eid in self.groups.pop(leader)[1:]:
                self._set(eid, state="idle")
        else:
            self.groups[leader].remove(entity_id)
            self._set(entity_id, state="idle")
            if len(self.groups[leader]) < 2:
                del self.groups[leader]

    def _sync(self):
        for eid in self.hass.states.data:
            leader = self._leader_of(eid)
            self._set(eid, group_members=list(self.groups[leader]) if leader else [eid])

    def handle(self, domain, service, data):
        eid = data["entity_id"]
        if service == "join":
            for member in data["group_members"]:
                if member in self.refuse or member in self.refuse_once:
                    self.refuse_once.discard(member)
                    continue
                self._remove(member)
                self.groups.setdefault(eid, [eid]).append(member)
                lead = self.hass.states.data[eid]
                self._set(member, state=lead.state, media_content_id=lead.attributes.get("media_content_id"))
        elif service == "unjoin":
            self._remove(eid)
        elif service == "transfer_queue":
            src = self.hass.states.data[data["source_player"]]
            self._set(eid, state="playing" if data.get("auto_play") else "paused",
                      media_content_id=src.attributes.get("media_content_id"))
            self._set(data["source_player"], state="idle", media_content_id=None)
        self._sync()


class Clock:
    def __init__(self):
        self.now = 0.0

    def monotonic(self):
        return self.now

    async def sleep(self, seconds):
        self.now += seconds
        await asyncio.sleep(0)


async def until(test, timeout=2.0):
    loop = asyncio.get_running_loop()
    end = loop.time() + timeout
    while not test():
        if loop.time() > end:
            raise AssertionError("condition not reached")
        await asyncio.sleep(0.005)
