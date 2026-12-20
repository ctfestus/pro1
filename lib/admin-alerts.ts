/**
 * Extra addresses copied on every alert the platform sends to the admin's support email,
 * read from ADMIN_ALERT_CC (comma-separated). An env var rather than code because each tenant
 * deploys separately and copies a different person. Undefined when unset, so sends omit `cc`.
 */
export function adminAlertCc(): string[] | undefined {
  const list = (process.env.ADMIN_ALERT_CC ?? '').split(',').map(address => address.trim()).filter(Boolean);
  return list.length ? list : undefined;
}
