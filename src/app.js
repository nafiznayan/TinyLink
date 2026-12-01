import express from 'express';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import router from './routes/index.js';
import { notFoundError, errorHandler } from './common/errors/errorHandler.js';
import fetchMetadataGuard from './common/middleware/fetchMetadataGuard.js';
import requestId from './common/middleware/requestId.js';
import env from './config/env.js';

const app = express();

// Must come first: it decides what req.ip means for the rate limiters and click logs.
// With N proxies in front, Express takes the client IP from the Nth-from-last X-Forwarded-For entry.
app.set('trust proxy', env.trustProxyHops > 0 ? env.trustProxyHops : false);

app.use(helmet());
app.use(requestId);
// Before body parsing: cross-site writes are rejected without reading their bodies.
app.use(fetchMetadataGuard);
app.use(express.json({ limit: '200kb' })); // Limit the request body size to 200kb

app.use(cookieParser(env.cookieSecret));

app.use(morgan('dev'));

app.use('/api/v1', router);
app.use(notFoundError);
app.use(errorHandler);

export default app;
