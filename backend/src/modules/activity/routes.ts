import { Router } from 'express';
import { listActivities } from '../../lib/store.js';
import { requireAuth } from '../auth/middleware.js';

export function createActivityRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (request, response) => {
    const projectId = typeof request.query.projectId === 'string' ? request.query.projectId : undefined;
    response.json({ activities: await listActivities(projectId) });
  });

  return router;
}
