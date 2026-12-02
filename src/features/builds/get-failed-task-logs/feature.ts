import { WebApi } from 'azure-devops-node-api';
import {
  AzureDevOpsAuthenticationError,
  AzureDevOpsError,
  AzureDevOpsResourceNotFoundError,
} from '../../../shared/errors';
import { getFailedTasks } from '../get-failed-tasks/feature';
import { getTaskLog } from '../get-task-log/feature';

export interface FailedTaskLog {
  taskName: string;
  taskType: string | undefined;
  result: string | number | undefined;
  logId: number;
  log: string;
}

/**
 * Returns the full logs for every failed/canceled task in a build.
 * Internally chains getFailedTasks → getTaskLog for each record that has a logId.
 */
export async function getFailedTaskLogs(
  connection: WebApi,
  projectId: string,
  buildId: number,
): Promise<FailedTaskLog[]> {
  try {
    const failedRecords = await getFailedTasks(connection, projectId, buildId);

    const results: FailedTaskLog[] = [];

    for (const record of failedRecords) {
      const logId = record.log?.id;
      if (!logId) continue;

      const log = await getTaskLog(connection, projectId, buildId, logId);
      results.push({
        taskName: record.name ?? '(unknown)',
        taskType: record.type,
        result: record.result,
        logId,
        log,
      });
    }

    return results;
  } catch (error) {
    if (error instanceof AzureDevOpsError) throw error;
    if (error instanceof Error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes('authentication') ||
        msg.includes('unauthorized') ||
        msg.includes('401')
      ) {
        throw new AzureDevOpsAuthenticationError(
          `Failed to authenticate: ${error.message}`,
        );
      }
      if (
        msg.includes('not found') ||
        msg.includes('does not exist') ||
        msg.includes('404')
      ) {
        throw new AzureDevOpsResourceNotFoundError(
          `Build ${buildId} not found in project ${projectId}: ${error.message}`,
        );
      }
    }
    throw new AzureDevOpsError(
      `Failed to get failed task logs: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
