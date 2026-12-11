export type AuthUser = {
  id: string;
  companyId: string;
  email: string;
  name: string;
  language: string;
  theme: string;
  permissions: string[];
  sessionId: string;
};

export const userAccessInclude = {
  roles: {
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  },
} as const;

type UserWithAccess = {
  id: string;
  companyId: string;
  email: string;
  name: string;
  language: string;
  theme: string;
  roles: Array<{
    role: { permissions: Array<{ permission: { code: string } }> };
  }>;
};

export function toAuthUser(user: UserWithAccess, sessionId: string): AuthUser {
  const permissions = new Set<string>();
  for (const link of user.roles) {
    for (const grant of link.role.permissions) permissions.add(grant.permission.code);
  }
  return {
    id: user.id,
    companyId: user.companyId,
    email: user.email,
    name: user.name,
    language: user.language,
    theme: user.theme,
    permissions: [...permissions].sort(),
    sessionId,
  };
}
