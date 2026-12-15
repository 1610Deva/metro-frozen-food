import Icon from "../../components/Icon";

export function AdminPageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="admin-page__heading">
      <div>
        <span className="admin-overview__eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="admin-page__heading-action">{action}</div>}
    </div>
  );
}

export function AdminEmptyState({ title, message, icon = "box" }) {
  return (
    <div className="admin-empty-panel" role="status">
      <span className="admin-empty-panel__icon" aria-hidden="true">
        <Icon name={icon} size={19} />
      </span>
      <strong>{title}</strong>
      <p>{message}</p>
    </div>
  );
}

export function AdminPanelHeader({ eyebrow, title, description, action }) {
  return (
    <div className="admin-overview-panel__heading">
      <div>
        {eyebrow && <span className="admin-overview-panel__eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="admin-panel__heading-action">{action}</div>}
    </div>
  );
}

export function AdminDataTable({ columns, children, className = "" }) {
  return (
    <div className={`admin-table-scroll ${className}`.trim()}>
      <table className="admin-table">
        <thead>
          <tr>
            {columns.map((column) => typeof column === "string"
              ? <th key={column}>{column}</th>
              : <th key={column.key}>{column.content}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function AdminPanel({ className = "", children, ...props }) {
  return (
    <section className={`admin-overview-panel ${className}`.trim()} {...props}>
      {children}
    </section>
  );
}

export function AdminButton({ children, variant = "secondary", ...props }) {
  return (
    <button className={`admin-button admin-button--${variant}`} type="button" {...props}>
      {children}
    </button>
  );
}

export function AdminStatus({ children, variant = "neutral" }) {
  return <span className={`admin-status admin-status--${variant}`}>{children}</span>;
}

export function AdminModal({ title, eyebrow, onClose, children, footer }) {
  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="admin-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="admin-modal__heading">
          <div>
            {eyebrow && <span className="admin-overview-panel__eyebrow">{eyebrow}</span>}
            <h2>{title}</h2>
          </div>
          <button className="admin-modal__close" type="button" onClick={onClose} aria-label="Tutup dialog">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="admin-modal__body">{children}</div>
        {footer && <div className="admin-modal__footer">{footer}</div>}
      </section>
    </div>
  );
}
