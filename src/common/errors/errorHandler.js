const errorTypes = {
  ValidationError: 422,
  ZodError: 422,
  JsonWebTokenError: 401,
  TokenExpiredError: 401,
};

const errorMessages = {
  TokenExpiredError: 'Token expired',
};

export const notFoundError = (req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);

  error.statusCode = 404;

  next(error);
};

export const errorHandler = (error, req, res, next) => {
  const statusCode =
    res.statusCode !== 200 ? res.statusCode : errorTypes[error.name] || error.statusCode || 500;

  res.status(statusCode);

  res.json({
    success: false,
    error: {
      code: error.code || getDefaultErrorCode(error, statusCode),
      message: errorMessages[error.name] || error.message || 'Internal server error',
      ...(process.env.NODE_ENV !== 'production' && {
        stack: error.stack,
      }),
    },
  });
};

function getDefaultErrorCode(error, statusCode) {
  if (error.name === 'ZodError') {
    return 'VALIDATION_ERROR';
  }

  if (statusCode === 401) {
    return 'UNAUTHORIZED';
  }

  if (statusCode === 403) {
    return 'FORBIDDEN';
  }

  if (statusCode === 404) {
    return 'NOT_FOUND';
  }

  if (statusCode === 409) {
    return 'CONFLICT';
  }

  if (statusCode === 422) {
    return 'VALIDATION_ERROR';
  }

  return 'INTERNAL_SERVER_ERROR';
}
