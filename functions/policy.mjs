export const DAY = 86400000;
export const validDays = n => Number.isInteger(n) && n >= 1 && n <= 365;
export function privileged(user, owner) {
  return !owner || user.uid === owner || user.customClaims?.admin === true || user.customClaims?.owner === true;
}
export function newPolicy(user, owner, cutoff) {
  const created = Date.parse(user.metadata.creationTime || "");
  const start = Date.parse(cutoff || "");
  return {days:30, exempt: privileged(user,owner) || !Number.isFinite(created) || !Number.isFinite(start) || created < start};
}
export function eligible(record, now) {
  return !!record && record.state === "active" && record.exempt === false &&
    validDays(record.days) && Number.isFinite(record.lastActivityMs) &&
    now - record.lastActivityMs > record.days * DAY;
}
export function deadline(record) {
  return record && record.exempt === false && validDays(record.days) && Number.isFinite(record.lastActivityMs)
    ? record.lastActivityMs + record.days * DAY : null;
}
