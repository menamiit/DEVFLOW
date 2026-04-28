import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import { Activity } from './lib/types.js';
import helmet from 'helmet';
import { createActivityRouter } from './modules/activity/routes.js';
import { createAuthRouter } from './modules/auth/routes.js';
import { createProjectsRouter } from './modules/projects/routes.js';
import { createTasksRouter } from './modules/tasks/routes.js';
import { createTeamsRouter } from './modules/teams/routes.js';

export interface AppContext {
  publishActivity: (payload: Activity) => void;
}

export function createApp(context: AppContext): Express {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());

  app.get('/health', (_request: Request, response: Response) => {
    response.json({ ok: true, service: 'devflow-api', timestamp: new Date().toISOString() });
  });

  app.use('/auth', createAuthRouter());
  app.use('/teams', createTeamsRouter());
  app.use('/projects', createProjectsRouter());
  app.use('/tasks', createTasksRouter((activity) => context.publishActivity(activity)));
  app.use('/activity', createActivityRouter());

  app.use((_request: Request, response: Response) => {
    response.status(404).json({ error: 'Route not found' });
  });

  app.use((error: unknown, _request: Request, response: Response, _next: express.NextFunction) => {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    response.status(500).json({ error: message });
  });

  return app;
}
