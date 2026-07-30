import unittest.mock as mock
from uuid import uuid4
import pytest
import numpy as np
import cv2

from app.ai.waste_level.checker import check_waste_level
from app.services.waste_level_service import WasteLevelService


def test_check_waste_level_blank_image():
    """Test AI waste level check on synthetic image (all white = no tape visible -> is_full True)."""
    # 1024x768 reference size, white image
    img = np.ones((768, 1024, 3), dtype=np.uint8) * 255
    res = check_waste_level(img, print_message=False)
    assert res["is_full"] is True
    assert res["visibility_ratio"] == 0.0


def test_check_waste_level_tape_visible():
    """Test AI waste level check when black tape region is visible (is_full False)."""
    # 1024x768 reference size, white background with dark tape in default ROI
    img = np.ones((768, 1024, 3), dtype=np.uint8) * 255
    # Draw black rectangle where default bbox is (x_min=215, y_min=685, x_max=690, y_max=745)
    cv2.rectangle(img, (215, 685), (690, 745), (0, 0, 0), -1)

    res = check_waste_level(img, print_message=False)
    assert res["is_full"] is False
    assert res["visibility_ratio"] > 0.5


@pytest.mark.asyncio
async def test_waste_level_service_triggers_alert_when_full():
    """WasteLevelService should trigger AlertService when is_full is True."""
    mock_alert_service = mock.AsyncMock()
    service = WasteLevelService(alert_service=mock_alert_service)

    # All white image (no tape visible -> waste full)
    img = np.ones((768, 1024, 3), dtype=np.uint8) * 255
    _, img_bytes = cv2.imencode(".jpg", img)

    dev_id = uuid4()
    result = await service.analyze_image_bytes(img_bytes.tobytes(), device_id=dev_id)

    assert result["is_full"] is True
    mock_alert_service.create_alert.assert_called_once()
    alert_arg = mock_alert_service.create_alert.call_args[0][0]
    assert alert_arg["device_id"] == dev_id
    assert alert_arg["severity"] == "warning"
    assert "rác đầy" in alert_arg["message"]
