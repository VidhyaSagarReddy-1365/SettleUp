import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { APP_CONFIG, PAYMENT_METHOD_LABELS } from "../utils/constants.js";
import { formatCurrency } from "../utils/formatters.js";
import { Modal } from "./Modal.jsx";

const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};

export function SettlePaymentModal({
  open,
  onClose,
  groups = EMPTY_ARRAY,
  fixedGroupId = null,
  fixedMembers = null,
  prefill = EMPTY_OBJECT,
  payableSummary = null,
  onRecorded,
}) {
  const { user, refreshUnreadCount } = useAuth();
  const { showToast } = useToast();
  const currentUserId = Number(user?.userId);

  const [groupId, setGroupId] = useState("");
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [receiverId, setReceiverId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const wasOpenRef = useRef(false);

  // Reset form fields only when the modal transitions from closed -> open.
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setFieldErrors({});
    setErrorMsg("");
    const initialGroup = fixedGroupId
      ? String(fixedGroupId)
      : prefill.groupId
      ? String(prefill.groupId)
      : groups[0]?.groupId
      ? String(groups[0].groupId)
      : "";
    setGroupId(initialGroup);
    setAmount(prefill.amount ? String(prefill.amount) : "");
    setPaymentMethod("UPI");
    setNote("");
  }, [open, fixedGroupId, prefill.groupId, prefill.amount, groups]);

  useEffect(() => {
    if (!open || !groupId) return;
    let active = true;

    const loadMembers = async () => {
      if (fixedMembers && String(fixedGroupId) === String(groupId)) {
        const others = fixedMembers.filter((m) => Number(m.userId) !== currentUserId);
        setMembers(others);
        if (prefill.receiverId && others.some((m) => Number(m.userId) === Number(prefill.receiverId))) {
          setReceiverId(String(prefill.receiverId));
        } else {
          setReceiverId(others[0]?.userId ? String(others[0].userId) : "");
        }
        return;
      }

      setLoadingMembers(true);
      try {
        const res = await apiRequest(`/groups/${groupId}/members`, "GET");
        if (!active) return;
        const others = (Array.isArray(res.data) ? res.data : []).filter(
          (m) => Number(m.userId) !== currentUserId
        );
        setMembers(others);
        if (prefill.receiverId && others.some((m) => Number(m.userId) === Number(prefill.receiverId))) {
          setReceiverId(String(prefill.receiverId));
        } else {
          setReceiverId(others[0]?.userId ? String(others[0].userId) : "");
        }
      } catch {
        if (active) setMembers([]);
      } finally {
        if (active) setLoadingMembers(false);
      }
    };

    loadMembers();
    return () => {
      active = false;
    };
  }, [open, groupId, fixedGroupId, fixedMembers, currentUserId, prefill.receiverId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setErrorMsg("");

    const numAmount = Number(amount);
    const errs = {};
    if (!groupId) errs.groupId = "Select a group";
    if (!receiverId) errs.receiverId = "Select a recipient";
    if (!numAmount || numAmount <= 0) errs.amount = "Enter a valid amount greater than ₹0";
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest(`/groups/${groupId}/settlements`, "POST", {
        receiverId: Number(receiverId),
        amount: numAmount,
        paymentMethod,
        note: note.trim(),
      });
      showToast(res.message || "Payment recorded!", "success");
      onClose();
      await refreshUnreadCount();
      if (onRecorded) await onRecorded(res.data);
    } catch (err) {
      if (err.details) setFieldErrors(err.details);
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a Payment"
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="submit"
            form="settle-payment-form"
            className="btn btn--primary"
            disabled={submitting || (payableSummary && payableSummary.canPay === false)}
          >
            {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {submitting ? "Recording…" : "Record Payment"}
          </button>
        </>
      }
    >
      <form id="settle-payment-form" onSubmit={handleSubmit} noValidate>
        {payableSummary ? (
          <div
            className={`banner ${payableSummary.canPay ? "banner--info" : "banner--success"}`}
            style={{ marginBottom: "var(--space-4)" }}
          >
            <div className="banner__content">{payableSummary.message}</div>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
            <div className="banner__content">{errorMsg}</div>
          </div>
        ) : null}

        <div className="form-grid">
          {!fixedGroupId ? (
            <div className="form-group">
              <label className="form-label" htmlFor="sp-group">
                Group <span className="required">*</span>
              </label>
              <select
                id="sp-group"
                className={`form-control ${fieldErrors.groupId ? "is-invalid" : ""}`}
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                required
              >
                {groups.map((g) => (
                  <option key={g.groupId} value={g.groupId}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="form-group">
            <label className="form-label" htmlFor="sp-receiver">
              Send payment to <span className="required">*</span>
            </label>
            <select
              id="sp-receiver"
              className={`form-control ${fieldErrors.receiverId ? "is-invalid" : ""}`}
              value={receiverId}
              onChange={(e) => setReceiverId(e.target.value)}
              disabled={loadingMembers}
              required
            >
              {loadingMembers ? (
                <option value="">Loading members…</option>
              ) : members.length === 0 ? (
                <option value="">No other active members</option>
              ) : (
                members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} ({m.email})
                  </option>
                ))
              )}
            </select>
            {fieldErrors.receiverId ? <p className="field-error">{fieldErrors.receiverId}</p> : null}
          </div>

          <div className="form-grid form-grid--2">
            <div className="form-group">
              <label className="form-label" htmlFor="sp-amount">
                Amount (₹) <span className="required">*</span>
              </label>
              <div className="input-prefix-wrap">
                <span className="input-prefix">₹</span>
                <input
                  id="sp-amount"
                  type="number"
                  className={`form-control money ${fieldErrors.amount ? "is-invalid" : ""}`}
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <span className="form-hint">
                {prefill.amount
                  ? `Suggested amount: ${formatCurrency(prefill.amount)}. Partial payments are supported.`
                  : "Partial payments are supported."}
              </span>
              {fieldErrors.amount ? <p className="field-error">{fieldErrors.amount}</p> : null}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="sp-method">
                Payment method <span className="required">*</span>
              </label>
              <select
                id="sp-method"
                className="form-control"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {APP_CONFIG.PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS[pm] || pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sp-note">
              Note / Reference
            </label>
            <input
              id="sp-note"
              type="text"
              className="form-control"
              placeholder="e.g. UPI ref #1234"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
