import { Router } from 'express';
import { z } from 'zod';
import {
  appendActivity,
  assignTask,
  createTask,
  findTask,
  listActivities,
  listTasks,
  updateTaskStatus
} from '../../lib/store.js';
import { AuthenticatedRequest, requireAuth } from '../auth/middleware.js';
import { Activity, Task } from '../../lib/types.js';

const createTaskSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().min(3),
  description: z.string().optional().nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigneeId: z.string().optional().nullable(),
  estimateHours: z.number().min(0).max(1000).optional().nullable()
});

const updateTaskSchema = z.object({
  status: z.enum(['backlog', 'in_progress', 'review', 'done']).optional(),
  assigneeId: z.string().optional().nullable(),
  note: z.string().min(1).optional()
});

export function createTasksRouter(publishActivity: (activity: Activity) => void): Router {
  const router = Router();

  router.get('/', requireAuth, async (_request, response) => {
    response.json({ tasks: serializeTasks(await listTasks()) });
  });

  router.get('/project/:projectId', requireAuth, async (request, response) => {
    const projectId = firstParam(request.params.projectId);
    response.json({ tasks: serializeTasks(await listTasks(projectId)) });
  });

  router.post('/', requireAuth, async (request: AuthenticatedRequest, response) => {
    const parsed = createTaskSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid task payload', issues: parsed.error.flatten() });
      return;
    }

    const task = await createTask(parsed.data);
    const actorId = request.user?.sub ?? task.assigneeId ?? '';
    const activity = await appendActivity({
      projectId: task.projectId,
      taskId: task.id,
      actorId,
      type: 'task_created',
      message: `Created task ${task.title}`
    });
    publishActivity(activity);

    response.status(201).json({ task: serializeTask(task) });
  });

  router.patch('/:taskId', requireAuth, async (request: AuthenticatedRequest, response) => {
    const taskId = firstParam(request.params.taskId);
    const parsed = updateTaskSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid task update payload', issues: parsed.error.flatten() });
      return;
    }

    const taskBeforeUpdate = await findTask(taskId);
    if (!taskBeforeUpdate) {
      response.status(404).json({ error: 'Task not found' });
      return;
    }

    const task = parsed.data.status ? await updateTaskStatus(taskId, parsed.data.status) : taskBeforeUpdate;
    if (parsed.data.assigneeId !== undefined) {
      await assignTask(taskId, parsed.data.assigneeId);
    }

    if (!task) {
      response.status(404).json({ error: 'Task not found' });
      return;
    }

    const message = parsed.data.note ?? `Updated task ${task.title}`;
    const activity = await appendActivity({
      projectId: task.projectId,
      taskId: task.id,
      actorId: request.user?.sub ?? task.assigneeId ?? '',
      type: task.status === 'done' ? 'task_completed' : 'task_updated',
      message
    });
    publishActivity(activity);

    response.json({ task: serializeTask(task) });
  });

  router.get('/activity', requireAuth, async (request, response) => {
    const projectId = typeof request.query.projectId === 'string' ? request.query.projectId : undefined;
    response.json({ activities: await listActivities(projectId) });
  });

  return router;
}

function serializeTask(task: Task) {
  return {
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    assigneeId: task.assigneeId,
    estimateHours: task.estimateHours,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt
  };
}

function serializeTasks(tasks: Task[]) {
  return tasks.map(serializeTask);
}

function firstParam(value: string | string[] | undefined): string {
  if (!value) {
    return '';
  }

  return Array.isArray(value) ? value[0] ?? '' : value;
}
