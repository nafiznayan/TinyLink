import express from "express";

import router from "./routes/index.js";
import notFound from "./common/middleware/notFound.js";
import errorHandler from "./common/errors/errorHandler.js";
import requestId from "./common/middleware/requestId.js";

const app = express();

app.use(requestId);
app.use(express.json());
app.use("/api/v1", router);
app.use(notFound);
app.use(errorHandler);

export default app;
