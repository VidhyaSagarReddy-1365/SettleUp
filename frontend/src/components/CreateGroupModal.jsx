import { useState } from "react";
import { apiRequest } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { APP_CONFIG, CATEGORY_META } from "../utils/constants.js";
import { Modal } from "./Modal.jsx";

export function CreateGroupModal({ open, onClose, onCreated }) {
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("TRIP");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    setFieldErrors({});
    setErrorMsg("");
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setErrorMsg("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFieldErrors({ name: "Group name is required" });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest("/groups", "POST", {
        name: trimmedName,
        category,
        description: description.trim(),
      });
      showToast(`Group "${res.data.name}" created!`, "success");
      setName("");
      setCategory("TRIP");
      setDescription("");
      onClose();
      if (onCreated) onCreated(res.data);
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
      onClose={handleClose}
      title="Create New Group"
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={handleClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form="create-group-form" className="btn btn--primary" disabled={submitting}>
            {submitting ? <span className="btn-spinner" aria-hidden="true" /> : null}
            {submitting ? "Creating…" : "Create Group"}
          </button>
        </>
      }
    >
      <form id="create-group-form" onSubmit={handleSubmit} noValidate>
        {errorMsg ? (
          <div className="banner banner--error" role="alert" style={{ marginBottom: "var(--space-4)" }}>
            <div className="banner__content">{errorMsg}</div>
          </div>
        ) : null}
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="cg-name">
              Group name <span className="required">*</span>
            </label>
            <input
              id="cg-name"
              type="text"
              className={`form-control ${fieldErrors.name ? "is-invalid" : ""}`}
              placeholder="e.g. Weekend Road Trip"
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            {fieldErrors.name ? <p className="field-error">{fieldErrors.name}</p> : null}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="cg-category">
              Category <span className="required">*</span>
            </label>
            <select
              id="cg-category"
              className="form-control"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {APP_CONFIG.GROUP_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat]?.label || cat}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="cg-desc">
              Description
            </label>
            <textarea
              id="cg-desc"
              className="form-control"
              placeholder="What are you splitting in this group?"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
