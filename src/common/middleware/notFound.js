import AppError from "../errors/AppError.js";

const notFound = (req, res, next) => {
  next(
    new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, {
      code: "ROUTE_NOT_FOUND",
    }),
  );
};

export default notFound;
