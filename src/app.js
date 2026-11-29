import express from 'express';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import router from './routes/index.js';
import { notFoundError, errorHandler } from './common/errors/errorHandler.js';
import requestId from './common/middleware/requestId.js';
import env from './config/env.js';

const app = express();

app.use(helmet());
app.use(requestId);
app.use(express.json({ limit: '200kb' })); // Limit the request body size to 200kb

app.use(cookieParser(env.cookieSecret));

app.use(morgan('dev'));

app.use('/api/v1', router);
//app.use('/tinyLink', redirect);
app.use(notFoundError);
app.use(errorHandler);

export default app;
