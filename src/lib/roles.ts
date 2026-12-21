export type UserRole = 'admin' | 'editor' | 'viewer'

export const roleLabels: Record<UserRole, string> = {
  admin: 'Administrator',
  editor: 'Editor',
  viewer: 'Viewer',
}
