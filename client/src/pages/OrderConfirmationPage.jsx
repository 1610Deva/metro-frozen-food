import OrderSuccessPanel from "../components/OrderSuccessPanel";
import OwnedOrderPage from "./OwnedOrderPage";

export default function OrderConfirmationPage() {
  return <OwnedOrderPage title="Konfirmasi Pesanan" render={({ order, options }) => (
    <OrderSuccessPanel order={order} paymentOptions={options} />
  )} />;
}
