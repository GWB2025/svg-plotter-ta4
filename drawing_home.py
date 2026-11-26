"""Translate between page-relative G-code and signed machine coordinates."""

from dataclasses import dataclass
import math


@dataclass(frozen=True)
class DrawingHome:
    x: float = 0.0
    y: float = 0.0

    @classmethod
    def at(cls, position, profile):
        if (not isinstance(position, (tuple, list)) or len(position) != 2
                or any(type(v) not in (int, float) or not math.isfinite(v)
                       for v in position) or not profile.contains(*position)):
            raise ValueError('Drawing home must be inside the plotter bed.')
        return cls(*position)

    def local(self, machine):
        x, y, z = machine
        return round(x - self.x, 9), round(y - self.y, 9), z

    def machine(self, x, y):
        return round(x + self.x, 9), round(y + self.y, 9)

    def check_size(self, size, profile):
        if (not isinstance(size, (tuple, list)) or len(size) != 2
                or any(type(v) not in (int, float) or not math.isfinite(v)
                       or v < 0 for v in size)):
            raise ValueError('Invalid width or height for the selected stock.')
        corner = self.machine(*profile.page_point(*size))
        if not profile.contains(*corner):
            raise ValueError('The sheet or drawing extends beyond the bed '
                             'from this drawing home.')
