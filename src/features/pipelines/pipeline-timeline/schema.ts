import { z } from 'zod';

const coerceId = z.coerce.number().int().min(1);

const STATE_VALUES = ['pending', 'inProgress', 'completed'] as const;
const RESULT_VALUES = [
  'succeeded',
  'succeededWithIssues',
  'failed',
  'canceled',
  'skipped',
  'abandoned',
] as const;

/**
 * Accepts a single enum value, a real array of enum values, or a
 * JSON-encoded array string (some LLM clients serialize arrays as strings).
 * The JSON-encoded form is normalized to a real array by the feature layer.
 */
function filterField<T extends readonly string[]>(values: T) {
  return z
    .union([z.enum(values), z.array(z.enum(values)), z.string()])
    .optional();
}

export const GetPipelineTimelineSchema = z.object({
  projectId: z.string().describe('The ID or name of the project'),
  runId: coerceId.describe(
    'Pipeline run / build ID (e.g. 1238038 or "1238038"). Large integer — copy the exact value from the build context, do not truncate it.',
  ),
  timelineId: z
    .string()
    .optional()
    .describe(
      'Optional timeline identifier to select a specific timeline record',
    ),
  pipelineId: coerceId
    .optional()
    .describe(
      'Optional pipeline numeric ID for reference only. Copy the exact integer — do not shorten or truncate it.',
    ),
  state: filterField(STATE_VALUES).describe(
    'Optional state filter (single value or array) applied to returned timeline records',
  ),
  result: filterField(RESULT_VALUES).describe(
    'Optional result filter (single value or array) applied to returned timeline records',
  ),
});
