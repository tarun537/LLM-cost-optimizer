import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import { requestIdMiddleware } from './middleware/requestId';
import { getPublicReportCrawlerHtmlController } from './modules/reports/reports.controller';
import { publicReportRateLimiter } from './modules/reports/reports.routes';
import apiRouter from './routes';

/**
 * Custom Morgan token that strips query parameters so potential sensitive
 * query tokens are never written to request logs.
 */
morgan.token('clean-path', (req) => {
  const rawUrl = req.url ?? '/';
  const queryIndex = rawUrl.indexOf('?');
  return queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
});

morgan.token('request-id', (_req, res) => {
  const id = (res as express.Response).locals?.requestId;
  return typeof id === 'string' ? id : '-';
});

export function createApp() {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.clientOrigins.includes(origin)) {
          callback(null, origin ?? true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(
      morgan(':request-id :method :clean-path :status :response-time ms - :res[content-length]'),
    );
  }

  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: env.JSON_BODY_LIMIT }));

  app.get('/report/:token', publicReportRateLimiter, getPublicReportCrawlerHtmlController);
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
