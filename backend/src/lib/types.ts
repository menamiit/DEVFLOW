export type Role = 'admin' | 'manager' | 'developer';
export type TaskStatus = 'backlog' | 'in_progress' | 'review' | 'done';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type ProjectStatus = 'planning' | 'active' | 'paused' | 'archived';
export type ActivityType = 'task_created' | 'task_updated' | 'task_completed' | 'comment_added' | 'member_added' | 'project_created';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  githubLogin: string | null;
  passwordHash: string;
  createdAt: string;
}

export interface Team {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
}

export interface TeamMember {
  teamId: string;
  userId: string;
  teamRole: Role;
}

export interface Project {
  id: string;
  teamId: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  assigneeId: string | null;
  estimateHours: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  projectId: string;
  taskId: string | null;
  actorId: string;
  type: ActivityType;
  message: string;
  createdAt: string;
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}
