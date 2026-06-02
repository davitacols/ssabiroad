"""Runtime view over a geocells.json artifact produced by build_geocells.py.

The artifact defines an adaptive H3 partition of the trained footprint. This
class provides the two operations the geolocation head needs:

  - assign(lat, lng) -> class index   (build training targets; needs the h3 lib)
  - center(class_index) -> (lat, lng)  (decode a predicted cell; pure data, no h3)

Keeping the h3 import lazy means inference-only deployments that lack h3 can
still decode predictions; only training-target assignment requires it.
"""

import json
from typing import List, Optional, Tuple


class GeocellIndex:
    def __init__(self, artifact: dict):
        self.scheme = artifact.get("scheme", "h3-adaptive")
        self.base_resolution = int(artifact.get("base_resolution", 2))
        self.max_resolution = int(artifact.get("max_resolution", 8))
        self.cells = artifact["cells"]
        self.num_cells = int(artifact.get("num_cells", len(self.cells)))

        self._index_of_h3 = {cell["h3"]: int(cell["class_index"]) for cell in self.cells}
        ordered = sorted(self.cells, key=lambda cell: int(cell["class_index"]))
        self.centers: List[Tuple[float, float]] = [
            (float(cell["center_lat"]), float(cell["center_lng"])) for cell in ordered
        ]

    @classmethod
    def from_path(cls, path: str) -> "GeocellIndex":
        with open(path, "r") as handle:
            return cls(json.load(handle))

    @classmethod
    def from_bytes(cls, payload: bytes) -> "GeocellIndex":
        return cls(json.loads(payload.decode("utf-8")))

    def center(self, class_index: int) -> Tuple[float, float]:
        return self.centers[class_index]

    def assign(self, lat: float, lng: float) -> Optional[int]:
        """Leaf cell class index for a point, or None if outside the trained
        footprint. Walks fine -> coarse; a point's unique leaf is the first hit
        because finer cells are descendants and coarser cells were subdivided."""
        import h3  # lazy; only needed to build training targets

        for resolution in range(self.max_resolution, self.base_resolution - 1, -1):
            cell = h3.latlng_to_cell(lat, lng, resolution)
            index = self._index_of_h3.get(cell)
            if index is not None:
                return index
        return None
