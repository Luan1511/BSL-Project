class BSLException(Exception):
    """Base exception for the application."""


class NotFoundError(BSLException):
    """Raised when a requested resource does not exist."""


class ValidationError(BSLException):
    """Raised when input validation fails."""


class AuthenticationError(BSLException):
    """Raised when authentication fails."""


class AuthorizationError(BSLException):
    """Raised when authorization is denied."""
