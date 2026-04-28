import { Router } from 'express';
import { z } from 'zod';
import { addTeamMember, createTeam, listTeams, listTeamsForUser } from '../../lib/store.js';
import { AuthenticatedRequest, requireAuth } from '../auth/middleware.js';

const createTeamSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional().nullable()
});

const addMemberSchema = z.object({
  userId: z.string().min(1),
  teamRole: z.enum(['admin', 'manager', 'developer']).optional()
});

export function createTeamsRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (request: AuthenticatedRequest, response) => {
    response.json({ teams: await listTeamsForUser(request.user!.sub) });
  });

  router.post('/', requireAuth, async (request: AuthenticatedRequest, response) => {
    const parsed = createTeamSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid team payload', issues: parsed.error.flatten() });
      return;
    }

    const team = await createTeam(parsed.data, request.user!.sub);
    response.status(201).json({ team });
  });

  router.post('/:teamId/members', requireAuth, async (request, response) => {
    const teamId = firstParam(request.params.teamId);
    const parsed = addMemberSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid member payload', issues: parsed.error.flatten() });
      return;
    }

    const member = await addTeamMember({
      teamId,
      userId: parsed.data.userId,
      teamRole: parsed.data.teamRole
    });

    response.status(201).json({ member });
  });

  router.get('/all', requireAuth, async (_request, response) => {
    response.json({ teams: await listTeams() });
  });

  return router;
}

function firstParam(value: string | string[] | undefined): string {
  if (!value) {
    return '';
  }

  return Array.isArray(value) ? value[0] ?? '' : value;
}
