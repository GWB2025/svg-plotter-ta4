"""Durable named page sizes, independent of USB and the selected machine."""

import copy
import fcntl
import json
import math
import os
from pathlib import Path
import re
import threading
import uuid


class PageSizeStore:
    """Atomically save stock dimensions alongside the other local settings."""

    MAX_SIZES = 100

    def __init__(self, folder):
        self.path = Path(folder) / 'page-sizes.json'
        self.mutex = threading.RLock()

    @staticmethod
    def validate(item):
        if not isinstance(item, dict):
            raise ValueError('Enter a name, width and height for the page.')
        name = item.get('name')
        if (not isinstance(name, str) or not name.strip() or len(name) > 60
                or any(ord(char) < 32 for char in name)):
            raise ValueError('Enter a page name of 1–60 characters.')
        for key in ('width', 'height'):
            value = item.get(key)
            if (type(value) not in (int, float) or not math.isfinite(value)
                    or not 1 <= value <= 2000):
                raise ValueError('Page dimensions must be between 1 and 2000 mm.')
        return {key: item[key] for key in ('width', 'height')} | {'name': name.strip()}

    def _read(self):
        if not self.path.exists():
            return {'schema': 1, 'revision': 0, 'sizes': []}
        try:
            data = json.loads(self.path.read_text())
            if (data['schema'] != 1 or type(data['revision']) is not int
                    or data['revision'] < 0 or not isinstance(data['sizes'], list)
                    or len(data['sizes']) > self.MAX_SIZES):
                raise ValueError('Invalid page size collection.')
            ids, names = set(), set()
            for size in data['sizes']:
                self.validate(size)
                identifier = size['id']
                if (not isinstance(identifier, str)
                        or not re.fullmatch(r'page-[a-f0-9]{32}', identifier)
                        or identifier in ids
                        or size['name'].casefold() in names):
                    raise ValueError('Invalid saved page size.')
                ids.add(identifier)
                names.add(size['name'].casefold())
            return data
        except (KeyError, TypeError, ValueError) as error:
            raise ValueError(
                'Saved page sizes could not be read; '
                'keep page-sizes.json for inspection.'
            ) from error

    def snapshot(self):
        with self.mutex:
            return copy.deepcopy(self._read())

    def change(self, action, item, revision):
        with self.mutex:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.with_suffix('.lock').open('a') as lock:
                fcntl.flock(lock, fcntl.LOCK_EX)
                data = self._read()
                if type(revision) is not int or revision != data['revision']:
                    raise ValueError('Saved page sizes changed. Reload before saving.')
                if action == 'save':
                    size = self.validate(item)
                    if any(p['name'].casefold() == size['name'].casefold()
                           for p in data['sizes']):
                        raise ValueError(
                            'A page with this name is already saved. '
                            'Choose another name.'
                        )
                    if len(data['sizes']) >= self.MAX_SIZES:
                        raise ValueError('At most 100 custom page sizes can be saved.')
                    data['sizes'].append(size | {'id': 'page-' + uuid.uuid4().hex})
                elif action == 'delete':
                    identifier = item.get('id') if isinstance(item, dict) else None
                    size = next(
                        (p for p in data['sizes'] if p['id'] == identifier), None
                    )
                    if size is None:
                        raise ValueError('Choose a saved custom page to remove.')
                    data['sizes'].remove(size)
                else:
                    raise ValueError('Choose Save or Remove for the page size.')
                data['revision'] += 1
                temporary = self.path.with_suffix('.tmp')
                with temporary.open('w') as stream:
                    json.dump(data, stream, indent=2, allow_nan=False)
                    stream.flush()
                    os.fsync(stream.fileno())
                temporary.replace(self.path)
                return copy.deepcopy(data)
