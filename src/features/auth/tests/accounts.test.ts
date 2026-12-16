import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { getDatabase } from '../../../shared/database';
import {
  createAccount,
  createAccountWithRoles,
  deleteAccounts,
  findAccountById,
  listAccounts,
  resetAccountPassword,
  updateAccount,
  updateAccountWithRoles,
} from '../server/accounts';
import {
  createRole,
  createRoleWithPermissions,
  findAllPermissions,
  getPermissionsForRoles,
  getUserRolesForUsers,
} from '../server/access';
import { startSession } from '../server/service';

function uniqueEmail(): string {
  return `${randomUUID()}@example.com`;
}

describe('auth account directory', () => {
  it('creates and reads accounts without exposing password hashes', () => {
    const account = createAccount({ id: randomUUID(), name: 'Ada', email: uniqueEmail(), passwordHash: 'hash' });

    expect(account).toMatchObject({ id: account.id, name: 'Ada', avatar: null });
    expect(account).not.toHaveProperty('password');
    expect(findAccountById(account.id)).toEqual(account);
    expect(findAccountById(randomUUID())).toBeUndefined();
  });

  it('lists accounts with search and bounded pagination', () => {
    const marker = randomUUID();
    createAccount({ id: randomUUID(), name: `List ${marker}`, email: uniqueEmail(), passwordHash: 'hash' });
    createAccount({ id: randomUUID(), name: `List ${marker}`, email: uniqueEmail(), passwordHash: 'hash' });

    const page = listAccounts(1, 10, marker);
    expect(page.total).toBe(2);
    expect(page.data).toHaveLength(2);

    const clamped = listAccounts(0, 500, marker);
    expect(clamped.data).toHaveLength(2);
  });

  it('lists every account newest first without a search', () => {
    const older = createAccount({ id: randomUUID(), name: 'Older', email: uniqueEmail(), passwordHash: 'hash' });
    getDatabase().prepare('UPDATE users SET created_at = created_at - 60000 WHERE id = ?').run(older.id);
    const newest = createAccount({ id: randomUUID(), name: 'Newest', email: uniqueEmail(), passwordHash: 'hash' });

    const { total } = getDatabase().prepare('SELECT COUNT(*) AS total FROM users').get() as { total: number };
    const page = listAccounts(1, 100);
    expect(page.total).toBe(total);
    expect(page.data[0]?.id).toBe(newest.id);
    const ids = page.data.map((row) => row.id);
    expect(ids.indexOf(newest.id)).toBeLessThan(ids.indexOf(older.id));
  });

  it('reads the newest accounts from an index instead of sorting the whole table', () => {
    const plan = getDatabase()
      .prepare('EXPLAIN QUERY PLAN SELECT id FROM users ORDER BY created_at DESC LIMIT 10')
      .all() as Array<{ detail: string }>;
    const details = plan.map((step) => step.detail).join(' | ');
    expect(details).toContain('USING INDEX');
    expect(details).not.toContain('TEMP B-TREE');
  });

  it('indexes role-driven lookups, case-insensitive emails, and per-user two-factor challenges', () => {
    const database = getDatabase();
    const explain = (sql: string, ...args: unknown[]) =>
      (database.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args) as Array<{ detail: string }>)
        .map((step) => step.detail)
        .join(' | ');

    expect(explain('SELECT 1 FROM users WHERE lower(email) = lower(?)', 'ada@example.com')).toContain(
      'idx_users_lower_email',
    );
    expect(explain('SELECT role_id, COUNT(*) FROM user_roles WHERE role_id IN (?, ?) GROUP BY role_id', 'a', 'b')).toContain(
      'idx_user_roles_role_id',
    );
    expect(
      explain(
        `SELECT u.id, u.name, u.email
         FROM roles r
         CROSS JOIN user_roles ur ON ur.role_id = r.id
         INNER JOIN users u ON u.id = ur.user_id
         WHERE r.slug = ?
         ORDER BY u.created_at ASC`,
        'admin',
      ),
    ).toContain('idx_user_roles_role_id');
    expect(explain('DELETE FROM two_factor_challenges WHERE user_id = ?', 'u-1')).toContain(
      'idx_two_factor_challenges_user_id',
    );
  });

  it('batches role and permission lookups without dropping empty entries', () => {
    const permissions = findAllPermissions();
    expect(permissions.length).toBeGreaterThan(0);
    const firstRole = createRoleWithPermissions(
      { id: randomUUID(), name: `Batch A ${randomUUID()}`, slug: `batch-a-${randomUUID()}`, description: null },
      [permissions[0]!.id],
    );
    const emptyRole = createRole({
      id: randomUUID(),
      name: `Batch B ${randomUUID()}`,
      slug: `batch-b-${randomUUID()}`,
      description: null,
    });
    const withRole = createAccountWithRoles(
      { id: randomUUID(), name: 'With Role', email: uniqueEmail(), passwordHash: 'hash' },
      [firstRole.id],
    );
    const withoutRole = createAccount({
      id: randomUUID(),
      name: 'Without Role',
      email: uniqueEmail(),
      passwordHash: 'hash',
    });

    expect(getUserRolesForUsers([]).size).toBe(0);
    const rolesByUser = getUserRolesForUsers([withRole.id, withoutRole.id, withRole.id]);
    expect(rolesByUser.get(withRole.id)?.map((role) => role.id)).toEqual([firstRole.id]);
    expect(rolesByUser.get(withoutRole.id)).toEqual([]);

    expect(getPermissionsForRoles([]).size).toBe(0);
    const permissionsByRole = getPermissionsForRoles([firstRole.id, emptyRole.id, firstRole.id]);
    expect(permissionsByRole.get(firstRole.id)?.map((permission) => permission.id)).toEqual([permissions[0]!.id]);
    expect(permissionsByRole.get(emptyRole.id)).toEqual([]);
  });


  it('treats SQL LIKE wildcards literally and bounds extreme pages', () => {
    const marker = randomUUID().slice(0, 8);
    const percent = createAccount({ id: randomUUID(), name: `Literal % ${marker}`, email: uniqueEmail(), passwordHash: 'hash' });
    const underscore = createAccount({ id: randomUUID(), name: `Literal _ ${marker}`, email: uniqueEmail(), passwordHash: 'hash' });
    createAccount({ id: randomUUID(), name: `Literal plain ${marker}`, email: uniqueEmail(), passwordHash: 'hash' });

    expect(listAccounts(1, 10, `% ${marker}`).data.map((row) => row.id)).toEqual([percent.id]);
    expect(listAccounts(1, 10, `_ ${marker}`).data.map((row) => row.id)).toEqual([underscore.id]);
    expect(() => listAccounts(Number.MAX_VALUE, Number.MAX_VALUE, marker)).not.toThrow();
  });

  it('rolls back managed account mutations when role persistence fails', () => {
    const createEmail = uniqueEmail();
    expect(() =>
      createAccountWithRoles(
        { id: randomUUID(), name: 'Atomic Create', email: createEmail, passwordHash: 'hash' },
        ['missing-role'],
      ),
    ).toThrow();
    expect(getDatabase().prepare('SELECT id FROM users WHERE email = ?').get(createEmail)).toBeUndefined();

    const account = createAccount({ id: randomUUID(), name: 'Atomic Before', email: uniqueEmail(), passwordHash: 'hash' });
    expect(() => updateAccountWithRoles(account.id, { name: 'Atomic After' }, { roleIds: ['missing-role'] })).toThrow();
    expect(findAccountById(account.id)?.name).toBe('Atomic Before');

    // A stale update stops before role assignment: the unknown role is never written.
    expect(updateAccountWithRoles(account.id, { name: 'Stale After' }, { roleIds: ['missing-role'], revision: 99 })).toMatchObject({
      status: 'stale',
      account: { name: 'Atomic Before' },
    });
  });

  it('updates accounts and rejects duplicate emails', () => {
    const first = createAccount({ id: randomUUID(), name: 'First', email: uniqueEmail(), passwordHash: 'hash' });
    const second = createAccount({ id: randomUUID(), name: 'Second', email: uniqueEmail(), passwordHash: 'hash' });

    expect(first.revision).toBe(1);
    const updated = updateAccount(first.id, { name: 'First Updated', avatar: '/avatar.webp' }, 1);
    expect(updated).toMatchObject({
      status: 'updated',
      account: { id: first.id, name: 'First Updated', avatar: '/avatar.webp', revision: 2 },
    });
    expect(updateAccount(first.id, { name: 'First Stale' }, 1)).toMatchObject({
      status: 'stale',
      account: { name: 'First Updated', revision: 2 },
    });
    expect(updateAccount(first.id, { avatar: null })).toMatchObject({ status: 'updated', account: { revision: 3 } });
    expect(updateAccount(randomUUID(), { name: 'Nobody' })).toEqual({ status: 'missing' });

    for (const write of [
      () => updateAccount(first.id, { email: second.email }),
      () => createAccount({ id: randomUUID(), name: 'Clash', email: second.email, passwordHash: 'hash' }),
    ]) {
      let failed: unknown;
      try {
        write();
      } catch (error) {
        failed = error;
      }
      expect(failed).toMatchObject({ code: 'SQLITE_CONSTRAINT_UNIQUE' });
    }
  });
  it('revokes target sessions when a managed password reset commits', () => {
    const account = createAccount({ id: randomUUID(), name: 'Reset Target', email: uniqueEmail(), passwordHash: 'old-hash' });
    startSession({ ...account, password: 'old-hash', must_change_password: 0, created_at: 1, updated_at: 1 }, undefined);
    expect(getDatabase().prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?').get(account.id)).toEqual({ count: 1 });

    const updated = resetAccountPassword(account.id, 'new-hash');
    expect(updated?.id).toBe(account.id);
    expect(getDatabase().prepare('SELECT password, must_change_password FROM users WHERE id = ?').get(account.id)).toEqual({
      password: 'new-hash',
      must_change_password: 1,
    });
    expect(getDatabase().prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?').get(account.id)).toEqual({ count: 0 });
  });

  it('deletes accounts and cascades their sessions and role assignments', () => {
    const stored = createAccount({ id: randomUUID(), name: 'Temp', email: uniqueEmail(), passwordHash: 'stored-test-hash' });
    const account = findAccountById(stored.id)!;
    const role = createRole({ id: randomUUID(), name: `Temp ${randomUUID()}`, slug: `temp-${randomUUID()}`, description: null });
    getDatabase()
      .prepare('INSERT INTO user_roles (id, user_id, role_id, created_at) VALUES (?, ?, ?, ?)')
      .run(randomUUID(), account.id, role.id, Date.now());
    startSession(
      { ...account, password: 'hash', must_change_password: 0, created_at: 1, updated_at: 1 },
      undefined,
    );
    expect(deleteAccounts([account.id])).toBe(1);
    expect(deleteAccounts([])).toBe(0);
    expect(findAccountById(account.id)).toBeUndefined();
    expect(getDatabase().prepare('SELECT * FROM user_roles WHERE user_id = ?').all(account.id)).toEqual([]);
    expect(getDatabase().prepare('SELECT * FROM sessions WHERE user_id = ?').all(account.id)).toEqual([]);
  });
});
