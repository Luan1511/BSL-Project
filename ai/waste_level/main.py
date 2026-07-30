#!/usr/bin/env python3
"""CLI interface to detect black electrostatic tape in BSF container images."""

from __future__ import annotations

import argparse
import json

from ai.waste_level.detector import detect_black_tape


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Detect black electrostatic tape in BSF container images."
    )
    parser.add_argument(
        "--image",
        "-i",
        required=True,
        help="Path to input image file",
    )
    parser.add_argument(
        "--output",
        "-o",
        default=None,
        help="Path to save annotated output image",
    )

    args = parser.parse_args()

    result = detect_black_tape(args.image, save_annotated_path=args.output)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
