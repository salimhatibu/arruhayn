import type { CollectionConfig } from 'payload'

import { adminOnly, hasRole, hiddenUnless, ROLES } from '@/access/roles'
import { accessEnabled } from '@/auth/access-config'
import { cloudflareAccess } from '@/auth/cloudflare-access'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Staff member', plural: 'Staff' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'email', 'roles'],
    hidden: hiddenUnless('admin'),
    group: 'Settings',
  },
  // Staff sign in through Cloudflare Access on the admin domain once ACCESS_TEAM_DOMAIN and ACCESS_AUD
  // are set, and email-and-password sign-in is then switched off. Without them (local development,
  // or before Access is set up) staff use their email and password. The password fields stay in the
  // database either way, so switching does not need a migration.
  auth: {
    disableLocalStrategy: accessEnabled() ? { enableFields: true } : undefined,
    tokenExpiration: 60 * 60 * 12,
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    cookies: { sameSite: 'Lax', secure: process.env.NODE_ENV === 'production' },
    strategies: [cloudflareAccess],
  },
  access: {
    // Everyone signed in can see staff names (for picking a teacher or scholar); only admins edit.
    read: ({ req }) => Boolean(req.user),
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
    admin: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'The email this person signs in with.' },
      hooks: { beforeChange: [({ value }) => (typeof value === 'string' ? value.toLowerCase() : value)] },
    },
    { name: 'name', type: 'text', required: true },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: ['teacher'],
      options: ROLES.map((r) => ({ label: r[0].toUpperCase() + r.slice(1), value: r })),
      saveToJWT: true,
      access: { update: ({ req }) => hasRole(req.user, 'admin') },
    },
  ],
}
