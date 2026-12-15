import { useId } from "react";
import Icon from "../../components/Icon";
import { AdminButton, AdminModal } from "./AdminUi";

export default function AdminFeedbackModal({ feedback, onDismiss, onReview }) {
  const descriptionId = useId();
  if (!feedback) return null;
  return <AdminModal title={feedback.title} describedBy={descriptionId} role="alertdialog"
    className="admin-feedback-dialog" initialFocus="primary" onClose={onDismiss}
    footer={<AdminButton variant="primary" data-admin-modal-primary onClick={feedback.review ? onReview : onDismiss}>
      {feedback.action}
    </AdminButton>}>
    <div id={descriptionId} className="admin-feedback-content">
      <span className="admin-feedback-icon"><Icon name="warning" size={24} /></span>
      <div>
        <p>{feedback.description}</p>
        {feedback.detail && <p className="admin-feedback-detail">{feedback.detail}</p>}
        <p className="admin-feedback-resolution">{feedback.resolution}</p>
      </div>
    </div>
  </AdminModal>;
}
