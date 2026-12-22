export function importSummary(imported: number, skipped: number): string {
  const accounts = `${imported} ${imported === 1 ? "account" : "accounts"} imported`;
  const duplicates = `${skipped} ${skipped === 1 ? "duplicate" : "duplicates"} skipped`;
  if (imported === 0) {
    return skipped > 0 ? `No new accounts. ${duplicates}` : "No new accounts.";
  }
  return skipped > 0 ? `${accounts}, ${duplicates}` : accounts;
}