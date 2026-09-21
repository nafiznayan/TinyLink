import AppError from "../errors/AppError.js";

const validate = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!result.success) {
      return next(
        new AppError("Invalid request data", 400, {
          code: "VALIDATION_ERROR",
          details: result.error.flatten(),
        }),
      );
    }

    req.validated = result.data;

    next();
  };
};

export default validate;
