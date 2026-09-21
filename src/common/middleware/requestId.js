import crypto from "node:crypto";

const requestId = (req, res, next) => {
  const id = req.get("X-Request-ID") || crypto.randomUUID();

  req.id = id;
  res.setHeader("X-Request-ID", id);

  next();
};

export default requestId;
