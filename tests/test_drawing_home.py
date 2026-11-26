"""Exercise drawing-home registration through the simulated serial sender."""
import threading
import unittest

from drawing_home import DrawingHome
from plotter_profiles import PlotterProfile
from plotting import Plotter
from test_colour_plotting import COLOURS
import test_plotting
from test_plotting import FILE


class DrawingHomeTests(unittest.TestCase):
    setUp = test_plotting.PlotTests.setUp
    tearDown = test_plotting.PlotTests.tearDown
    operation = test_plotting.PlotTests.operation
    prepare = test_plotting.PlotTests.prepare
    until = test_plotting.PlotTests.until

    def register_card(self, text=FILE):
        job = self.prepare(text)
        for direction in ('right', 'down'):
            state = self.operation('jog', {'direction': direction, 'step': 50})
            self.assertEqual(state['phase'], 'ready', state['message'])
        before = len(self.machine.commands)
        state = self.operation('set-home')
        self.assertEqual(state['drawing_home'], [50, 50])
        self.assertEqual(tuple(state['controller']['position']), (0, 0, .5))
        self.assertFalse(any(c.startswith(('G90 G1', '$H', 'G92', 'G10'))
                             for c in self.machine.commands[before:]))
        return job

    def test_shifted_start_keeps_preview_local_and_finishes_at_card(self):
        job = self.register_card()
        self.assertEqual(job['bounds'], [20, 20, 30, 30])
        state = self.operation('start', {'job_id': job['id'], 'ready': True,
                                         'page': [85, 55]})
        self.assertEqual(state['phase'], 'completed', state['message'])
        self.assertIn('G90 G1 X80 Y-80 F900', self.machine.commands)
        self.assertEqual(self.machine.xyz, [50, -50, .5])
        self.assertEqual(self.machine.commands.count('$H'), 1)
        self.assertEqual(self.operation('home')['drawing_home'], [0, 0])
        self.assertEqual(self.machine.xyz, [0, 0, .5])

    def test_rejects_off_bed_sheet_or_pen_up_travel_before_start(self):
        text = FILE.replace('G90 G1 X20', 'G90 G1 X200 Y-2 F2400\nG90 G1 X20')
        job = self.register_card(text)
        before = list(self.machine.commands)
        with self.assertRaisesRegex(ValueError, 'bed'):
            self.plot.action('start', {'job_id': job['id'], 'ready': True})
        job = self.plot.load(FILE)
        with self.assertRaisesRegex(ValueError, 'bed'):
            self.plot.action('start', {'job_id': job['id'], 'ready': True,
                                       'page': [180, 55]})
        self.assertEqual(self.machine.commands, before)

    def test_jog_requires_verified_home_and_can_return_without_rehoming(self):
        self.operation('connect', {'port': '/dev/fake'})
        with self.assertRaises(ValueError):
            self.plot.action('jog', {'direction': 'right', 'step': 10})
        self.operation('home')
        self.operation('jog', {'direction': 'left', 'step': 10})
        self.assertEqual(self.machine.xyz, [0, 0, .5])
        self.operation('jog', {'direction': 'down', 'step': 1})
        self.operation('return-home')
        self.assertEqual(self.machine.xyz, [0, 0, .5])
        self.assertEqual(self.machine.commands.count('$H'), 1)

    def test_stopped_job_retains_origin_for_rehome_and_resume(self):
        job = self.register_card()
        self.machine.delay = .003
        self.plot.action('start', {'job_id': job['id'], 'ready': True})
        self.until(lambda: self.plot.recovery_active)
        self.plot.thread.join(5)
        checkpoint = self.plot.execution_checkpoint
        self.plot.recovery_active = True
        self.plot.save_journal()
        self.plot.close()
        replacement = Plotter(self.plot.folder, self.machine.ports, self.machine.open,
                              settle=0, retry_delay=0, lock_path=self.plot.lock_path)
        self.plot = replacement
        state = self.plot.snapshot()
        self.assertEqual(state['drawing_home'], [50, 50])
        self.assertTrue(state['rehome_available'])
        self.plot.action('rehome', {'job_id': job['id'], 'rehome_ready': True})
        self.until(lambda: self.plot.snapshot()['phase'] == 'recovery_pen')
        self.assertEqual(self.machine.xyz, [50, -50, .5])
        pen = self.plot.snapshot()['pending_pen']
        self.plot.action('continue', {'job_id': job['id'], 'ready': True,
                                      'pen_index': pen['index']})
        self.plot.thread.join(5)
        self.assertEqual(self.plot.snapshot()['phase'], 'completed')
        self.assertEqual(checkpoint['position'], [0, 0, .5])

    def test_colour_changes_park_at_the_registered_corner(self):
        job = self.register_card(COLOURS)
        self.plot.action('start', {'job_id': job['id'], 'ready': True})
        for index in (0, 1):
            self.until(lambda: self.plot.snapshot()['phase'] == 'pen_change'
                       and self.plot.snapshot()['pending_pen']['index'] == index)
            self.assertEqual(self.machine.xyz, [50, -50, .5])
            with self.assertRaises(ValueError):
                self.plot.action('set-home', {})
            self.plot.action('continue', {'job_id': job['id'], 'ready': True,
                                          'pen_index': index})
        self.plot.thread.join(5)
        self.assertEqual(self.plot.snapshot()['phase'], 'completed')

    def test_pause_and_resume_restore_the_same_physical_stroke(self):
        self.register_card()
        self.machine.xyz = [80, -80, 5]
        self.plot.accepted = self.plot.pending = 4
        self.plot.recovery_active = True
        self.plot.pause.set()
        worker = threading.Thread(target=self.plot.controls)
        worker.start()
        try:
            self.until(lambda: self.plot.snapshot()['phase'] == 'paused')
            self.assertEqual(self.machine.xyz, [50, -50, .5])
            self.assertEqual(self.plot.pause_return, [30, -30, 5])
        finally:
            self.plot.pause.clear()
            worker.join(5)
        self.assertEqual(self.machine.xyz, [80, -80, 5])

    def test_reconnect_uses_page_relative_checkpoint_at_a_shifted_home(self):
        job = self.register_card()
        self.machine.disconnect_on = 'G90 G1 X80 Y-80 F900'
        state = self.operation('start', {'job_id': job['id'], 'ready': True})
        self.assertEqual(state['phase'], 'completed', state['message'])
        self.assertEqual(self.machine.commands.count('G90 G1 X80 Y-80 F900'), 1)
        self.assertEqual(self.machine.xyz, [50, -50, .5])
        self.assertEqual(self.operation('disconnect')['drawing_home'], [0, 0])

    def test_reversed_axes_and_exactly_fitting_stock(self):
        profile = PlotterProfile(dict(PlotterProfile.DEFAULT, x_direction=-1,
                                      y_direction=1))
        origin = DrawingHome.at([-125, 242], profile)
        origin.check_size([85, 55], profile)
        self.assertEqual(origin.machine(-85, 55), (-210, 297))
        self.assertEqual(origin.local((-210, 297, .5)), (-85, 55, .5))
        with self.assertRaisesRegex(ValueError, 'bed'):
            origin.check_size([85.1, 55], profile)
