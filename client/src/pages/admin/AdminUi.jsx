import { useEffect, useId, useRef } from "react";
import Icon from "../../components/Icon";

export function AdminPageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="admin-page__heading">
      <div>
        {eyebrow && <span className="admin-overview__eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="admin-page__heading-action">{action}</div>}
    </div>
  );
}

export function AdminEmptyState({ title, message, icon = "box", action }) {
  return (
    <div className="admin-empty-panel" role="status">
      <span className="admin-empty-panel__icon" aria-hidden="true">
        <Icon name={icon} size={19} />
      </span>
      <strong>{title}</strong>
      <p>{message}</p>
      {action}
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

export function AdminDataTable({ columns, children, className = "", label = "Tabel data", busy = false, describedBy, stacked = false }) {
  return (
    <div className={`admin-table-scroll ${className}`.trim()} role="region" aria-label={label}
      aria-describedby={describedBy} tabIndex={0} aria-busy={busy}>
      <table className="admin-table" role={stacked ? "table" : undefined}>
        {columns.some((column) => typeof column !== "string" && column.width) && <colgroup>
          {columns.map((column) => typeof column === "string" ? <col key={column} />
            : <col key={column.key} style={column.width ? { width: column.width } : undefined} />)}
        </colgroup>}
        <thead role={stacked ? "rowgroup" : undefined}>
          <tr role={stacked ? "row" : undefined}>
            {columns.map((column) => typeof column === "string"
              ? <th scope="col" role={stacked ? "columnheader" : undefined} key={column}>{column}</th>
              : <th scope="col" role={stacked ? "columnheader" : undefined} key={column.key} className={column.className}>{column.content}</th>)}
          </tr>
        </thead>
        <tbody role={stacked ? "rowgroup" : undefined}>{children}</tbody>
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

export function AdminSkeleton({ rows = 3, label = "Memuat data" }) {
  return (
    <div className="admin-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="admin-skeleton__line" aria-hidden="true" />
      ))}
    </div>
  );
}

let openAdminDialogs = 0;
let savedOverflow;

export function AdminModal({ title, eyebrow, onClose, children, footer, className = "", role, describedBy, initialFocus }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    const root = document.documentElement;
    if (openAdminDialogs === 0) savedOverflow = root.style.overflow;
    openAdminDialogs += 1;
    dialog.showModal();
    const initial = initialFocus === "primary" ? dialog.querySelector("[data-admin-modal-primary]") : closeRef.current;
    initial?.focus();
    root.style.overflow = "hidden";
    return () => {
      dialog.close();
      openAdminDialogs -= 1;
      if (openAdminDialogs === 0) root.style.overflow = savedOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [initialFocus]);

  return (
      <dialog
        ref={dialogRef}
        className={`admin-modal ${className}`.trim()}
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        role={role}
        onCancel={(event) => { event.preventDefault(); onClose(); }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
        }}
      >
        <div className="admin-modal__heading">
          <div>
            {eyebrow && <span className="admin-overview-panel__eyebrow">{eyebrow}</span>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button ref={closeRef} className="admin-modal__close" type="button" onClick={onClose} aria-label="Tutup dialog">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="admin-modal__body">{children}</div>
        {footer && <div className="admin-modal__footer">{footer}</div>}
      </dialog>
  );
}
