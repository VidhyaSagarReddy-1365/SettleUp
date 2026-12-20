const STATUS_MAP = {
  PENDING: { cls: "badge--warning", label: "Pending" },
  ACCEPTED: { cls: "badge--success", label: "Accepted" },
  CONFIRMED: { cls: "badge--success", label: "Confirmed" },
  REJECTED: { cls: "badge--danger", label: "Rejected" },
  CANCELLED: { cls: "badge--neutral", label: "Cancelled" },
  ADMIN: { cls: "badge--primary", label: "Admin" },
  MEMBER: { cls: "badge--neutral", label: "Member" },
};

export function StatusBadge({ status }) {
  const info = STATUS_MAP[status] || { cls: "badge--neutral", label: status || "—" };
  return <span className={`badge ${info.cls}`}>{info.label}</span>;
}
