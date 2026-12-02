import { WebApi } from 'azure-devops-node-api';
import { getFailedTaskLogsCompact } from './feature';
import { searchFailedBuilds } from '../search-failed-builds/feature';
import {
  getTestConnection,
  shouldSkipIntegrationTest,
} from '../../../shared/test/test-helpers';

const shouldSkip = shouldSkipIntegrationTest();
const projectId = process.env.AZURE_DEVOPS_DEFAULT_PROJECT || '';
const hasProjectId = Boolean(projectId);
const describeOrSkip = !shouldSkip && hasProjectId ? describe : describe.skip;

describeOrSkip('getFailedTaskLogsCompact integration', () => {
  let connection: WebApi;
  let failedBuildId: number | undefined;

  beforeAll(async () => {
    const testConnection = await getTestConnection();
    if (!testConnection) {
      throw new Error(
        'Connection should be available when integration tests are enabled',
      );
    }
    connection = testConnection;

    const failedBuilds = await searchFailedBuilds(
      connection,
      projectId,
      undefined,
      undefined,
      5,
    );
    failedBuildId = failedBuilds[0]?.id;
  });

  test('returns compact excerpts for a failed build', async () => {
    if (!failedBuildId) {
      console.log('No failed builds found — skipping assertion');
      return;
    }

    const result = await getFailedTaskLogsCompact(
      connection,
      projectId,
      failedBuildId,
    );

    expect(Array.isArray(result)).toBe(true);
    for (const entry of result) {
      expect(typeof entry.taskName).toBe('string');
      expect(typeof entry.logId).toBe('number');
      expect(typeof entry.excerpt).toBe('string');
      expect(typeof entry.truncated).toBe('boolean');
      // Excerpts must respect the 2000-char cap
      expect(entry.excerpt.length).toBeLessThanOrEqual(2000);
      // The raw log must not be present
      expect(entry).not.toHaveProperty('log');
    }
  });

  test('throws for a non-existent build ID', async () => {
    await expect(
      getFailedTaskLogsCompact(connection, projectId, 999999999),
    ).rejects.toThrow();
  });
});
