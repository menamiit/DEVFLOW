import { Router } from 'express';
import { z } from 'zod';
import { createProject, listProjects } from '../../lib/store.js';
import { requireAuth } from '../auth/middleware.js';

const createProjectSchema = z.object({
  teamId: z.string().min(1),
  name: z.string().min(2),
  description: z.string().optional().nullable(),
  status: z.enum(['planning', 'active', 'paused', 'archived']).optional()
});

export function createProjectsRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (request, response) => {
    const teamId = typeof request.query.teamId === 'string' ? request.query.teamId : undefined;
    response.json({ projects: await listProjects(teamId) });
  });

  router.post('/', requireAuth, async (request, response) => {
    const parsed = createProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid project payload', issues: parsed.error.flatten() });
      return;
    }

    const project = await createProject(parsed.data);
    response.status(201).json({ project });
  });

  return router;
}
