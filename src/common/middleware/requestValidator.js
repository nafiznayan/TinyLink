import createHttpError from 'http-errors';

export function requestValidator(validators) {
  return async (req, res, next) => {
    try {
      req.validated = {};
      if (validators.params) {
        req.params = await validators.params.parseAsync(req.params);
      }

      if (validators.body) {
        req.body = await validators.body.parseAsync(req.body);
      }

      if (validators.query) {
        req.validated.query = await validators.query.parseAsync(req.query);
      }

      next();
    } catch (error) {
      if (error?.name === 'ZodError') {
        const firstError = error.issues[0];

        const path = firstError?.path?.join('.') || 'request';
        const message = `${path}: ${firstError?.message || 'Invalid value'}`;

        return next(createHttpError(422, message));
      }

      next(error);
    }
  };
}
