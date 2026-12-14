export const homeFor = (role) => (role === "ADMIN" ? "/admin" : "/");

export function cartOwnerFor(user) {
  return user?.role === "CUSTOMER" && typeof user.id === "string" && user.id
    ? user.id
    : null;
}

export function postLoginDestination(role, from) {
  if (role !== "CUSTOMER") return homeFor(role);
  const pathname = from?.pathname;
  if (["/", "/catalog", "/products", "/cart", "/checkout"].includes(pathname)) return pathname;
  return typeof pathname === "string" &&
    /^\/products\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pathname)
    ? pathname
    : homeFor(role);
}
