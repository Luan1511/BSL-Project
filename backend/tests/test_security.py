import pytest
from app.core.security import hash_password, verify_password, create_access_token, decode_access_token
from app.core.exceptions import AuthenticationError

def test_password_hashing():
    password = "secret_password_123"
    hashed = hash_password(password)
    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("wrong_password", hashed) is False

def test_jwt_token_flow():
    user_id = "11111111-1111-1111-1111-111111111111"
    role = "admin"
    token = create_access_token(user_id, role)
    assert isinstance(token, str)

    decoded = decode_access_token(token)
    assert decoded["sub"] == user_id
    assert decoded["role"] == role

def test_invalid_jwt_token():
    with pytest.raises(AuthenticationError):
        decode_access_token("invalid.token.value")
