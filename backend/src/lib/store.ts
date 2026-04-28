import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import { RowDataPacket } from 'mysql2';
import { pool } from './db.js';
import { Activity, ActivityType, Project, ProjectStatus, Role, SessionTokens, Task, TaskStatus, Team, TeamMember, User } from './types.js';

interface SeedOptions {
  publishActivity?: (activity: Activity) => void;
}

let activityPublisher: ((activity: Activity) => void) | undefined;

type UserRow = RowDataPacket & {
  id: string;
  email: string;
  name: string;
  role: Role;
  github_login: string | null;
  password_hash: string;
  created_at: Date | string;
};

type TeamRow = RowDataPacket & {
  id: string;
  name: string;
  description: string | null;
  created_at: Date | string;
};

type ProjectRow = RowDataPacket & {
  id: string;
  team_id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  created_at: Date | string;
};

type TaskRow = RowDataPacket & {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Task['priority'];
  assignee_id: string | null;
  estimate_hours: number | null;
  created_at: Date | string;
  updated_at: Date | string;
};

type ActivityRow = RowDataPacket & {
  id: string;
  project_id: string;
  task_id: string | null;
  actor_id: string;
  type: ActivityType;
  message: string;
  created_at: Date | string;
};

export async function initializeStore(options: SeedOptions = {}): Promise<void> {
  activityPublisher = options.publishActivity;
  await ensureSchemaSupport();

  const [rows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS total FROM users');
  const total = Number(rows[0]?.total ?? 0);
  if (total > 0) {
    return;
  }

  const adminId = randomUUID();
  const managerId = randomUUID();
  const teamId = randomUUID();
  const projectId = randomUUID();
  const taskId = randomUUID();
  const now = new Date().toISOString();

  await pool.query(
    `INSERT INTO users (id, email, name, password_hash, role, github_login, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?)`,
    [
      adminId,
      'admin@devflow.app',
      'Avery Admin',
      bcrypt.hashSync('DevFlow123!', 10),
      'admin',
      'avery-admin',
      now,
      managerId,
      'manager@devflow.app',
      'Morgan Manager',
      bcrypt.hashSync('DevFlow123!', 10),
      'manager',
      'morgan-manager',
      now
    ]
  );

  await pool.query('INSERT INTO teams (id, name, description, created_at) VALUES (?, ?, ?, ?)', [
    teamId,
    'Platform',
    'Core product and infrastructure team',
    now
  ]);

  await pool.query(
    `INSERT INTO team_members (team_id, user_id, team_role)
     VALUES (?, ?, ?), (?, ?, ?)`,
    [teamId, adminId, 'admin', teamId, managerId, 'manager']
  );

  await pool.query(
    `INSERT INTO projects (id, team_id, name, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [projectId, teamId, 'DevFlow Launch', 'Ship the MVP collaboration workspace', 'active', now]
  );

  await pool.query(
    `INSERT INTO tasks (id, project_id, title, description, status, priority, assignee_id, estimate_hours, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      taskId,
      projectId,
      'Build task board foundation',
      'Create the first vertical slice for task management',
      'in_progress',
      'high',
      adminId,
      8,
      now,
      now
    ]
  );

  await appendActivity({
    projectId,
    taskId,
    actorId: adminId,
    type: 'task_created',
    message: 'Seeded the initial DevFlow launch task.'
  });
}

export async function listUsers(): Promise<User[]> {
  const [rows] = await pool.query<UserRow[]>('SELECT id, email, name, role, github_login, password_hash, created_at FROM users');
  return rows.map(toUser);
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  const [rows] = await pool.query<UserRow[]>(
    'SELECT id, email, name, role, github_login, password_hash, created_at FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1',
    [email]
  );
  return rows[0] ? toUser(rows[0]) : undefined;
}

export async function findUserById(userId: string): Promise<User | undefined> {
  const [rows] = await pool.query<UserRow[]>(
    'SELECT id, email, name, role, github_login, password_hash, created_at FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  return rows[0] ? toUser(rows[0]) : undefined;
}

export async function createUser(input: {
  email: string;
  name: string;
  password: string;
  role?: Role;
  githubLogin?: string | null;
}): Promise<User> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(input.password, 10);

  await pool.query(
    'INSERT INTO users (id, email, name, password_hash, role, github_login, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, input.email, input.name, passwordHash, input.role ?? 'developer', input.githubLogin ?? null, createdAt]
  );

  return {
    id,
    email: input.email,
    name: input.name,
    role: input.role ?? 'developer',
    githubLogin: input.githubLogin ?? null,
    passwordHash,
    createdAt
  };
}

export function verifyUserPassword(user: User, password: string): boolean {
  return bcrypt.compareSync(password, user.passwordHash);
}

export async function createTeam(input: { name: string; description?: string | null }, creatorId: string): Promise<Team> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  await pool.query('INSERT INTO teams (id, name, description, created_at) VALUES (?, ?, ?, ?)', [
    id,
    input.name,
    input.description ?? null,
    createdAt
  ]);
  await pool.query('INSERT INTO team_members (team_id, user_id, team_role) VALUES (?, ?, ?)', [id, creatorId, 'admin']);

  return {
    id,
    name: input.name,
    description: input.description ?? null,
    createdAt
  };
}

export async function listTeams(): Promise<Team[]> {
  const [rows] = await pool.query<TeamRow[]>('SELECT id, name, description, created_at FROM teams ORDER BY created_at DESC');
  return rows.map(toTeam);
}

export async function listTeamsForUser(userId: string): Promise<Team[]> {
  const [rows] = await pool.query<TeamRow[]>(
    `SELECT t.id, t.name, t.description, t.created_at
     FROM teams t
     INNER JOIN team_members tm ON tm.team_id = t.id
     WHERE tm.user_id = ?
     ORDER BY t.created_at DESC`,
    [userId]
  );
  return rows.map(toTeam);
}

export async function addTeamMember(input: { teamId: string; userId: string; teamRole?: Role }): Promise<TeamMember> {
  const teamRole = input.teamRole ?? 'developer';
  await pool.query(
    `INSERT INTO team_members (team_id, user_id, team_role)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE team_role = VALUES(team_role)`,
    [input.teamId, input.userId, teamRole]
  );

  return {
    teamId: input.teamId,
    userId: input.userId,
    teamRole
  };
}

export async function createProject(input: {
  teamId: string;
  name: string;
  description?: string | null;
  status?: ProjectStatus;
}): Promise<Project> {
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const status = input.status ?? 'planning';

  await pool.query(
    `INSERT INTO projects (id, team_id, name, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, input.teamId, input.name, input.description ?? null, status, createdAt]
  );

  return {
    id,
    teamId: input.teamId,
    name: input.name,
    description: input.description ?? null,
    status,
    createdAt
  };
}

export async function listProjects(teamId?: string): Promise<Project[]> {
  const [rows] = teamId
    ? await pool.query<ProjectRow[]>(
        'SELECT id, team_id, name, description, status, created_at FROM projects WHERE team_id = ? ORDER BY created_at DESC',
        [teamId]
      )
    : await pool.query<ProjectRow[]>('SELECT id, team_id, name, description, status, created_at FROM projects ORDER BY created_at DESC');

  return rows.map(toProject);
}

export async function createTask(input: {
  projectId: string;
  title: string;
  description?: string | null;
  priority?: Task['priority'];
  assigneeId?: string | null;
  estimateHours?: number | null;
}): Promise<Task> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const priority = input.priority ?? 'medium';

  await pool.query(
    `INSERT INTO tasks (id, project_id, title, description, status, priority, assignee_id, estimate_hours, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.projectId,
      input.title,
      input.description ?? null,
      'backlog',
      priority,
      input.assigneeId ?? null,
      input.estimateHours ?? null,
      now,
      now
    ]
  );

  return {
    id,
    projectId: input.projectId,
    title: input.title,
    description: input.description ?? null,
    status: 'backlog',
    priority,
    assigneeId: input.assigneeId ?? null,
    estimateHours: input.estimateHours ?? null,
    createdAt: now,
    updatedAt: now
  };
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<Task | undefined> {
  await pool.query('UPDATE tasks SET status = ? WHERE id = ?', [status, taskId]);
  return findTask(taskId);
}

export async function assignTask(taskId: string, assigneeId: string | null): Promise<Task | undefined> {
  await pool.query('UPDATE tasks SET assignee_id = ? WHERE id = ?', [assigneeId, taskId]);
  return findTask(taskId);
}

export async function listTasks(projectId?: string): Promise<Task[]> {
  const [rows] = projectId
    ? await pool.query<TaskRow[]>(
        `SELECT id, project_id, title, description, status, priority, assignee_id, estimate_hours, created_at, updated_at
         FROM tasks WHERE project_id = ? ORDER BY created_at DESC`,
        [projectId]
      )
    : await pool.query<TaskRow[]>(
        `SELECT id, project_id, title, description, status, priority, assignee_id, estimate_hours, created_at, updated_at
         FROM tasks ORDER BY created_at DESC`
      );

  return rows.map(toTask);
}

export async function findTask(taskId: string): Promise<Task | undefined> {
  const [rows] = await pool.query<TaskRow[]>(
    `SELECT id, project_id, title, description, status, priority, assignee_id, estimate_hours, created_at, updated_at
     FROM tasks WHERE id = ? LIMIT 1`,
    [taskId]
  );
  return rows[0] ? toTask(rows[0]) : undefined;
}

export async function appendActivity(input: {
  projectId: string;
  taskId?: string | null;
  actorId: string;
  type: ActivityType;
  message: string;
}): Promise<Activity> {
  const activity: Activity = {
    id: randomUUID(),
    projectId: input.projectId,
    taskId: input.taskId ?? null,
    actorId: input.actorId,
    type: input.type,
    message: input.message,
    createdAt: new Date().toISOString()
  };

  await pool.query(
    `INSERT INTO activities (id, project_id, task_id, actor_id, type, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [activity.id, activity.projectId, activity.taskId, activity.actorId, activity.type, activity.message, activity.createdAt]
  );

  activityPublisher?.(activity);
  return activity;
}

export async function listActivities(projectId?: string): Promise<Activity[]> {
  const [rows] = projectId
    ? await pool.query<ActivityRow[]>(
        `SELECT id, project_id, task_id, actor_id, type, message, created_at
         FROM activities WHERE project_id = ? ORDER BY created_at DESC`,
        [projectId]
      )
    : await pool.query<ActivityRow[]>(
        `SELECT id, project_id, task_id, actor_id, type, message, created_at
         FROM activities ORDER BY created_at DESC`
      );

  return rows.map(toActivity);
}

export async function createSessionTokens(input: { accessToken: string; refreshToken: string; userId: string }): Promise<SessionTokens> {
  await pool.query('INSERT INTO refresh_tokens (token, user_id) VALUES (?, ?)', [input.refreshToken, input.userId]);
  return {
    accessToken: input.accessToken,
    refreshToken: input.refreshToken
  };
}

export async function consumeRefreshToken(refreshToken: string): Promise<string | undefined> {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT user_id FROM refresh_tokens WHERE token = ? LIMIT 1', [refreshToken]);
  const userId = rows[0]?.user_id as string | undefined;
  if (!userId) {
    return undefined;
  }

  await pool.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]);
  return userId;
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  await pool.query('DELETE FROM refresh_tokens WHERE token = ?', [refreshToken]);
}

async function ensureSchemaSupport(): Promise<void> {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS refresh_tokens (
      token VARCHAR(1024) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`
  );

  try {
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) NOT NULL DEFAULT ""');
  } catch {
    // Ignore if this server version does not support IF NOT EXISTS and the column already exists.
  }
}

function toIso(value: Date | string): string {
  return new Date(value).toISOString();
}

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    githubLogin: row.github_login,
    passwordHash: row.password_hash,
    createdAt: toIso(row.created_at)
  };
}

function toTeam(row: TeamRow): Team {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: toIso(row.created_at)
  };
}

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    teamId: row.team_id,
    name: row.name,
    description: row.description,
    status: row.status,
    createdAt: toIso(row.created_at)
  };
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    assigneeId: row.assignee_id,
    estimateHours: row.estimate_hours,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at)
  };
}

function toActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    projectId: row.project_id,
    taskId: row.task_id,
    actorId: row.actor_id,
    type: row.type,
    message: row.message,
    createdAt: toIso(row.created_at)
  };
}
