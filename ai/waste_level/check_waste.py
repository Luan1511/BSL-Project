#!/usr/bin/env python3
"""CLI script to check if container waste level has reached/covered the black electrostatic tape."""

from __future__ import annotations

import argparse
import json

from ai.waste_level.checker import check_waste_level


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Check if waste has covered the black electrostatic tape line in a container image."
    )
    parser.add_argument(
        "--image",
        "-i",
        required=True,
        help="Path to the new container image to check",
    )
    parser.add_argument(
        "--bbox",
        "-b",
        default=None,
        help="Optional JSON string for bounding box dict, e.g. '{\"x_min\":215,\"y_min\":685,\"x_max\":690,\"y_max\":745}'",
    )

    args = parser.parse_args()

    bbox_dict = None
    if args.bbox:
        bbox_dict = json.loads(args.bbox)

    check_waste_level(args.image, bbox=bbox_dict, print_message=True)


if __name__ == "__main__":
    main()
