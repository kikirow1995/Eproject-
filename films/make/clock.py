# Time in the films. Every scene is written in seconds of its own, as it was first set out, and each film is then run this many
# times slower than that, so that what is said has room to breathe. Sixty pictures a second.
FPS = 60
SLOW = dict(home=1.28, trade=4 / 3, site=1.2, work=1.3)


class Clock:
    def __init__(self, film): self.slow = SLOW[film]
    def now(self, n): return n / FPS / self.slow        # which moment of the scenes the film's picture n shows
    def at(self, t): return t * self.slow               # when in the finished film a moment of the scenes comes
    def pic(self, t): return int(round(t * self.slow * FPS))   # and which picture that is
