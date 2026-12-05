import { getIdentityDb } from "@/db/identity";

export function readReleaseId(userId: number): number {
  return Number(getIdentityDb().prepare("SELECT release_id FROM release_reads WHERE user_id = ?").get(userId)?.release_id ?? 0);
}

export function acknowledgeRelease(userId: number, releaseId: number): number {
  const row = getIdentityDb().prepare(`INSERT INTO release_reads (user_id, release_id) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET release_id = MAX(release_reads.release_id, excluded.release_id)
    RETURNING release_id`).get(userId, releaseId);
  return Number(row?.release_id ?? 0);
}
