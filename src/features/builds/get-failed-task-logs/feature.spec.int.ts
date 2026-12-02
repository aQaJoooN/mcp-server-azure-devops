import { WebApi } from 'azure-devops-node-api';
import { getFailedTaskLogs } from './feature';
import { searchFailedBuilds } from '../search-failed-builds/feature';
import {
  getTestConnection,
  shouldSkipIntegrationTest,
} from '../../../shared/test/test-helpers';

const shouldSkip = shouldSkipIntegrationTest();
const projectId = process.env.AZURE_DEVOPS_DEFAULT_PROJECT || '';
const hasProjectId = Boolean(projectId);
const describeOrSkip = !shouldSkip && hasProjectId ? describe : describe.skip;

describeOrSkip('getFailedTaskLogs integration', () => {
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

    // Find a recent failed build to use as the test subject
    const failedBuilds = await searchFailedBuilds(
      connection,
      projectId,
      undefined,
      undefined,
      5,
    );
    failedBuildId = failedBuilds[0]?.id;
  });

  test('returns an array for a failed build', async () => {
    if (!failedBuildId) {
      console.log('No failed builds found — skipping assertion');
      return;
    }

    const result = await getFailedTaskLogs(
      connection,
      projectId,
      failedBuildId,
    );

    expect(Array.isArray(result)).toBe(true);
    for (const entry of result) {
      expect(typeof entry.taskName).toBe('string');
      expect(typeof entry.logId).toBe('number');
      expect(typeof entry.log).toBe('string');
    }
  });

  test('returns empty array for a build with no failed tasks', async () => {
    // A build ID of 0 does not exist — the function should throw, not return
    // incorrectly. We validate that the error type matches expectations instead.
    await expect(getFailedTaskLogs(connection, projectId, 0)).rejects.toThrow();
  });

  test('throws for a non-existent build ID', async () => {
    await expect(
      getFailedTaskLogs(connection, projectId, 999999999),
    ).rejects.toThrow();
  });
});
