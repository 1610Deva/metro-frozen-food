export const homeFor = (role) => (role === "ADMIN" ? "/admin" : "/");

export function cartOwnerFor(user) {
  return user?.role === "CUSTOMER" && typeof user.id === "string" && user.id
    ? user.id
    : null;
}

export function postLoginDestination(role, from) {
  if (role !== "CUSTOMER") return homeFor(role);
  const pathname = from?.pathname;
  if (["/", "/catalog", "/products", "/cart", "/checkout", "/orders"].includes(pathname)) return pathname;
  if (typeof pathname !== "string") return homeFor(role);
  if (/^\/products\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pathname) ||
    /^\/orders\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\/(?:confirmation|payment))?$/i.test(pathname)) {
    return pathname;
  }
  return homeFor(role);
}
