import { Link } from "react-router";
import Icon from "./Icon";
import "./CheckoutProgress.css";

const steps = [
  { id: "cart", label: "Keranjang" },
  { id: "shipping", label: "Pengiriman" },
  { id: "payment", label: "Pembayaran" },
];

export default function CheckoutProgress({ stage }) {
  const current = steps.findIndex(step => step.id === stage);

  return <nav className="checkout-progress" aria-label="Tahapan checkout">
    <ol>
      {steps.map(({ id, label }, index) => {
        const completed = index < current;
        const content = <>
          <span className="checkout-progress-marker" aria-hidden="true">
            {completed ? <Icon name="check" size={19} strokeWidth={2.5} /> : index + 1}
          </span>
          <span>{label}{completed && <span className="sr-only"> selesai</span>}</span>
        </>;

        return <li key={id} aria-current={index === current ? "step" : undefined}
          data-completed={completed || undefined}>
          {id === "cart" && stage === "shipping" ? <Link to="/cart">{content}</Link> : <div>{content}</div>}
        </li>;
      })}
    </ol>
  </nav>;
}
