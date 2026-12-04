// An item is { sku: string, name: string, qty: number, price: number }.
export function totalValue(items) {
  return items.reduce((sum, item) => sum + item.qty * item.price, 0);
}

export function findByName(items, name) {
  return items.find((item) => item.name === name);
}

// A price as text for display, for example 1.5 -> "$1.50".
export function formatPrice(price) {
  return `$${price.toFixed(2)}`;
}
