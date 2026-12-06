export function provisionValidatedDataset(opts: {
  db: unknown;
  auth?: unknown;
  serverTimestamp?: () => unknown;
  dataset: {
    participants: Array<Record<string, unknown>>;
    teams: Array<Record<string, unknown>>;
  };
  dryRun?: boolean;
  confirmApply?: boolean;
  enrichPasses?: boolean;
  provisionAuthForVerifiedEmails?: boolean;
  batchSize?: number;
  resumeCommittedIds?: Set<string>;
  onCheckpoint?: (cp: unknown) => void;
}): Promise<{
  summary: {
    mode: string;
    totals: Record<string, number>;
    conflicts: Array<Record<string, unknown>>;
    teams: Array<Record<string, unknown>>;
  };
  committedIds: string[];
  batchCount: number;
  conflicts: Array<Record<string, unknown>>;
}>;
