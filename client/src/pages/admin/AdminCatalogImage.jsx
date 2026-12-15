import { useState } from "react";

export default function AdminCatalogImage({ src, fallback = "—" }) {
  const [failed, setFailed] = useState(false);
  const safe = /^(?:https?:\/\/|\/(?!\/))/i.test(src ?? "") && !/[\\\s]/u.test(src);
  return safe && !failed ? <img className="admin-catalog-image" src={src} alt="" loading="lazy"
    referrerPolicy="no-referrer" onError={() => setFailed(true)} /> :
    <span className="admin-catalog-image admin-catalog-image--fallback" aria-hidden="true">{fallback}</span>;
}
