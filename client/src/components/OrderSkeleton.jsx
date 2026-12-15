import "../pages/CustomerOrders.css";

function PlaceholderCard() {
  return <div className="customer-order-card order-skeleton-card">
    <div className="order-skeleton-card-head"><span /><span /></div>
    <div className="order-skeleton-product"><span /><span /></div>
    <div className="order-skeleton-card-foot"><span /><span /></div>
  </div>;
}

export default function OrderSkeleton({ variant, message }) {
  return <>
    {message && <p className="sr-only" role="status">{message}</p>}
    {variant === "controls" || variant === "hero" ? <div className="order-skeleton" aria-hidden="true">
      <div className="customer-order-hero order-skeleton-hero"><span /><span /></div>
      {variant === "controls" && <>
        <div className="order-skeleton-search"><span /><span /></div>
        <div className="order-skeleton-filters"><span /><span /><span /><span /><span /></div>
      </>}
    </div> : <div className={variant === "detail"
      ? "order-skeleton customer-order-detail-grid"
      : "order-skeleton customer-order-list"} aria-hidden="true">
      <PlaceholderCard />
      <PlaceholderCard />
    </div>}
  </>;
}
