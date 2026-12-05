"""Named stock sizes persist without altering a prepared plotting job."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from page_sizes import PageSizeStore


class PageSizeTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.folder = Path(self.temporary.name)
        self.store = PageSizeStore(self.folder)
        self.card = {'name': 'My NFC cards', 'width': 85, 'height': 54}

    def test_save_restart_select_and_remove(self):
        saved = self.store.change('save', self.card, 0)
        self.assertEqual(saved['sizes'][0]['name'], 'My NFC cards')
        reopened = PageSizeStore(self.folder)
        self.assertEqual(reopened.snapshot(), saved)
        removed = reopened.change('delete', {'id': saved['sizes'][0]['id']}, 1)
        self.assertEqual(removed['sizes'], [])
        self.assertEqual(PageSizeStore(self.folder).snapshot(), removed)

    def test_reject_invalid_dimensions_names_actions_and_duplicates(self):
        for item in (None, {}, self.card | {'width': True},
                     self.card | {'width': 0}, self.card | {'height': 2001},
                     self.card | {'width': float('nan')},
                     self.card | {'height': float('inf')},
                     self.card | {'name': ' '}, self.card | {'name': 'x\ny'},
                     self.card | {'name': 'x' * 61}):
            with self.subTest(item=item), self.assertRaises(ValueError):
                self.store.change('save', item, 0)
        self.store.change('save', self.card, 0)
        with self.assertRaisesRegex(ValueError, 'name'):
            self.store.change('save', self.card | {'name': 'MY NFC CARDS'}, 1)
        for action, item in [('bad', self.card), ('delete', {'id': '../x'})]:
            with self.assertRaises(ValueError):
                self.store.change(action, item, 1)

    def test_concurrent_store_and_failed_write_preserve_previous_sizes(self):
        other = PageSizeStore(self.folder)
        saved = self.store.change('save', self.card, 0)
        self.assertEqual(other.snapshot(), saved)
        with self.assertRaisesRegex(ValueError, 'changed'):
            other.change('save', self.card | {'name': 'stale'}, 0)
        with patch.object(Path, 'replace', side_effect=OSError('disk full')):
            with self.assertRaises(OSError):
                other.change('save', self.card | {'name': 'new'}, 1)
        self.assertEqual(other.snapshot(), saved)

    def test_corrupt_saved_data_is_not_silently_replaced(self):
        self.store.path.write_text('{broken')
        with self.assertRaisesRegex(ValueError, 'could not be read'):
            self.store.snapshot()


class PageSizeAPITests(unittest.TestCase):
    def setUp(self):
        from plotting import Plotter
        from plotter_app import create_plotter_app
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.plotter = Plotter(Path(self.temporary.name))
        self.addCleanup(self.plotter.close)
        self.app = create_plotter_app(self.plotter)
        self.client = self.app.test_client()
        self.headers = {'Host': 'localhost:8769',
                        'Origin': 'http://localhost:8769',
                        'X-Plotter-Token': self.app.config['PLOTTER_TOKEN']}

    def test_save_reload_delete_and_reject_oversized_stock(self):
        item = {'name': 'Plastic', 'width': 85, 'height': 54}
        response = self.client.post('/api/page-sizes', headers=self.headers,
                                    json={'action': 'save', 'item': item, 'revision': 0})
        self.assertEqual(response.status_code, 200)
        saved = response.json
        self.assertEqual(self.client.get('/api/page-sizes', headers=self.headers).json, saved)
        bad = self.client.post('/api/page-sizes', headers=self.headers,
                               json={'action': 'save', 'revision': 1,
                                     'item': item | {'name': 'Too wide', 'width': 211}})
        self.assertEqual(bad.status_code, 409)
        self.assertIn('bed', bad.json['error'])
        removed = self.client.post('/api/page-sizes', headers=self.headers,
                                   json={'action': 'delete', 'revision': 1,
                                         'item': {'id': saved['sizes'][0]['id']}})
        self.assertEqual(removed.status_code, 200)
        self.assertEqual(removed.json['sizes'], [])
        self.assertIsNone(self.plotter.job)

    def test_endpoint_requires_session_token(self):
        self.assertEqual(self.client.get('/api/page-sizes',
                                         headers={'Host': 'localhost:8769'}).status_code, 403)
