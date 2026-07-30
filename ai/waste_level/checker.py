from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Optional, Union

import cv2
import numpy as np

from .detector import BlackTapeDetector, TapeBoundingBox

logger = logging.getLogger(__name__)


def check_waste_level(
    image_input: Union[str, Path, np.ndarray],
    bbox: Optional[TapeBoundingBox | dict[str, int]] = None,
    visibility_threshold: float = 0.15,
    dark_threshold: int = 70,
    print_message: bool = True,
) -> dict[str, Any]:
    """Check if waste has covered the black electrostatic tape line in a container.

    :param image_input: File path or OpenCV image array of the container
    :param bbox: Target bounding box to inspect. If None, uses default calibrated bbox.
    :param visibility_threshold: Minimum dark pixel ratio required to consider tape visible.
    :param dark_threshold: Grayscale pixel value upper limit for dark tape.
    :param print_message: Whether to print the status message to stdout.
    :return: Dictionary containing waste level status
    """
    if isinstance(image_input, (str, Path)):
        img = cv2.imread(str(image_input))
        if img is None:
            raise ValueError(f"Could not load image from path: {image_input}")
    else:
        img = image_input

    h, w = img.shape[:2]

    # Resolve bounding box
    if bbox is None:
        target_bbox = BlackTapeDetector.DEFAULT_BBOX
        # Scale default bbox if image dimensions differ from 1024x768 reference
        if (w, h) != (1024, 768):
            sx, sy = w / 1024.0, h / 768.0
            target_bbox = TapeBoundingBox(
                x_min=int(target_bbox.x_min * sx),
                y_min=int(target_bbox.y_min * sy),
                x_max=int(target_bbox.x_max * sx),
                y_max=int(target_bbox.y_max * sy),
            )
    elif isinstance(bbox, dict):
        target_bbox = TapeBoundingBox(
            x_min=bbox["x_min"],
            y_min=bbox["y_min"],
            x_max=bbox["x_max"],
            y_max=bbox["y_max"],
        )
    else:
        target_bbox = bbox

    # Crop target ROI
    x1 = max(0, min(w - 1, target_bbox.x_min))
    y1 = max(0, min(h - 1, target_bbox.y_min))
    x2 = max(x1 + 1, min(w, target_bbox.x_max))
    y2 = max(y1 + 1, min(h, target_bbox.y_max))

    crop = img[y1:y2, x1:x2]
    gray_crop = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)

    dark_pixels = int(np.sum(gray_crop < dark_threshold))
    total_pixels = int(gray_crop.size)
    visibility_ratio = float(dark_pixels / max(total_pixels, 1))

    is_full = visibility_ratio < visibility_threshold

    if is_full:
        msg = "Rác đầy!"
    else:
        msg = "Chưa đầy!"

    if print_message:
        print(msg)

    return {
        "is_full": is_full,
        "message": msg,
        "visibility_ratio": round(visibility_ratio, 4),
        "visibility_percent": f"{round(visibility_ratio * 100, 2)}%",
        "bbox": target_bbox.to_dict() if isinstance(target_bbox, TapeBoundingBox) else target_bbox,
    }
