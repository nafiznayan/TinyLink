import env from "../../config/env.js";

const errorHandler = (err, req, res, next) => {
  console.error({
    requestId: req.id,
    error: err,
  });

  const statusCode = err.statusCode || 500;

  const response = {
    success: false,
    error: {
      code: err.code || "INTERNAL_SERVER_ERROR",
      message:
        statusCode >= 500 && env.nodeEnv === "production"
          ? "Internal server error"
          : err.message || "Internal server error",
    },
  };

  if (err.details) {
    response.error.details = err.details;
  }

  if (env.nodeEnv !== "production") {
    response.error.stack = err.stack;
  }

  res.status(statusCode).json(response);
};

export default errorHandler;
